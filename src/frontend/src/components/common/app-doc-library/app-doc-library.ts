import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { DocumentItem } from '../../../types';
import {
  iconCalendar,
  iconDownload,
  iconSearch,
  iconTag,
} from '../icons';
import {
  downloadDocumentFile,
  formatFileSize,
  isImageMimeOrExt,
  isPdfMimeOrExt,
  isTextMimeOrExt,
} from '../document-utils';
import '../app-button/app-button';
import '../app-input/app-input';
import '../app-empty-state/app-empty-state';
import '../app-badge/app-badge';
import '../app-status-chip/app-status-chip';
import '../app-document-previewer/app-document-previewer';
import '../app-document-form/app-document-form';
import type { DocumentFormSavedDetail } from '../app-document-form/app-document-form';
import '../app-modal/app-modal';
import '../app-tags-row/app-tags-row';
import { eventValue } from '../event-value';
import styles from './app-doc-library.css';

export type DocLibraryScope = 'project' | 'company' | 'contract' | 'employee' | 'counterparty';

/**
 * Reusable entity-bound document library body: search + type filters, the document
 * list pane and the preview pane with the editable tags bar. The host renders the
 * surrounding app-section-card (caption, icon, upload / open-library action buttons);
 * this component supplies only the section content. `scope` + `entityId` define which
 * library documents are in scope: project — docs of the project; company — company
 * docs plus docs of its projects and contracts; contract — docs linked to the contract;
 * employee — docs uploaded by the employee plus docs attached to their tasks;
 * counterparty — docs linked to the counterparty.
 * The host caps the workspace height with `max-height` so long lists scroll inside.
 */
@customElement('app-doc-library')
export class AppDocLibrary extends LitElement {
  @property({ type: String }) scope: DocLibraryScope = 'project';
  @property({ type: String, attribute: 'entity-id' }) entityId = '';
  @property({ type: String, attribute: 'upload-label' }) uploadLabel = '';
  @property({ type: String, attribute: 'empty-label' }) emptyLabel = '';
  // CSS length ('600px', '42rem', ...): caps the workspace height, the list pane scrolls
  @property({ type: String, attribute: 'max-height' }) maxHeight = '600px';
  /** Host-driven selection (e.g. the project spec document link). */
  @property({ type: String, attribute: false }) selectedDocId = '';

  @state() private currentLang = store.customization.language;
  @state() private activeDocId = '';
  @state() private searchQuery = '';
  @state() private typeFilter: 'all' | 'pdf' | 'image' | 'text' = 'all';
  @state() private expandedDoc: DocumentItem | null = null;
  @state() private uploadOpen = false;

  private lastExternalSelection = '';
  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.syncState();
    this.unsubscribe = store.subscribe(() => this.syncState());
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  private syncState() {
    this.currentLang = store.customization.language;
    if (this.expandedDoc) {
      this.expandedDoc = store.documents.find((d) => d.id === this.expandedDoc!.id) || null;
    }
  }

  protected willUpdate(changed: Map<string, unknown>) {
    // the host sets .selectedDocId to jump to a specific document — adopt it once per change
    if (changed.has('selectedDocId') && this.selectedDocId !== this.lastExternalSelection) {
      this.activeDocId = this.selectedDocId;
      this.lastExternalSelection = this.selectedDocId;
    }
  }

  /** Open the upload modal — called by the host's section-card action button. */
  public openUpload(): void {
    this.uploadOpen = true;
  }

  private canViewDoc(doc: DocumentItem): boolean {
    return doc.projectId
      ? store.canInProject('knowledge:document:view', doc.projectId)
      : store.can('knowledge:document:view');
  }

  private getScopedDocs(): DocumentItem[] {
    const scoped = this.getScopeDocs();
    return scoped.filter((d) => this.canViewDoc(d));
  }

  private getScopeDocs(): DocumentItem[] {
    if (this.scope === 'project') {
      return store.documents.filter((d) => d.projectId === this.entityId);
    }
    if (this.scope === 'company') {
      const projectIds = new Set(
        store.projects.filter((p) => p.companyId === this.entityId).map((p) => p.id)
      );
      const contractIds = new Set(
        store.contracts.filter((c) => c.companyId === this.entityId).map((c) => c.id)
      );
      return store.documents.filter(
        (d) =>
          d.companyId === this.entityId ||
          (d.projectId ? projectIds.has(d.projectId) : false) ||
          (d.contractId ? contractIds.has(d.contractId) : false)
      );
    }
    if (this.scope === 'employee') {
      const taskIds = new Set(
        store.tasks.filter((tk) => tk.assigneeId === this.entityId).map((tk) => tk.id)
      );
      return store.documents.filter(
        (d) => d.uploadedById === this.entityId || (d.taskId ? taskIds.has(d.taskId) : false)
      );
    }
    if (this.scope === 'counterparty') {
      return store.documents.filter((d) => d.counterpartyId === this.entityId);
    }
    return store.documents.filter((d) => d.contractId === this.entityId);
  }

  private canEditDoc(doc: DocumentItem): boolean {
    return doc.projectId
      ? store.canInProject('knowledge:document:edit', doc.projectId, { ownerId: doc.uploadedById })
      : store.can('knowledge:document:edit', doc.uploadedById);
  }

  private filterDocs(docs: DocumentItem[]): DocumentItem[] {
    const q = this.searchQuery.trim().toLowerCase();
    return docs.filter((doc) => {
      if (this.typeFilter === 'pdf' && !isPdfMimeOrExt(doc.mimeType, doc.extension)) return false;
      if (this.typeFilter === 'image' && !isImageMimeOrExt(doc.mimeType, doc.extension)) return false;
      if (
        this.typeFilter === 'text' &&
        (isPdfMimeOrExt(doc.mimeType, doc.extension) ||
          isImageMimeOrExt(doc.mimeType, doc.extension) ||
          !isTextMimeOrExt(doc.mimeType, doc.extension))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.fileName.toLowerCase().includes(q) ||
        (doc.source || '').toLowerCase().includes(q) ||
        doc.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }

  private getExtBadgeVariant(doc: DocumentItem): string {
    if (isPdfMimeOrExt(doc.mimeType, doc.extension)) return 'is-pdf';
    if (isImageMimeOrExt(doc.mimeType, doc.extension)) return 'is-image';
    if (isTextMimeOrExt(doc.mimeType, doc.extension)) return 'is-code';
    return '';
  }

  private commitTagToDoc(doc: DocumentItem, rawInput: string) {
    const incoming = rawInput
      .split(/[,;]+/)
      .map((s) => s.replace(/^#/, '').trim().toLowerCase())
      .filter(Boolean);
    if (incoming.length === 0) return;

    const merged = Array.from(new Set([...(doc.tags || []), ...incoming]));
    const updated: DocumentItem = {
      ...doc,
      tags: merged,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    store.updateDocument(updated);
    if (this.expandedDoc?.id === doc.id) {
      this.expandedDoc = updated;
    }
  }

  private removeTagFromDoc(doc: DocumentItem, tagToRemove: string) {
    const nextTags = (doc.tags || []).filter((t) => t !== tagToRemove);
    const updated: DocumentItem = {
      ...doc,
      tags: nextTags,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    store.updateDocument(updated);
    if (this.expandedDoc?.id === doc.id) {
      this.expandedDoc = updated;
    }
  }

  // the tags bar is always rendered (readonly when the doc is not editable) with a reserved
  // height, so the previewer keeps exactly the same height when the selected document changes
  private renderTagsBar(doc: DocumentItem, t: ReturnType<typeof getTranslation>, editable: boolean) {
    return html`
      <div class="preview-tags-bar">
        <span class="preview-tags-label">
          ${iconTag(13)}
          <span>${t.documents.tagsLabel}:</span>
        </span>
        <app-tags-row
          style="flex: 1;"
          mode="${editable ? 'add-form' : 'readonly'}"
          showEmptyLabel
          .tags="${doc.tags}"
          @tag-remove="${(e: CustomEvent<{ tag: string }>) =>
            this.removeTagFromDoc(doc, e.detail.tag)}"
          @tag-add="${(e: CustomEvent<{ tag: string }>) =>
            this.commitTagToDoc(doc, e.detail.tag)}"
        ></app-tags-row>
      </div>
    `;
  }

  render() {
    const t = getTranslation(this.currentLang);
    const scopedDocs = this.getScopedDocs();
    const pdfCount = scopedDocs.filter((d) => isPdfMimeOrExt(d.mimeType, d.extension)).length;
    const imageCount = scopedDocs.filter((d) => isImageMimeOrExt(d.mimeType, d.extension)).length;
    const textCount = scopedDocs.filter((d) => isTextMimeOrExt(d.mimeType, d.extension)).length;

    const filteredDocs = this.filterDocs(scopedDocs);
    const activeDoc =
      filteredDocs.find((d) => d.id === (this.activeDocId || this.selectedDocId)) ||
      filteredDocs[0] ||
      scopedDocs[0] ||
      null;

    const canEditActive = activeDoc ? this.canEditDoc(activeDoc) : false;

    return html`
      ${scopedDocs.length === 0
        ? html`<app-empty-state compact caption="${this.emptyLabel}"></app-empty-state>`
        : html`
            <div class="docs-workspace" style="height: ${this.maxHeight};">
              <div class="docs-list-pane">
                <app-input
                  size="sm"
                  placeholder="${t.documents.searchInLibrary}"
                  .value="${this.searchQuery}"
                  @input="${(e: CustomEvent<{ value: string }>) =>
                    (this.searchQuery = eventValue(e))}"
                >
                  <span slot="prefix">${iconSearch(14)}</span>
                </app-input>

                <div class="docs-filter-pills">
                  <button
                    type="button"
                    class="doc-filter-pill ${this.typeFilter === 'all' ? 'is-active' : ''}"
                    @click="${() => (this.typeFilter = 'all')}"
                  >
                    ${t.documents.filterAllTypes} (${scopedDocs.length})
                  </button>
                  <button
                    type="button"
                    class="doc-filter-pill ${this.typeFilter === 'pdf' ? 'is-active' : ''}"
                    @click="${() => (this.typeFilter = 'pdf')}"
                  >
                    ${t.documents.filterPdf} (${pdfCount})
                  </button>
                  <button
                    type="button"
                    class="doc-filter-pill ${this.typeFilter === 'image' ? 'is-active' : ''}"
                    @click="${() => (this.typeFilter = 'image')}"
                  >
                    ${t.documents.filterImages} (${imageCount})
                  </button>
                  <button
                    type="button"
                    class="doc-filter-pill ${this.typeFilter === 'text' ? 'is-active' : ''}"
                    @click="${() => (this.typeFilter = 'text')}"
                  >
                    ${t.documents.filterText} (${textCount})
                  </button>
                </div>

                ${filteredDocs.length === 0
                  ? html`<app-empty-state compact caption="${t.documents.noCompanyDocsMatch}"></app-empty-state>`
                  : html`
                      <div class="docs-pane-items">
                        ${filteredDocs.map((doc) => {
                          const isActive = activeDoc?.id === doc.id;
                          const extLabel = (doc.extension || 'file').toUpperCase();
                          const docDate = doc.documentDate || doc.createdAt.slice(0, 10);
                          return html`
                            <button
                              type="button"
                              class="doc-select-card ${isActive ? 'is-active' : ''}"
                              @click="${() => (this.activeDocId = doc.id)}"
                            >
                              <span class="ext-badge ${this.getExtBadgeVariant(doc)}">${extLabel}</span>
                              <div class="doc-select-main">
                                <span class="doc-select-title">${doc.title}</span>
                                <div class="doc-select-sub">
                                  <span>${t.documents.categories[doc.category]}</span>
                                  <span>·</span>
                                  <span class="mono">${docDate}</span>
                                  <span>·</span>
                                  <span class="mono">${formatFileSize(doc.sizeBytes, t)}</span>
                                </div>
                                ${doc.source
                                  ? html`<div class="doc-select-source">${t.documents.sourceLabel}: ${doc.source}</div>`
                                  : ''}
                              </div>
                              <app-status-chip
                                domain="document"
                                status="${doc.status}"
                                appearance="soft"
                                size="sm"
                              ></app-status-chip>
                            </button>
                          `;
                        })}
                      </div>
                    `}
              </div>

              <div class="docs-preview-pane">
                ${activeDoc
                  ? html`
                      <div class="doc-req-source-bar">
                        <div class="doc-req-source-head">
                          <div class="doc-req-source-meta">
                            <app-badge variant="neutral" appearance="outline" size="sm">
                              ${t.documents.categories[activeDoc.category]}
                            </app-badge>
                            <span class="doc-meta-inline mono">
                              ${iconCalendar()}
                              <span>${activeDoc.documentDate || activeDoc.createdAt.slice(0, 10)}</span>
                            </span>
                            ${activeDoc.source
                              ? html`
                                  <span class="doc-meta-inline">
                                    <strong>${t.documents.sourceLabel}:</strong> ${activeDoc.source}
                                  </span>
                                `
                              : ''}
                          </div>
                        </div>
                      </div>
                    `
                  : ''}

                <app-document-previewer
                  .document="${activeDoc}"
                  .documents="${filteredDocs}"
                  show-expand
                  height="auto"
                  @select-document="${(e: CustomEvent<{ document: DocumentItem }>) =>
                    (this.activeDocId = e.detail.document.id)}"
                  @expand="${(e: CustomEvent<{ document: DocumentItem }>) =>
                    (this.expandedDoc = e.detail.document)}"
                ></app-document-previewer>

                ${activeDoc ? this.renderTagsBar(activeDoc, t, canEditActive) : ''}
              </div>
            </div>
          `}

      ${this.renderUploadModal(t)}
      ${this.renderExpandedPreviewModal(t)}
    `;
  }

  private renderUploadModal(t: ReturnType<typeof getTranslation>) {
    const presetProjectId = this.scope === 'project' ? this.entityId : null;
    const presetCompanyId =
      this.scope === 'company'
        ? this.entityId
        : this.scope === 'project'
          ? store.projects.find((p) => p.id === this.entityId)?.companyId || null
          : this.scope === 'employee'
            ? store.users.find((u) => u.id === this.entityId)?.companyId || null
            : store.contracts.find((c) => c.id === this.entityId)?.companyId || null;
    const presetContractId = this.scope === 'contract' ? this.entityId : null;

    return html`
      <app-document-form
        .open="${this.uploadOpen}"
        .presetProjectId="${presetProjectId}"
        .presetCompanyId="${presetCompanyId}"
        .presetContractId="${presetContractId}"
        .presetCategory="${this.scope === 'contract' ? 'contract' : null}"
        .contextTitle="${this.uploadLabel || t.documents.uploadDocument}"
        @close="${() => (this.uploadOpen = false)}"
        @saved="${(e: CustomEvent<DocumentFormSavedDetail>) => {
          this.uploadOpen = false;
          if (e.detail?.document?.id) {
            this.activeDocId = e.detail.document.id;
          }
        }}"
      ></app-document-form>
    `;
  }

  private renderExpandedPreviewModal(t: ReturnType<typeof getTranslation>) {
    return html`
      <app-modal
        ?open="${Boolean(this.expandedDoc)}"
        size="xl"
        caption="${this.expandedDoc?.title || ''}"
        @close="${() => (this.expandedDoc = null)}"
      >
        ${this.expandedDoc
          ? html`
              <app-document-previewer
                .document="${this.expandedDoc}"
                .showHeader="${false}"
                height="auto"
                style="height: min(75vh, 640px);"
              ></app-document-previewer>
            `
          : ''}
        <div slot="footer">
          ${this.expandedDoc
            ? html`
                <app-button
                  variant="secondary"
                  @click="${() => this.expandedDoc && downloadDocumentFile(this.expandedDoc)}"
                >
                  <span slot="icon-start">${iconDownload(14)}</span>
                  <span>${t.documents.downloadFile}</span>
                </app-button>
              `
            : ''}
          <app-button variant="ghost" @click="${() => (this.expandedDoc = null)}">
            ${t.common.close}
          </app-button>
        </div>
      </app-modal>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-doc-library': AppDocLibrary;
  }
}
