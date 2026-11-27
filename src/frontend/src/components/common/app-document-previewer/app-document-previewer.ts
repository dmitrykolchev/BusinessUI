import { LitElement, PropertyValues, TemplateResult, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { getTranslation } from '../../../i18n';
import { store } from '../../../state/store';
import { DocumentItem } from '../../../types';
import {
  dataUrlToBlobUrl,
  downloadDocumentFile,
  formatFileSize,
  formatJsonPretty,
  isImageMimeOrExt,
  isPdfMimeOrExt,
  isTextMimeOrExt,
  parseCsvRows,
} from '../document-utils';
import {
  iconCheck,
  iconChevronLeft,
  iconChevronRight,
  iconCopy,
  iconDownload,
  iconFile,
  iconFileCode,
  iconFileText,
  iconGrid,
  iconImage,
  iconMaximize,
  iconWrapText,
  iconZoomIn,
  iconZoomOut,
} from '../icons';
import '../app-button/app-button';
// Markdown preview uses the same components as the Blog: app-markdown renders the
// formatted view, app-code-editor (Monaco, language markdown) shows the source.
import '../app-markdown/app-markdown';
import '../app-code-editor/app-code-editor';
import { eventValue } from '../event-value';
import '../app-toggle-button/app-toggle-button';
import '../app-segmented-switch/app-segmented-switch';
import '../app-empty-state/app-empty-state';
import '../app-status-chip/app-status-chip';
// zoom-бар изображения — тот же канон, что в читалке статей Блога: app-toolbar с
// icon-кнопками шага 5% и dropdown-кнопкой меню фиксированных масштабов
import '../app-menu-header/app-menu-header';
import '../app-menu-item/app-menu-item';
import '../app-toolbar/app-toolbar';
import '../app-toolbar-button/app-toolbar-button';
import type { MenuItemSelectDetail } from '../app-menu-item/app-menu-item';
import styles from './app-document-previewer.css';

// detail of the `select-document`, `expand` and `download` events (AGENTS.md §6)
export interface DocumentPreviewerDocumentDetail {
  document: DocumentItem;
}

type PreviewKind = 'pdf' | 'image' | 'markdown' | 'csv' | 'json' | 'text' | 'binary';

// фиксированный набор масштабов предпросмотра — тот же канон, что в читалке Блога:
// Zoom In / Out шагают по 5% между границами набора, dropdown выбирает пресет
const ZOOM_SCALES = [50, 75, 90, 100, 110, 125, 150, 175, 200];
const ZOOM_STEP = 5;

@customElement('app-document-previewer')
export class AppDocumentPreviewer extends LitElement {
  @property({ type: Object, attribute: false }) document: DocumentItem | null = null;
  @property({ type: Array, attribute: false }) documents: DocumentItem[] = [];
  @property({ type: Boolean }) compact = false;
  @property({ type: Boolean, attribute: 'show-header' }) showHeader = true;
  @property({ type: Boolean, attribute: 'show-expand' }) showExpand = false;
  @property({ type: String }) height = '540px';

  @state() private currentLang = store.customization.language;
  // same theme mapping as the Blog editor (Monaco dark / light)
  @state() private editorTheme: 'dark' | 'light' =
    store.customization.theme === 'light' ? 'light' : 'dark';
  @state() private zoom = 1;
  @state() private checkerboardBg = false;
  @state() private textViewMode: 'rendered' | 'raw' = 'rendered';
  @state() private showLineNumbers = true;
  @state() private wordWrap = true;
  @state() private copiedContent = false;
  @state() private pdfBlobUrl: string | null = null;

  private lastPdfKey = '';
  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.currentLang = store.customization.language;
    this.editorTheme = store.customization.theme === 'light' ? 'light' : 'dark';
    this.unsubscribe = store.subscribe(() => {
      this.currentLang = store.customization.language;
      this.editorTheme = store.customization.theme === 'light' ? 'light' : 'dark';
    });
    this.syncPdfBlobUrl();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
    this.revokePdfUrl();
  }

  protected updated(changed: PropertyValues) {
    if (changed.has('document')) {
      const prev = changed.get('document') as DocumentItem | null | undefined;
      if (prev?.id !== this.document?.id) {
        this.zoom = 1;
        this.copiedContent = false;
        this.textViewMode = 'rendered';
      }
      this.syncPdfBlobUrl();
    }
  }

  private revokePdfUrl() {
    if (this.pdfBlobUrl) {
      URL.revokeObjectURL(this.pdfBlobUrl);
      this.pdfBlobUrl = null;
      this.lastPdfKey = '';
    }
  }

  private syncPdfBlobUrl() {
    const doc = this.document;
    if (!doc || !isPdfMimeOrExt(doc.mimeType, doc.extension) || !doc.dataUrl) {
      this.revokePdfUrl();
      return;
    }
    const key = `${doc.id}:${doc.version}:${doc.dataUrl.slice(0, 64)}:${doc.dataUrl.length}`;
    if (key === this.lastPdfKey && this.pdfBlobUrl) return;
    this.revokePdfUrl();
    this.pdfBlobUrl = dataUrlToBlobUrl(doc.dataUrl, 'application/pdf');
    this.lastPdfKey = key;
  }

  private detectKind(doc: DocumentItem): PreviewKind {
    const ext = (doc.extension || '').toLowerCase();
    if (isPdfMimeOrExt(doc.mimeType, ext)) return 'pdf';
    if (isImageMimeOrExt(doc.mimeType, ext)) return 'image';
    if (ext === 'md' || ext === 'markdown' || doc.mimeType === 'text/markdown') return 'markdown';
    if (ext === 'csv' || ext === 'tsv' || doc.mimeType === 'text/csv') return 'csv';
    if (ext === 'json' || doc.mimeType === 'application/json') return 'json';
    if (isTextMimeOrExt(doc.mimeType, ext)) return 'text';
    return 'binary';
  }

  private resolveTextPayload(doc: DocumentItem): string {
    if (typeof doc.textContent === 'string' && doc.textContent.length > 0) {
      return doc.textContent;
    }
    if (!doc.dataUrl || !doc.dataUrl.startsWith('data:')) return '';
    try {
      const commaIdx = doc.dataUrl.indexOf(',');
      if (commaIdx === -1) return '';
      const meta = doc.dataUrl.slice(5, commaIdx);
      const dataPart = doc.dataUrl.slice(commaIdx + 1);
      if (/;base64/i.test(meta)) {
        const binary = atob(dataPart);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        return new TextDecoder('utf-8').decode(bytes);
      }
      return decodeURIComponent(dataPart);
    } catch {
      return '';
    }
  }

  private resolveImageSrc(doc: DocumentItem): string | null {
    if (doc.dataUrl) return doc.dataUrl;
    if ((doc.extension || '').toLowerCase() === 'svg' && doc.textContent) {
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(doc.textContent)}`;
    }
    return null;
  }

  private emitSelectDocument(doc: DocumentItem) {
    this.dispatchEvent(
      new CustomEvent<DocumentPreviewerDocumentDetail>('select-document', {
        detail: { document: doc },
        bubbles: true,
        composed: true,
      })
    );
  }

  private emitExpand(doc: DocumentItem) {
    this.dispatchEvent(
      new CustomEvent<DocumentPreviewerDocumentDetail>('expand', {
        detail: { document: doc },
        bubbles: true,
        composed: true,
      })
    );
  }

  // Zoom In / Out шагают по ZOOM_STEP процентов, кламп по границам набора пресетов;
  // items dropdown-меню — фиксированный пресетный набор (как в читалке Блога)
  private zoomStep(delta: number) {
    const min = ZOOM_SCALES[0];
    const max = ZOOM_SCALES[ZOOM_SCALES.length - 1];
    const pct = Math.round(this.zoom * 100);
    this.zoom = +(Math.max(min, Math.min(max, pct + delta * ZOOM_STEP)) / 100).toFixed(2);
  }

  private handleZoomSelect(e: CustomEvent<MenuItemSelectDetail>) {
    // items меню несут процент как стабильный код (§1); checked-state пересчитывается
    // из zoom при рендере — список ведёт себя как radio-группа
    const pct = Number(e.detail.value);
    if (ZOOM_SCALES.includes(pct)) this.zoom = pct / 100;
  }

  private handleCopyText(text: string) {
    navigator.clipboard?.writeText(text);
    this.copiedContent = true;
    window.setTimeout(() => {
      this.copiedContent = false;
    }, 1500);
  }

  private renderCsvTable(raw: string): TemplateResult {
    const rows = parseCsvRows(raw);
    if (rows.length === 0) {
      return this.renderCodeEditor(raw, 'plaintext');
    }
    const headers = rows[0];
    const body = rows.slice(1);
    return html`
      <div class="csv-wrap">
        <table class="csv-table">
          <thead>
            <tr>
              <th class="csv-row-num">#</th>
              ${headers.map((cell) => html`<th>${cell}</th>`)}
            </tr>
          </thead>
          <tbody>
            ${body.map(
              (row, rowIdx) => html`
                <tr>
                  <td class="csv-row-num">${rowIdx + 1}</td>
                  ${headers.map((_, colIdx) => html`<td>${row[colIdx] ?? ''}</td>`)}
                </tr>
              `
            )}
          </tbody>
        </table>
      </div>
    `;
  }

  // исходник текстовых файлов — app-code-editor (Monaco): подсветка синтаксиса по id
  // языка, свои полосы прокрутки, номера строк и перенос из тулбара предпросмотра
  private renderCodeEditor(raw: string, language: string): TemplateResult {
    return html`
      <app-code-editor
        class="code-editor-pane"
        language="${language}"
        .theme="${this.editorTheme}"
        word-wrap="${this.wordWrap ? 'on' : 'off'}"
        line-numbers="${this.showLineNumbers ? 'on' : 'off'}"
        .folding="${false}"
        .readonly="${true}"
        .value="${raw}"
      ></app-code-editor>
    `;
  }

  // расширение файла задаёт язык Monaco (json, sql, yaml, typescript…); текстовые
  // форматы без подсветки — plaintext
  private monacoLanguage(doc: DocumentItem): string {
    const ext = (doc.extension || '').toLowerCase();
    const langByExt: Record<string, string> = {
      json: 'json',
      md: 'markdown',
      markdown: 'markdown',
      sql: 'sql',
      yaml: 'yaml',
      yml: 'yaml',
      html: 'html',
      css: 'css',
      scss: 'scss',
      less: 'less',
      js: 'javascript',
      ts: 'typescript',
      xml: 'xml',
      py: 'python',
      sh: 'shell',
    };
    return langByExt[ext] || 'plaintext';
  }

  render() {
    const t = getTranslation(this.currentLang);
    const doc = this.document;

    if (!doc) {
      return html`
        <div class="empty-shell">
          <app-empty-state
            compact
            caption="${t.documents.previewTitle}"
            description="${t.documents.previewerSelectPrompt}"
          ></app-empty-state>
        </div>
      `;
    }

    const kind = this.detectKind(doc);
    const extLabel = (doc.extension || 'file').slice(0, 4).toUpperCase();
    const docList = this.documents || [];
    const currentIdx = docList.findIndex((item) => item.id === doc.id);
    const hasPrev = currentIdx > 0;
    const hasNext = currentIdx >= 0 && currentIdx < docList.length - 1;

    const tileClass =
      kind === 'pdf'
        ? 'is-pdf'
        : kind === 'image'
        ? 'is-image'
        : kind !== 'binary'
        ? 'is-code'
        : '';
    const tileIcon =
      kind === 'image'
        ? iconImage(14)
        : kind === 'pdf'
        ? iconFileText(14)
        : kind !== 'binary'
        ? iconFileCode(14)
        : iconFile(14);

    const rawText =
      kind === 'markdown' || kind === 'csv' || kind === 'json' || kind === 'text'
        ? this.resolveTextPayload(doc)
        : '';
    const formattedText = kind === 'json' ? formatJsonPretty(rawText) : rawText;
    const lineCount = formattedText ? formattedText.replace(/\r\n/g, '\n').split('\n').length : 0;
    const imageSrc = kind === 'image' ? this.resolveImageSrc(doc) : null;
    // панели скроллят сами: app-markdown рендер-панелью, Monaco — своими полосами,
    // PDF — встроенным просмотрщиком iframe. Внешняя панель viewport не скроллит и не
    // резервирует место под скроллбар — полоса стоит у границы контейнера
    const isInnerScrollPane =
      kind === 'pdf' ||
      (kind === 'markdown' && !!formattedText) ||
      ((kind === 'json' || kind === 'text') && !!formattedText) ||
      (kind === 'csv' && !!formattedText && this.textViewMode === 'raw');

    return html`
      <div class="previewer-shell ${this.compact ? 'is-compact' : ''}">
        ${this.showHeader
          ? html`
              <header class="previewer-header">
                <div class="header-left">
                  <div class="ext-tile ${tileClass}">
                    ${tileIcon}
                    <span>${extLabel}</span>
                  </div>
                  <div class="header-titles">
                    <h4 class="doc-title" title="${doc.title}">${doc.title}</h4>
                    <div class="doc-meta-line">
                      <span class="mono">${doc.fileName}</span>
                      <span>·</span>
                      <span class="mono">v${doc.version}</span>
                      <span>·</span>
                      <span class="mono">${formatFileSize(doc.sizeBytes, t)}</span>
                      <app-status-chip
                        domain="document"
                        status="${doc.status}"
                        appearance="soft"
                        size="sm"
                      ></app-status-chip>
                    </div>
                  </div>
                </div>

                <div class="header-actions">
                  ${docList.length > 1 && currentIdx >= 0
                    ? html`
                        <div class="nav-pager">
                          <app-button
                          size="sm"
                            variant="icon"
                            title="${t.documents.prevDoc}"
                            .disabled="${!hasPrev}"
                            @click="${() => hasPrev && this.emitSelectDocument(docList[currentIdx - 1])}"
                          >
                            <span slot="start">${iconChevronLeft('sm')}</span>
                          </app-button>
                          <span class="nav-index">${currentIdx + 1}/${docList.length}</span>
                          <app-button
                          size="sm"
                            variant="icon"
                            title="${t.documents.nextDoc}"
                            .disabled="${!hasNext}"
                            @click="${() => hasNext && this.emitSelectDocument(docList[currentIdx + 1])}"
                          >
                            <span slot="start">${iconChevronRight('sm')}</span>
                          </app-button>
                        </div>
                      `
                    : ''}
                  ${this.showExpand
                    ? html`
                        <app-button
                        size="sm"
                          variant="icon"
                          title="${t.documents.expandPreview}"
                          @click="${() => this.emitExpand(doc)}"
                        >
                          <span slot="start">${iconMaximize('sm')}</span>
                        </app-button>
                      `
                    : ''}
                  <app-button
                    size="sm"
                    variant="outline"
                    @click="${() => {
                      downloadDocumentFile(doc);
                      this.dispatchEvent(
                        new CustomEvent<DocumentPreviewerDocumentDetail>('download', {
                          detail: { document: doc },
                          bubbles: true,
                          composed: true,
                        })
                      );
                    }}"
                  >
                    <span slot="icon-start">${iconDownload(14)}</span>
                    <span>${t.documents.downloadFile}</span>
                  </app-button>
                </div>
              </header>
            `
          : ''}

        ${this.renderToolbar(kind, doc, formattedText, lineCount, imageSrc, t)}

        <div class="viewport ${isInnerScrollPane ? 'is-inner-scroll' : ''}" style="height: ${this.height};">
          ${this.renderViewportBody(kind, doc, formattedText, imageSrc, t)}
        </div>
      </div>
    `;
  }

  private renderToolbar(
    kind: PreviewKind,
    _doc: DocumentItem,
    formattedText: string,
    lineCount: number,
    imageSrc: string | null,
    t: ReturnType<typeof getTranslation>
  ) {
    if (kind === 'pdf') {
      return html`
        <div class="toolbar-bar">
          <div class="toolbar-group">
            <span class="toolbar-pill-info">${t.documents.pdfViewerTitle}</span>
          </div>
          <div class="toolbar-group">
            <span class="toolbar-pill-info">PDF 1.4</span>
          </div>
        </div>
      `;
    }

    if (kind === 'image' && imageSrc) {
      const pct = Math.round(this.zoom * 100);
      return html`
        <div class="toolbar-bar">
          <div class="toolbar-group">
            <app-toggle-button
              size="sm"
              ?pressed="${this.checkerboardBg}"
              title="${t.documents.toggleGridBg}"
              @change="${(e: CustomEvent<{ pressed: boolean }>) => (this.checkerboardBg = e.detail.pressed)}"
            >
              <span slot="start">${iconGrid('sm')}</span>
              <span>${t.documents.toggleGridBg}</span>
            </app-toggle-button>
          </div>
          <div class="toolbar-group">
            <!-- zoom-бар как в читалке Блога: icon-кнопки шага 5% + dropdown с меню
                 фиксированных масштабов (checkable, radio-семантика); ряд прижат
                 вправо, как reader-zoom в читалке -->
            <app-toolbar size="sm" appearance="bare" class="image-zoom">
              <app-toolbar-button
                aria-label="${t.documents.zoomOut}"
                ?disabled="${pct <= ZOOM_SCALES[0]}"
                @click="${() => this.zoomStep(-1)}"
              >
                <span slot="start">${iconZoomOut(15)}</span>
              </app-toolbar-button>
              <app-toolbar-button
                aria-label="${t.documents.imageScaleLabel}"
                @select="${(e: CustomEvent<MenuItemSelectDetail>) => this.handleZoomSelect(e)}"
              >
                <span>${pct}%</span>
                <app-menu-header label="${t.documents.imageScaleLabel}"></app-menu-header>
                ${ZOOM_SCALES.map(
                  (scale) => html`
                    <app-menu-item
                      value="${scale}"
                      checkable
                      .checked="${pct === scale}"
                      label="${scale}%"
                    ></app-menu-item>
                  `
                )}
              </app-toolbar-button>
              <app-toolbar-button
                aria-label="${t.documents.zoomIn}"
                ?disabled="${pct >= ZOOM_SCALES[ZOOM_SCALES.length - 1]}"
                @click="${() => this.zoomStep(1)}"
              >
                <span slot="start">${iconZoomIn(15)}</span>
              </app-toolbar-button>
            </app-toolbar>
          </div>
        </div>
      `;
    }

    if ((kind === 'markdown' || kind === 'csv' || kind === 'json' || kind === 'text') && formattedText) {
      const isRichToggle = kind === 'markdown' || kind === 'csv';
      const showingSource = !isRichToggle || this.textViewMode === 'raw';

      return html`
        <div class="toolbar-bar">
          <div class="toolbar-group">
            ${isRichToggle
              ? html`
                  <app-segmented-switch
                    size="sm"
                    .value="${this.textViewMode}"
                    .options="${[
                      { value: 'rendered', label: kind === 'csv' ? t.documents.tableView : t.documents.renderedView },
                      { value: 'raw', label: t.documents.rawView },
                    ]}"
                    @change="${(e: CustomEvent<{ value: string }>) => (this.textViewMode = eventValue(e) as 'rendered' | 'raw')}"
                  ></app-segmented-switch>
                `
              : ''}

            ${showingSource
              ? html`
                  <app-toggle-button
                    size="sm"
                    ?pressed="${this.showLineNumbers}"
                    @change="${(e: CustomEvent<{ pressed: boolean }>) => (this.showLineNumbers = e.detail.pressed)}"
                  >
                    <span slot="start">#</span>
                    <span>${t.documents.lineNumbers}</span>
                  </app-toggle-button>
                  <app-toggle-button
                    size="sm"
                    ?pressed="${this.wordWrap}"
                    @change="${(e: CustomEvent<{ pressed: boolean }>) => (this.wordWrap = e.detail.pressed)}"
                  >
                    <span slot="start">${iconWrapText('sm')}</span>
                    <span>${t.documents.wordWrap}</span>
                  </app-toggle-button>
                `
              : ''}
          </div>

          <div class="toolbar-group">
            <span class="toolbar-pill-info">${t.documents.linesCount(lineCount)}</span>
            <app-button
              size="sm"
              variant="icon"
              title="${t.viewTexts.documents.copyContent}"
              @click="${() => this.handleCopyText(formattedText)}"
            >
              <span slot="start">${this.copiedContent ? iconCheck('sm') : iconCopy('sm')}</span>
            </app-button>
          </div>
        </div>
      `;
    }

    return '';
  }

  private renderViewportBody(
    kind: PreviewKind,
    doc: DocumentItem,
    formattedText: string,
    imageSrc: string | null,
    t: ReturnType<typeof getTranslation>
  ) {
    if (kind === 'pdf') {
      if (this.pdfBlobUrl) {
        return html`
          <iframe
            class="pdf-frame"
            src="${this.pdfBlobUrl}#toolbar=1&navpanes=0"
            title="${doc.title}"
          ></iframe>
        `;
      }
      return this.renderFallback(doc, t.documents.pdfUnavailableHint, t);
    }

    if (kind === 'image' && imageSrc) {
      return html`
        <div class="image-viewport ${this.checkerboardBg ? 'has-checkerboard' : ''}">
          <div class="image-stage" style="zoom: ${this.zoom};">
            <img src="${imageSrc}" alt="${doc.title}" />
          </div>
        </div>
      `;
    }

    if (kind === 'markdown' && formattedText) {
      return this.textViewMode === 'rendered'
        ? html`
            <div class="md-render-pane">
              <app-markdown .content="${formattedText}"></app-markdown>
            </div>
          `
        : this.renderCodeEditor(formattedText, 'markdown');
    }

    if (kind === 'csv' && formattedText) {
      return this.textViewMode === 'rendered'
        ? this.renderCsvTable(formattedText)
        : this.renderCodeEditor(formattedText, 'plaintext');
    }

    if ((kind === 'json' || kind === 'text') && formattedText) {
      return this.renderCodeEditor(formattedText, this.monacoLanguage(doc));
    }

    return this.renderFallback(doc, t.documents.binaryPreviewHint, t);
  }

  private renderFallback(
    doc: DocumentItem,
    hint: string,
    t: ReturnType<typeof getTranslation>
  ) {
    return html`
      <div class="fallback-box">
        <div class="fallback-icon">${iconFile(26)}</div>
        <h4 class="fallback-title">${t.documents.previewNotAvailable}</h4>
        <p class="fallback-desc">${hint}</p>
        <div class="doc-meta-line">
          <span class="mono">${doc.fileName}</span>
          <span>·</span>
          <span class="mono">${doc.mimeType}</span>
          <span>·</span>
          <span class="mono">${formatFileSize(doc.sizeBytes, t)}</span>
        </div>
        <app-button variant="secondary" size="sm" @click="${() => downloadDocumentFile(doc)}">
          <span slot="icon-start">${iconDownload(14)}</span>
          <span>${t.documents.downloadFile}</span>
        </app-button>
      </div>
    `;
  }
}
