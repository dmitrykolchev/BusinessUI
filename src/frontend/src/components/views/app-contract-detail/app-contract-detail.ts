import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { formatMoney } from '../../common/app-money/app-money';
import { getTranslation } from '../../../i18n';
import { Contract, ContractType } from '../../../types';
import {
  iconChevronLeft,
  iconEdit,
  iconFileText,
  iconFolder,
  iconTrash,
} from '../../common/icons';
import '../../common/app-status-chip/app-status-chip';
import '../../common/app-button/app-button';
import '../../common/app-link/app-link';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-select/app-select';
import '../../common/app-contract-form/app-contract-form';
import '../../common/app-empty-state/app-empty-state';
import '../../common/app-section-card/app-section-card';
import '../../common/app-entity-emblem/app-entity-emblem';
import '../../common/app-entity-reminders/app-entity-reminders';
import styles from './app-contract-detail.css';
import { eventValue } from '../../common/event-value';

@customElement('app-contract-detail')
export class AppContractDetail extends LitElement {
  @state() private contracts: Contract[] = store.contracts;
  @state() private detailContractId: string = store.detailContractId || store.contracts[0]?.id || '';
  @state() private currentLang = store.customization.language;

  // Edit Contract modal
  @state() private contractModalOpen = false;
  @state() private editingContract: Contract | null = null;
  @state() private confirmDeleteContractOpen = false;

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
    this.contracts = store.contracts.filter((c) =>
      store.canInProject('finance:contract:view', c.projectId, { ownerId: c.ownerId })
    );
    this.currentLang = store.customization.language;

    const candidateId = store.detailContractId || this.detailContractId;
    if (candidateId && this.contracts.some((c) => c.id === candidateId)) {
      this.detailContractId = candidateId;
    } else {
      this.detailContractId = this.contracts[0]?.id || '';
    }
  }


  private getTypeLabel(type: ContractType, t: ReturnType<typeof getTranslation>): string {
    switch (type) {
      case 'service':
        return t.viewTexts.counterpartyDetail.typeService;
      case 'supply':
        return t.viewTexts.counterpartyDetail.typeSupply;
      case 'license':
        return t.viewTexts.counterpartyDetail.typeLicense;
      case 'nda':
        return 'NDA';
      case 'sla':
        return 'SLA';
    }
  }

  render() {
    const t = getTranslation(this.currentLang);
    const ctr = this.contracts.find((c) => c.id === this.detailContractId) || null;

    if (!ctr) {
      return html`
        <div class="page-shell">
          <app-empty-state caption="${t.viewTexts.contractDetail.emptyNotFound}">
            <app-button slot="action" variant="primary" @click="${() => store.setActiveView('contracts')}">
              <span slot="icon-start">${iconChevronLeft(16)}</span>
              <span>${t.contractDetail.backToContracts}</span>
            </app-button>
          </app-empty-state>
        </div>
      `;
    }

    const company = store.companies.find((c) => c.id === ctr.companyId);
    const counterparty = store.counterparties.find((c) => c.id === ctr.counterpartyId);
    const project = ctr.projectId ? store.projects.find((p) => p.id === ctr.projectId) : undefined;
    const owner = ctr.ownerId ? store.users.find((u) => u.id === ctr.ownerId) : undefined;

    const canEditCtr = store.canInProject('finance:contract:edit', ctr.projectId, { ownerId: ctr.ownerId });
    const canDeleteCtr = store.canInProject('finance:contract:delete', ctr.projectId, { ownerId: ctr.ownerId });
    const canViewCompany = store.can('crm:company:view');
    const canViewCp = store.can('crm:counterparty:view');
    const canViewProj = project ? store.canAccessProject(project.id) : false;

    const contractSwitchOptions = this.contracts.map((c) => ({
      value: c.id,
      label: `${c.number} · ${c.title}`,
    }));

    return html`
      <div class="page-shell">
        <!-- Top Navigation -->
        <div class="top-nav-bar">
          <div class="nav-left">
            <app-button
              variant="outline"
              size="sm"
              @click="${() => store.setActiveView('contracts')}"
            >
              <span slot="icon-start">${iconChevronLeft(15)}</span>
              <span>${t.contractDetail.backToContracts}</span>
            </app-button>

            <div class="contract-switcher">
              <app-select
                size="sm"
                .value="${ctr.id}"
                .options="${contractSwitchOptions}"
                @change="${(e: CustomEvent<{ value: string }>) =>
                  store.openContractDetail(eventValue(e))}"
              ></app-select>
            </div>
          </div>

          <div class="nav-actions">
            ${canEditCtr
              ? html`
                  <app-button
                    size="sm"
                    variant="outline"
                    @click="${() => this.openEditContractModal(ctr)}"
                  >
                    <span slot="icon-start">${iconEdit(14)}</span>
                    <span>${t.common.edit}</span>
                  </app-button>
                `
              : ''}

            ${canDeleteCtr
              ? html`
                  <app-button
                    action="delete"
                    size="sm"
                    variant="icon"
                    title="${t.common.delete}"
                    @click="${() => (this.confirmDeleteContractOpen = true)}"
                  >
                    <span slot="start">${iconTrash(15)}</span>
                  </app-button>
                `
              : ''}
          </div>
        </div>

        <!-- Contract Overview -->
        <section class="overview-card">
          <div class="hero-identity">
            <app-entity-emblem entity="contract" size="lg"></app-entity-emblem>
            <div class="title-block">
              <div class="title-row">
                <app-entity-emblem entity="contract" variant="pill" size="sm"></app-entity-emblem>
                <span class="contract-key">${ctr.number}</span>
                <h1 class="contract-title">${ctr.title}</h1>
                <app-status-chip domain="contract" status="${ctr.status}"></app-status-chip>
              </div>
              <div class="contract-meta-inline">
                <span>${this.getTypeLabel(ctr.type, t)}</span>
                <span aria-hidden="true">·</span>
                <span class="mono">${ctr.startDate} → ${ctr.endDate}</span>
                ${owner ? html`<span aria-hidden="true">·</span><span>${owner.name}</span>` : ''}
              </div>
              <p class="contract-desc">${ctr.description || '—'}</p>
            </div>
          </div>

          <div class="meta-strip">
            <div class="meta-box">
              <span class="meta-label">${t.viewTexts.contractDetail.metaSupplier}</span>
              ${company && canViewCompany
                ? html`
                    <app-link
                      class="link-btn"
                      size="md"
                      variant="primary"
                      @click="${() => store.openCompanyDetail(company.id)}"
                    >
                      ${company.name}
                    </app-link>
                  `
                : html`<span class="meta-val">${company?.name || '—'}</span>`}
            </div>
            <div class="meta-box">
              <span class="meta-label">${t.viewTexts.contractDetail.metaClient}</span>
              ${counterparty && canViewCp
                ? html`
                    <app-link
                      class="link-btn"
                      size="md"
                      variant="primary"
                      @click="${() => store.openCounterpartyDetail(counterparty.id)}"
                    >
                      ${counterparty.name}
                    </app-link>
                  `
                : html`<span class="meta-val">${counterparty?.name || '—'}</span>`}
            </div>
            <div class="meta-box">
              <span class="meta-label">${t.viewTexts.contractDetail.metaLinkedProject}</span>
              ${project && canViewProj
                ? html`
                    <app-link
                      class="link-btn"
                      size="md"
                      variant="primary"
                      @click="${() => store.openProjectDetail(project.id)}"
                    >
                      [${project.key}] ${project.name}
                    </app-link>
                  `
                : html`<span class="meta-val">${project ? `[${project.key}] ${project.name}` : '—'}</span>`}
            </div>
            <div class="meta-box">
              <span class="meta-label">${t.contractDetail.contractAmount}</span>
              <span class="meta-val mono">${formatMoney(ctr.amount, ctr.currency)}</span>
            </div>
          </div>
        </section>

        <!-- Secondary Context: Legal Parties & Linked Project Billing -->
        <div class="secondary-grid">
          <app-section-card caption="${t.contractDetail.partiesTitle}">
            <span slot="icon">${iconFileText(18)}</span>

            <div class="party-list">
              <div class="party-block">
                <span class="party-role">${t.viewTexts.contractDetail.partySupplierContract}</span>
                ${company && canViewCompany
                  ? html`
                      <app-link
                        class="link-btn"
                        size="md"
                        variant="primary"
                        @click="${() => store.openCompanyDetail(company.id)}"
                      >
                        ${company.legalName || company.name}
                      </app-link>
                    `
                  : html`<span class="party-name">${company?.legalName || company?.name || '—'}</span>`}
                <span class="party-sub mono">
                  ${t.viewTexts.companyDetail.taxIdLabel}: ${company?.inn || '—'}
                  ${company?.kpp ? ` · ${t.viewTexts.counterparties.labelKpp}: ${company.kpp}` : ''}
                </span>
                <span class="party-sub">${company?.city || ''} · ${company?.email || ''}</span>
              </div>

              <div class="party-block">
                <span class="party-role">${t.viewTexts.contractDetail.partyClientPayer}</span>
                ${counterparty && canViewCp
                  ? html`
                      <app-link
                        class="link-btn"
                        size="md"
                        variant="primary"
                        @click="${() => store.openCounterpartyDetail(counterparty.id)}"
                      >
                        ${counterparty.legalName || counterparty.name}
                      </app-link>
                    `
                  : html`<span class="party-name">${counterparty?.legalName || counterparty?.name || '—'}</span>`}
                <span class="party-sub mono">
                  ${t.viewTexts.companyDetail.taxIdLabel}: ${counterparty?.inn || '—'}
                  ${counterparty?.kpp ? ` · ${t.viewTexts.counterparties.labelKpp}: ${counterparty.kpp}` : ''}
                </span>
                <span class="party-sub">
                  ${counterparty?.contactPerson || ''} · ${counterparty?.email || ''}
                </span>
              </div>
            </div>
          </app-section-card>

          <app-section-card caption="${t.contractDetail.projectLinkTitle}">
            <span slot="icon">${iconFolder(18)}</span>
            ${project && canViewProj
              ? html`
                  <div slot="actions">
                    <app-button
                      size="sm"
                      variant="ghost"
                      @click="${() => store.openProjectDetail(project.id)}"
                    >
                      ${t.viewTexts.contractDetail.openProjectButton}
                    </app-button>
                  </div>
                `
              : ''}

            ${!project
              ? html`
                  <app-empty-state compact caption="${t.viewTexts.contractDetail.emptyNoLinkedProject}"></app-empty-state>
                `
              : html`
                  <div class="party-list">
                    <div class="party-block">
                      <span class="party-role">${t.entityTypes.project}</span>
                      <span class="party-name">[${project.key}] ${project.name}</span>
                      <span class="party-sub">
                        ${t.viewTexts.projects.thProgress}: <span class="mono">${project.progress}%</span>
                        · ${t.viewTexts.contractDetail.deadlineWord}: <span class="mono">${project.dueDate}</span>
                      </span>
                    </div>

                  </div>
                `}
          </app-section-card>
        </div>

        <app-entity-reminders entity-type="contract" .entityId="${ctr.id}"></app-entity-reminders>
      </div>

      ${this.renderEditContractModal()}
      ${this.renderDeleteContractModal(ctr, t)}
    `;
  }

  private renderEditContractModal() {
    return html`
      <app-contract-form
        .open="${this.contractModalOpen}"
        .contract="${this.editingContract}"
        @close="${() => (this.contractModalOpen = false)}"
        @saved="${() => (this.contractModalOpen = false)}"
      ></app-contract-form>
    `;
  }

  private renderDeleteContractModal(ctr: Contract, t: ReturnType<typeof getTranslation>) {
    return html`
      <app-confirm-dialog
        .open="${this.confirmDeleteContractOpen}"
        size="sm"
        caption="${t.viewTexts.confirmDialogs.contractDelete.title}"
        action="${t.viewTexts.confirmDialogs.contractDelete.action(ctr.number)}"
        result="${t.viewTexts.confirmDialogs.contractDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.confirmDeleteContractOpen = false)}"
        @confirm="${() => {
          this.confirmDeleteContractOpen = false;
          store.deleteContract(ctr.id);
        }}"
      ></app-confirm-dialog>
    `;
  }

  private openEditContractModal(ctr: Contract) {
    this.editingContract = ctr;
    this.contractModalOpen = true;
  }
}