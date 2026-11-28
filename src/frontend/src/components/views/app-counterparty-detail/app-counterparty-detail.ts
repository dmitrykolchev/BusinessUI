import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { formatMoney } from '../../common/app-money/app-money';
import { getTranslation } from '../../../i18n';
import {
  BankRequisite,
  Contract,
  Counterparty,
  CounterpartyContact,
} from '../../../types';
import {
  iconChevronLeft,
  iconChevronRight,
  iconEdit,
  iconFileText,
  iconFolder,
  iconFolderOpen,
  iconLandmark,
  iconMessageSquare,
  iconPlus,
  iconTrash,
  iconUpload,
  iconUsers,
} from '../../common/icons';
import '../../common/app-badge/app-badge';
import '../../common/app-status-chip/app-status-chip';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-button/app-button';
import '../../common/app-link/app-link';
import '../../common/app-select/app-select';
import '../../common/app-counterparty-form/app-counterparty-form';
import '../../common/app-contract-form/app-contract-form';
import '../../common/app-empty-state/app-empty-state';
import '../../common/app-entity-emblem/app-entity-emblem';
import '../../common/app-meta-grid/app-meta-grid';
import '../../common/app-section-card/app-section-card';
import '../../common/app-tabs/app-tabs';
import type { TabsChangeDetail } from '../../common/app-tabs/app-tabs';
import '../../common/app-tab-item/app-tab-item';
import '../../common/app-bank-requisites/app-bank-requisites';
import type { AppBankRequisites } from '../../common/app-bank-requisites/app-bank-requisites';
import '../../common/app-counterparty-contacts/app-counterparty-contacts';
import '../../common/app-entity-reminders/app-entity-reminders';
import '../../common/app-doc-library/app-doc-library';
import type { AppCounterpartyContacts } from '../../common/app-counterparty-contacts/app-counterparty-contacts';
import styles from './app-counterparty-detail.css';
import { eventValue } from '../../common/event-value';

type CounterpartyDetailTab = 'contracts' | 'projects' | 'contacts' | 'banks' | 'documents';

@customElement('app-counterparty-detail')
export class AppCounterpartyDetail extends LitElement {
  @state() private counterparties: Counterparty[] = store.counterparties;
  @state() private detailCounterpartyId: string =
    store.detailCounterpartyId || store.counterparties[0]?.id || '';
  @state() private currentLang = store.customization.language;
  @state() private activeTab: CounterpartyDetailTab = 'contracts';

  // Edit Counterparty modal
  @state() private editModalOpen = false;

  @state() private confirmDeleteOpen = false;

  // Quick Contract creation modal
  @state() private contractModalOpen = false;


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
    this.counterparties = store.counterparties;
    this.currentLang = store.customization.language;
    const candidate = store.detailCounterpartyId || this.detailCounterpartyId;
    if (candidate && this.counterparties.some((c) => c.id === candidate)) {
      this.detailCounterpartyId = candidate;
    } else {
      this.detailCounterpartyId = this.counterparties[0]?.id || '';
    }
  }


  private toRub(amount: number, currency: string, asOfDate?: string): number {
    return store.convertToRub(amount, currency, asOfDate);
  }

  private handleBankAccountsChange(cp: Counterparty, bankAccounts: BankRequisite[]) {
    store.updateCounterparty({ ...cp, bankAccounts });
  }

  private openAddBankAccount() {
    const el = this.shadowRoot?.querySelector('app-bank-requisites') as AppBankRequisites | null;
    el?.openAddEditor();
  }

  private handleContactsChange(cp: Counterparty, contacts: CounterpartyContact[]) {
    store.updateCounterparty({ ...cp, contacts });
  }

  private openAddContactPerson() {
    const el = this.shadowRoot?.querySelector(
      'app-counterparty-contacts'
    ) as AppCounterpartyContacts | null;
    el?.openAddEditor();
  }

  // the upload button lives in the section-card header, the modal lives in app-doc-library
  private openLibraryUpload() {
    const lib = this.shadowRoot?.querySelector('app-doc-library');
    if (lib) lib.openUpload();
  }

  private renderStars(rating: number): string {
    const clamped = Math.max(1, Math.min(5, Math.round(rating || 5)));
    return '★'.repeat(clamped) + '☆'.repeat(5 - clamped);
  }

  render() {
    const t = getTranslation(this.currentLang);
    const cp = this.counterparties.find((c) => c.id === this.detailCounterpartyId) || null;

    if (!cp) {
      return html`
        <div class="page-shell">
          <app-empty-state caption="${t.viewTexts.counterpartyDetail.emptyNotFound}">
            <app-button slot="action" variant="primary" @click="${() => store.setActiveView('counterparties')}">
              <span slot="icon-start">${iconChevronLeft(16)}</span>
              <span>${t.counterpartyDetail.backToCounterparties}</span>
            </app-button>
          </app-empty-state>
        </div>
      `;
    }

    const canEdit = store.can('crm:counterparty:edit');
    const canDelete = store.can('crm:counterparty:delete');
    const canCreateContract = store.canInAnyProject('finance:contract:create');
    const canViewContracts = store.can('finance:contract:view') || store.canInAnyProject('finance:contract:view');
    const canViewProjects = store.can('workspace:project:view') || store.canInAnyProject('workspace:project:view');
    const canViewDocs =
      store.can('knowledge:document:view') || store.canInAnyProject('knowledge:document:view');
    const canCreateDoc =
      store.can('knowledge:document:create') || store.canInAnyProject('knowledge:document:create');

    const availableTabs: CounterpartyDetailTab[] = [];
    if (canViewContracts) availableTabs.push('contracts');
    if (canViewProjects) availableTabs.push('projects');
    availableTabs.push('contacts', 'banks');
    if (canViewDocs) availableTabs.push('documents');
    const effectiveTab: CounterpartyDetailTab = availableTabs.includes(this.activeTab)
      ? this.activeTab
      : availableTabs[0];

    const cpContracts = store.contracts.filter(
      (c) =>
        c.counterpartyId === cp.id &&
        (c.projectId
          ? store.canInProject('finance:contract:view', c.projectId, { ownerId: c.ownerId })
          : store.can('finance:contract:view', c.ownerId))
    );
    const cpProjects = store.projects.filter(
      (p) =>
        store.canAccessProject(p.id) &&
        (p.counterpartyId === cp.id || cpContracts.some((c) => c.projectId === p.id))
    );

    const cpDocs = store.documents
      .filter((d) => d.counterpartyId === cp.id)
      .filter((d) =>
        d.projectId
          ? store.canInProject('knowledge:document:view', d.projectId)
          : store.can('knowledge:document:view')
      );

    const totalContractRub = cpContracts
      .filter((c) => c.status !== 'terminated')
      .reduce((sum, c) => sum + this.toRub(c.amount, c.currency, c.startDate), 0);

    const cpSwitchOptions = this.counterparties.map((c) => ({
      value: c.id,
      label: c.name,
    }));

    const cpContacts = cp.contacts || [];
    const primaryContact = cpContacts.find((c) => c.isPrimary) || cpContacts[0];
    const primaryContactLabel = primaryContact
      ? `${primaryContact.fullName}${cpContacts.length > 1 ? ` (+${cpContacts.length - 1})` : ''}`
      : cp.contactPerson || '—';

    return html`
      <div class="page-shell">
        <div class="top-nav-bar">
          <div class="nav-left">
            <app-button
              variant="outline"
              size="sm"
              @click="${() => store.setActiveView('counterparties')}"
            >
              <span slot="icon-start">${iconChevronLeft(15)}</span>
              <span>${t.counterpartyDetail.backToCounterparties}</span>
            </app-button>

            <div class="cp-switcher">
              <app-select
                size="sm"
                .value="${cp.id}"
                .options="${cpSwitchOptions}"
                @change="${(e: CustomEvent<{ value: string }>) =>
                  store.openCounterpartyDetail(eventValue(e))}"
              ></app-select>
            </div>
          </div>

          <div class="nav-actions">
            ${canCreateContract
              ? html`
                  <app-button
                    size="sm"
                    variant="primary"
                    @click="${() => this.openCreateContractModal(cp)}"
                  >
                    <span slot="icon-start">${iconPlus(15)}</span>
                    <span>${t.counterpartyDetail.createContract}</span>
                  </app-button>
                `
              : ''}
            ${canEdit
              ? html`
                  <app-button
                    size="sm"
                    variant="secondary"
                    @click="${() => this.openEditModal(cp)}"
                  >
                    <span slot="icon-start">${iconEdit(14)}</span>
                    <span>${t.common.edit}</span>
                  </app-button>
                `
              : ''}
            ${canDelete
              ? html`
                  <app-button
                    action="delete"
                    size="sm"
                    variant="icon"
                    title="${t.common.delete}"
                    @click="${() => (this.confirmDeleteOpen = true)}"
                  >
                    <span slot="start">${iconTrash(15)}</span>
                  </app-button>
                `
              : ''}
          </div>
        </div>

        <!-- Hero Card -->
        <section class="overview-card">
          <div class="hero-top">
            <div class="hero-identity">
              <app-entity-emblem entity="counterparty" size="lg"></app-entity-emblem>
              <div class="title-block">
                <div class="title-row">
                  <app-entity-emblem entity="counterparty" variant="pill" size="sm"></app-entity-emblem>
                  <h1 class="cp-title">${cp.name}</h1>
                  <app-status-chip domain="counterpartyType" status="${cp.type}" appearance="soft" size="sm"></app-status-chip>
                  <app-status-chip domain="counterparty" status="${cp.status}" appearance="outline" size="sm"></app-status-chip>
                </div>
                <div class="cp-legal-sub">
                  <span>${cp.legalName}</span>
                  <span aria-hidden="true">·</span>
                  <span class="mono">${t.viewTexts.companyDetail.taxIdLabel} ${cp.inn}${cp.kpp ? ` / ${cp.kpp}` : ''}</span>
                  <span aria-hidden="true">·</span>
                  <span>${cp.city}</span>
                  <span aria-hidden="true">·</span>
                  <span class="rating-stars" title="${cp.rating}/5">${this.renderStars(cp.rating)}</span>
                </div>
              </div>
            </div>
          </div>

          <p class="cp-notes">${cp.notes || '—'}</p>

          <div class="kpi-strip">
            ${canViewContracts
              ? html`
                  <div class="kpi-cell">
                    <span class="kpi-label">${t.counterpartyDetail.totalContractSum} (RUB)</span>
                    <span class="kpi-val">${formatMoney(totalContractRub)}</span>
                  </div>
                `
              : ''}
            <div class="kpi-cell">
              <span class="kpi-label">${t.counterpartyDetail.projectsCount}</span>
              <span class="kpi-val">${cpProjects.length}</span>
            </div>
          </div>

          <app-meta-grid
            columns="3"
            .items="${[
              { label: t.viewTexts.counterparties.labelContactPerson, value: primaryContactLabel },
              { label: t.viewTexts.counterparties.labelPhone, value: primaryContact?.phone || cp.phone || '—', mono: true },
              { label: 'Email', value: primaryContact?.email || cp.email || '—' },
              { label: t.viewTexts.counterparties.labelCity, value: cp.city || '—' },
              { label: t.viewTexts.counterpartyDetail.taxIdLabel, value: `${cp.inn}${cp.kpp ? ` / ${cp.kpp}` : ''}`, mono: true },
              ...(primaryContact?.position
                ? [{ label: t.contactPersons.positionLabel, value: primaryContact.position }]
                : []),
            ]}"
          ></app-meta-grid>
        </section>

        <!-- Section Navigation Tabs -->
        <div class="detail-tabs-bar">
          <app-tabs
            size="md"
            .active="${effectiveTab}"
            @tab-change="${(e: CustomEvent<TabsChangeDetail>) => {
              this.activeTab = e.detail.value as CounterpartyDetailTab;
            }}"
          >
            ${canViewContracts
              ? html`
                  <app-tab-item value="contracts">
                    <span slot="start">${iconFileText(15)}</span>
                    <span>${t.counterpartyDetail.contractsTitle}</span>
                    <app-badge slot="end" variant="default" appearance="soft" size="sm">
                      ${cpContracts.length}
                    </app-badge>
                  </app-tab-item>
                `
              : ''}

            ${canViewProjects
              ? html`
                  <app-tab-item value="projects">
                    <span slot="start">${iconFolder(15)}</span>
                    <span>${t.counterpartyDetail.projectsTitle}</span>
                    <app-badge slot="end" variant="default" appearance="soft" size="sm">
                      ${cpProjects.length}
                    </app-badge>
                  </app-tab-item>
                `
              : ''}

            <app-tab-item value="contacts">
              <span slot="start">${iconUsers(15)}</span>
              <span>${t.contactPersons.title}</span>
              <app-badge slot="end" variant="default" appearance="soft" size="sm">
                ${cpContacts.length}
              </app-badge>
            </app-tab-item>

            <app-tab-item value="banks">
              <span slot="start">${iconLandmark(15)}</span>
              <span>${t.bankAccounts.title}</span>
              <app-badge slot="end" variant="default" appearance="soft" size="sm">
                ${(cp.bankAccounts || []).length}
              </app-badge>
            </app-tab-item>

            ${canViewDocs
              ? html`
                  <app-tab-item value="documents">
                    <span slot="start">${iconFolderOpen(15)}</span>
                    <span>${t.viewTexts.counterpartyDetail.tabDocuments}</span>
                    <app-badge slot="end" variant="default" appearance="soft" size="sm">
                      ${cpDocs.length}
                    </app-badge>
                  </app-tab-item>
                `
              : ''}
          </app-tabs>
        </div>
        ${effectiveTab === 'contracts'
          ? html`
              <div class="tab-panel">
                <app-section-card caption="${t.counterpartyDetail.contractsTitle}" subtitle="(${cpContracts.length})">
                  <span slot="icon">${iconFileText(18)}</span>
                  ${canCreateContract
                    ? html`
                        <app-button
                          slot="actions"
                          size="sm"
                          variant="secondary"
                          @click="${() => this.openCreateContractModal(cp)}"
                        >
                          <span slot="icon-start">${iconPlus(14)}</span>
                          <span>${t.counterpartyDetail.createContract}</span>
                        </app-button>
                      `
                    : ''}

                  ${cpContracts.length === 0
                    ? html`<app-empty-state compact caption="${t.counterpartyDetail.noContracts}"></app-empty-state>`
                    : html`
                        <div class="rows-list">
                          ${cpContracts.map((ctr) => {
                            const company = store.companies.find((c) => c.id === ctr.companyId);
                            const proj = ctr.projectId
                              ? store.projects.find((p) => p.id === ctr.projectId)
                              : undefined;
                            return html`
                              <div
                                class="list-row clickable"
                                @click="${() => store.openContractDetail(ctr.id)}"
                              >
                                <div class="row-main">
                                  <div class="row-title">
                                    <span class="row-key">${ctr.number}</span>
                                    <span>${ctr.title}</span>
                                  </div>
                                  <div class="row-sub">
                                    <span>${company?.name || '—'}</span>
                                    ${proj ? html`<span>· [${proj.key}] ${proj.name}</span>` : ''}
                                    <span class="mono">· ${ctr.startDate} → ${ctr.endDate}</span>
                                  </div>
                                </div>
                                <div class="row-right">
                                  <span class="mono" style="font-weight: 700;">
                                    ${formatMoney(ctr.amount, ctr.currency)}
                                  </span>
                                  <app-badge
                                    variant="${ctr.status === 'active'
                                      ? 'success'
                                      : ctr.status === 'on_approval'
                                      ? 'warning'
                                      : ctr.status === 'terminated'
                                      ? 'danger'
                                      : 'default'}"
                                    appearance="soft"
                                    size="sm"
                                  >
                                    ${ctr.status}
                                  </app-badge>
                                  ${iconChevronRight(15)}
                                </div>
                              </div>
                            `;
                          })}
                        </div>
                      `}
                </app-section-card>

                <app-entity-reminders entity-type="counterparty" .entityId="${cp.id}"></app-entity-reminders>
              </div>
            `
          : ''}

        ${effectiveTab === 'projects' && canViewProjects
          ? html`
              <div class="tab-panel">
                     <app-section-card caption="${t.counterpartyDetail.projectsTitle}" subtitle="(${cpProjects.length})">
                       <span slot="icon">${iconFolder(18)}</span>

                       ${cpProjects.length === 0
                         ? html`<app-empty-state compact caption="${t.counterpartyDetail.noProjects}"></app-empty-state>`
                         : html`
                             <div class="rows-list">
                               ${cpProjects.map((proj) => {
                                 const statusKey = proj.status || 'active';
                                 const canSeeBudget =
                                   store.canInProject('finance:contract:view', proj.id) ||
                                   store.canInProject('finance:invoice:view', proj.id);
                                 const canChat = store.canInProject('knowledge:chat:view', proj.id);
                                 return html`
                                   <div class="list-row clickable" @click="${() => store.openProjectDetail(proj.id)}">
                                     <div class="row-main">
                                       <div class="row-title">
                                         <span class="color-dot" style="background: ${proj.color};"></span>
                                         <span class="row-key">${proj.key}</span>
                                         <span>${proj.name}</span>
                                       </div>
                                       <div class="row-sub">
                                         <span>${t.projectStatuses[statusKey]}</span>
                                         <span>· ${(proj.members || []).length} ${t.viewTexts.counterpartyDetail.membersSuffix}</span>
                                         ${canSeeBudget && proj.budget
                                           ? html`<span class="mono">· ${proj.budget.toLocaleString(t.common.locale)} ₽</span>`
                                           : ''}
                                       </div>
                                     </div>
                                     <div class="row-right" @click="${(e: Event) => e.stopPropagation()}">
                                       <div class="mini-progress" title="${proj.progress}%">
                                         <div
                                           class="mini-progress-fill"
                                           style="width: ${proj.progress}%; background: ${proj.color};"
                                         ></div>
                                       </div>
                                       <span class="mono" style="font-size: 0.78rem; width: 34px; text-align: right;">
                                         ${proj.progress}%
                                       </span>
                                       ${canChat
                                         ? html`
                                             <app-button
                                               size="xs"
                                               variant="icon"
                                               title="${t.projectChat.title}"
                                               @click="${() => store.openProjectChat(proj.id)}"
                                             >
                                               <span slot="start">${iconMessageSquare(14)}</span>
                                             </app-button>
                                           `
                                         : ''}
                                     </div>
                                   </div>
                                 `;
                               })}
                             </div>
                           `}
                     </app-section-card>
              </div>
            `
          : ''}

        ${effectiveTab === 'contacts'
          ? html`
              <div class="tab-panel">
        <!-- Contact Persons -->
        <app-section-card caption="${t.contactPersons.title}" subtitle="(${cpContacts.length})">
          <span slot="icon">${iconUsers(18)}</span>
          ${canEdit
            ? html`
                <app-button
                  slot="actions"
                  size="sm"
                  variant="secondary"
                  @click="${() => this.openAddContactPerson()}"
                >
                  <span slot="icon-start">${iconPlus(14)}</span>
                  <span>${t.contactPersons.addButton}</span>
                </app-button>
              `
            : ''}

          <app-counterparty-contacts
            ?editable="${canEdit}"
            hide-header
            .contacts="${cpContacts}"
            @contacts-change="${(e: CustomEvent<{ contacts: CounterpartyContact[] }>) =>
              this.handleContactsChange(cp, e.detail.contacts)}"
          ></app-counterparty-contacts>
        </app-section-card>
              </div>
            `
          : ''}

        ${effectiveTab === 'banks'
          ? html`
              <div class="tab-panel">
        <!-- Bank Requisites -->
        <app-section-card caption="${t.bankAccounts.title}" subtitle="(${(cp.bankAccounts || []).length})">
          <span slot="icon">${iconLandmark(18)}</span>
          ${canEdit
            ? html`
                <app-button
                  slot="actions"
                  size="sm"
                  variant="secondary"
                  @click="${() => this.openAddBankAccount()}"
                >
                  <span slot="icon-start">${iconPlus(14)}</span>
                  <span>${t.bankAccounts.addButton}</span>
                </app-button>
              `
            : ''}

          <app-bank-requisites
            ?editable="${canEdit}"
            hide-header
            .accounts="${cp.bankAccounts || []}"
            @accounts-change="${(e: CustomEvent<{ accounts: BankRequisite[] }>) =>
              this.handleBankAccountsChange(cp, e.detail.accounts)}"
          ></app-bank-requisites>
        </app-section-card>
              </div>
            `
          : ''}

        ${effectiveTab === 'documents' && canViewDocs
          ? html`
              <div class="tab-panel">
                <app-section-card
                  caption="${t.viewTexts.counterpartyDetail.documentsSectionTitle}"
                  subtitle="(${cpDocs.length})"
                >
                  <span slot="icon">${iconFolderOpen(18)}</span>
                  <div slot="actions" style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                    ${canCreateDoc
                      ? html`
                          <app-button
                            size="sm"
                            variant="primary"
                            @click="${() => this.openLibraryUpload()}"
                          >
                            <span slot="icon-start">${iconUpload(14)}</span>
                            <span>${t.viewTexts.counterpartyDetail.uploadDocumentButton}</span>
                          </app-button>
                        `
                      : ''}
                    <app-button
                      size="sm"
                      variant="outline"
                      @click="${() => store.openDocuments({ scope: 'all' })}"
                    >
                      <span>${t.viewTexts.counterpartyDetail.openDocsLibraryButton}</span>
                    </app-button>
                  </div>

                  <app-doc-library
                    scope="counterparty"
                    entity-id="${cp.id}"
                    upload-label="${t.viewTexts.counterpartyDetail.uploadDocumentButton}"
                    empty-label="${t.viewTexts.counterpartyDetail.emptyNoCounterpartyDocs}"
                  ></app-doc-library>
                </app-section-card>
              </div>
            `
          : ''}
      </div>

      ${this.renderEditModal(t)}
      ${this.renderDeleteModal(cp, t)}
      ${this.renderQuickContractModal(cp, t)}
    `;
  }

  private renderEditModal(_t: ReturnType<typeof getTranslation>) {
    const cp = store.counterparties.find((c) => c.id === this.detailCounterpartyId) || null;

    return html`
      <app-counterparty-form
        .open="${this.editModalOpen}"
        .counterparty="${cp}"
        @close="${() => (this.editModalOpen = false)}"
        @saved="${() => (this.editModalOpen = false)}"
      ></app-counterparty-form>
    `;
  }

  private renderDeleteModal(cp: Counterparty, t: ReturnType<typeof getTranslation>) {
    return html`
      <app-confirm-dialog
        .open="${this.confirmDeleteOpen}"
        size="sm"
        caption="${t.viewTexts.confirmDialogs.counterpartyDelete.title}"
        action="${t.viewTexts.confirmDialogs.counterpartyDelete.action(cp.name)}"
        result="${t.viewTexts.confirmDialogs.counterpartyDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.confirmDeleteOpen = false)}"
        @confirm="${() => {
          this.confirmDeleteOpen = false;
          store.deleteCounterparty(cp.id);
        }}"
      ></app-confirm-dialog>
    `;
  }

  private renderQuickContractModal(
    cp: Counterparty,
    t: ReturnType<typeof getTranslation>
  ) {
    return html`
      <app-contract-form
        .open="${this.contractModalOpen}"
        .presetCounterpartyId="${cp.id}"
        .presetStatus="${'active'}"
        .contextTitle="${t.viewTexts.counterpartyDetail.quickContractTitle(cp.name)}"
        @close="${() => (this.contractModalOpen = false)}"
        @saved="${(e: CustomEvent<{ contract: Contract }>) => {
          this.contractModalOpen = false;
          store.openContractDetail(e.detail.contract.id);
        }}"
      ></app-contract-form>
    `;
  }

  private openEditModal(_cp: Counterparty) {
    this.editModalOpen = true;
  }

  private openCreateContractModal(_cp: Counterparty) {
    this.contractModalOpen = true;
  }
}