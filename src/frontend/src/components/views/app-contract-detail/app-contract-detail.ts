import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { formatMoney } from '../../common/app-money/app-money';
import { getTranslation } from '../../../i18n';
import {
  Calculation,
  CalculationStatus,
  Contract,
  ContractType,
  Invoice,
  InvoiceLineItem,
  InvoicePayment,
  InvoiceStatus,
} from '../../../types';
import {
  describeContractSchedule,
  getDueContractOccurrences,
  getUpcomingContractOccurrences,
} from '../../../domain/contract-billing';
import {
  iconAlertTriangle,
  iconArrowDownLeft,
  iconArrowUpRight,
  iconCalculator,
  iconCheck,
  iconChevronLeft,
  iconClock,
  iconCreditCard,
  iconEdit,
  iconEye,
  iconFileText,
  iconFolder,
  iconLandmark,
  iconLock,
  iconPlus,
  iconReceipt,
  iconRepeat,
  iconSend,
  iconTable,
  iconTrash,
  iconWallet,
  iconX,
} from '../../common/icons';
import '../../common/app-badge/app-badge';
import '../../common/app-status-chip/app-status-chip';
import '../../common/app-button/app-button';
import '../../common/app-action-row/app-action-row';
import '../../common/app-link/app-link';
import '../../common/app-form-grid/app-form-grid';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-input/app-input';
import '../../common/app-number-input/app-number-input';
import '../../common/app-date-input/app-date-input';
import '../../common/app-select/app-select';
import '../../common/app-textarea/app-textarea';
import '../../common/app-segmented-switch/app-segmented-switch';
import '../../common/app-modal/app-modal';
import '../../common/app-contract-form/app-contract-form';
import '../../common/app-empty-state/app-empty-state';
import '../../common/app-progress-bar/app-progress-bar';
import '../../common/app-section-card/app-section-card';
import '../../common/app-entity-emblem/app-entity-emblem';
import '../../common/app-entity-reminders/app-entity-reminders';
import styles from './app-contract-detail.css';
import { eventValue } from '../../common/event-value';

@customElement('app-contract-detail')
export class AppContractDetail extends LitElement {
  @state() private contracts: Contract[] = store.contracts;
  @state() private calculations: Calculation[] = store.calculations;
  @state() private invoices: Invoice[] = store.invoices;
  @state() private payments: InvoicePayment[] = store.payments;
  @state() private detailContractId: string = store.detailContractId || store.contracts[0]?.id || '';
  @state() private currentLang = store.customization.language;
  @state() private calcFilter: 'all' | 'pending' | 'approved' | 'invoiced' = 'all';
  @state() private invoiceFilter: 'all' | 'unpaid' | 'partial' | 'overdue' | 'paid' | 'draft' = 'all';

  // Edit Contract modal
  @state() private contractModalOpen = false;
  @state() private editingContract: Contract | null = null;
  @state() private confirmDeleteContractOpen = false;

  // Calculation Create / Edit modal
  @state() private calcModalOpen = false;
  @state() private editingCalculation: Calculation | null = null;
  @state() private presetCalcContractId: string | null = null;

  // Preview & Delete Calculation modals
  @state() private previewCalculation: Calculation | null = null;
  @state() private deletingCalculation: Calculation | null = null;

  // Invoice Create / Edit modal
  @state() private invoiceModalOpen = false;
  @state() private editingInvoiceId: string | null = null;
  @state() private invNumber = '';
  @state() private invCalculationId = '';
  @state() private invIssueDate = '';
  @state() private invDueDate = '';
  @state() private invStatus: InvoiceStatus = 'issued';
  @state() private invVatRate: 0 | 10 | 20 = 20;
  @state() private invItems: InvoiceLineItem[] = [];
  @state() private invNotes = '';
  @state() private invError = '';

  // Preview & Delete Invoice modals
  @state() private previewInvoice: Invoice | null = null;
  @state() private deletingInvoice: Invoice | null = null;

  // Record / Delete Payment modals
  @state() private paymentModalOpen = false;
  @state() private paymentInvoiceId = '';
  @state() private deletingPayment: InvoicePayment | null = null;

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

  private getPaymentProjectId(pay: InvoicePayment): string | undefined {
    const inv = pay.invoiceId ? store.invoices.find((i) => i.id === pay.invoiceId) : undefined;
    if (inv?.projectId) return inv.projectId;
    const ctr = pay.contractId ? store.contracts.find((c) => c.id === pay.contractId) : undefined;
    return ctr?.projectId;
  }

  private syncState() {
    this.contracts = store.contracts.filter((c) =>
      store.canInProject('finance:contract:view', c.projectId, { ownerId: c.ownerId })
    );
    this.calculations = store.calculations.filter((c) =>
      store.canInProject('finance:calculation:view', c.projectId)
    );
    this.invoices = store.invoices.filter((i) =>
      store.canInProject('finance:invoice:view', i.projectId)
    );
    this.payments = store.payments.filter((p) =>
      store.canInProject('finance:payment:view', this.getPaymentProjectId(p))
    );
    this.currentLang = store.customization.language;

    const candidateId = store.detailContractId || this.detailContractId;
    if (candidateId && this.contracts.some((c) => c.id === candidateId)) {
      this.detailContractId = candidateId;
    } else {
      this.detailContractId = this.contracts[0]?.id || '';
    }

    if (this.previewCalculation) {
      this.previewCalculation =
        this.calculations.find((c) => c.id === this.previewCalculation!.id) || null;
    }
    if (this.previewInvoice) {
      this.previewInvoice = this.invoices.find((i) => i.id === this.previewInvoice!.id) || null;
    }

    const activeCtr = this.contracts.find((c) => c.id === this.detailContractId);
    if (activeCtr) {
      if (store.consumePendingCalculationModal(activeCtr.id)) {
        if (store.canInProject('finance:calculation:create', activeCtr.projectId)) {
          this.openCreateCalculationModal(activeCtr);
        }
      } else if (store.consumePendingInvoiceModal(activeCtr.id)) {
        if (store.canInProject('finance:invoice:create', activeCtr.projectId)) {
          this.openCreateInvoiceModal(activeCtr);
        }
      }
    }
  }


  private convertAmountToCurrency(
    amount: number,
    fromCurrency: string,
    toCurrency: string,
    asOfDate?: string
  ): number {
    return store.convertCurrency(amount, fromCurrency, toCurrency, true, asOfDate);
  }

  private renderDueControlTag(
    inv: Invoice,
    t: ReturnType<typeof getTranslation>
  ) {
    const ctrl = store.getInvoiceDueControl(inv);
    if (ctrl.state === 'draft' || ctrl.state === 'cancelled') return '';
    if (ctrl.state === 'paid') {
      if (ctrl.daysDelta < 0) {
        return html`
          <span class="due-tag due-soon">
            ${iconClock(11)}
            <span>${t.payments.paidLate.replace('{n}', String(Math.abs(ctrl.daysDelta)))}</span>
          </span>
        `;
      }
      return html`
        <span class="due-tag paid-ok">
          ${iconCheck(11)}
          <span>${t.payments.paidOnTime}</span>
        </span>
      `;
    }
    if (ctrl.state === 'overdue') {
      return html`
        <span class="due-tag overdue">
          ${iconAlertTriangle(11)}
          <span>${t.payments.overdueBy.replace('{n}', String(ctrl.daysDelta))}</span>
        </span>
      `;
    }
    if (ctrl.state === 'due_soon') {
      return html`
        <span class="due-tag due-soon">
          ${iconClock(11)}
          <span>
            ${ctrl.daysDelta === 0
              ? t.payments.dueToday
              : t.payments.daysLeft.replace('{n}', String(ctrl.daysDelta))}
          </span>
        </span>
      `;
    }
    return html`
      <span class="due-tag on-track">
        ${iconClock(11)}
        <span>${t.payments.daysLeft.replace('{n}', String(ctrl.daysDelta))}</span>
      </span>
    `;
  }

  private unitLabel(unit: string, t: ReturnType<typeof getTranslation>): string {
    if (unit === 'ч') return t.viewTexts.calculations.hoursUnitShort;
    if (unit === 'усл.') return t.viewTexts.contractDetail.unitConditional;
    if (unit === 'этап') return t.viewTexts.contractDetail.unitStage;
    return unit;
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

  private getAccountedSourceIds(contract: Contract, excludeCalcId?: string | null): Set<string> {
    const used = new Set<string>();
    for (const calc of this.calculations) {
      if (calc.contractId !== contract.id) continue;
      if (calc.status === 'rejected') continue;
      if (excludeCalcId && calc.id === excludeCalcId) continue;
      for (const item of calc.items) {
        if (item.sourceId) used.add(item.sourceId);
      }
    }
    for (const inv of this.invoices) {
      if (inv.contractId !== contract.id || inv.status === 'cancelled') continue;
      if (this.editingInvoiceId && inv.id === this.editingInvoiceId) continue;
      for (const item of inv.items) {
        if (item.sourceId) used.add(item.sourceId);
      }
    }
    return used;
  }

  private getUnaccountedProjectSources(contract: Contract, excludeCalcId?: string | null) {
    if (!contract.projectId) {
      return {
        timeEntries: [] as typeof store.timeEntries,
        expenses: [] as typeof store.expenses,
      };
    }
    const canViewTime = store.canInProject('time_expenses:time_entry:view', contract.projectId);
    const canViewExp = store.canInProject('time_expenses:expense:view', contract.projectId);
    const accounted = this.getAccountedSourceIds(contract, excludeCalcId);
    const timeEntries = canViewTime
      ? store.timeEntries
          .filter(
            (te) =>
              te.projectId === contract.projectId &&
              te.status !== 'locked' &&
              !accounted.has(te.id) &&
              store.canInProject('time_expenses:time_entry:view', te.projectId, { ownerId: te.userId })
          )
          .sort((a, b) => a.date.localeCompare(b.date))
      : [];
    const expenses = canViewExp
      ? store.expenses
          .filter(
            (ex) =>
              ex.projectId === contract.projectId &&
              ex.status !== 'rejected' &&
              ex.status !== 'locked' &&
              !accounted.has(ex.id) &&
              store.canInProject('time_expenses:expense:view', ex.projectId, { ownerId: ex.userId })
          )
          .sort((a, b) => a.date.localeCompare(b.date))
      : [];

    return { timeEntries, expenses };
  }

  private getUnbilledProjectSources(contract: Contract) {
    if (!contract.projectId) {
      return { timeEntries: [] as typeof store.timeEntries, expenses: [] as typeof store.expenses };
    }
    const canViewTime = store.canInProject('time_expenses:time_entry:view', contract.projectId);
    const canViewExp = store.canInProject('time_expenses:expense:view', contract.projectId);
    const billedSourceIds = new Set<string>();
    for (const inv of this.invoices) {
      if (inv.status === 'cancelled') continue;
      if (this.editingInvoiceId && inv.id === this.editingInvoiceId) continue;
      for (const item of inv.items) {
        if (item.sourceId) billedSourceIds.add(item.sourceId);
      }
    }
    for (const item of this.invItems) {
      if (item.sourceId) billedSourceIds.add(item.sourceId);
    }

    const timeEntries = canViewTime
      ? store.timeEntries.filter(
          (te) =>
            te.projectId === contract.projectId &&
            te.billable &&
            te.status !== 'locked' &&
            !billedSourceIds.has(te.id) &&
            store.canInProject('time_expenses:time_entry:view', te.projectId, { ownerId: te.userId })
        )
      : [];
    const expenses = canViewExp
      ? store.expenses.filter(
          (ex) =>
            ex.projectId === contract.projectId &&
            ex.billable &&
            ex.status !== 'rejected' &&
            ex.status !== 'locked' &&
            !billedSourceIds.has(ex.id) &&
            store.canInProject('time_expenses:expense:view', ex.projectId, { ownerId: ex.userId })
        )
      : [];

    return { timeEntries, expenses };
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
    const freqLabel = t.calculations.frequencies[ctr.billingFrequency || 'monthly'];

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
                <span aria-hidden="true">·</span>
                <span>${t.viewTexts.contractDetail.billingCycleLabel}: <strong>${freqLabel}</strong></span>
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
                  ${t.viewTexts.calculations.innLabel}: ${company?.inn || '—'}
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
                  ${t.viewTexts.calculations.innLabel}: ${counterparty?.inn || '—'}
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
                      <span class="party-role">${t.viewTexts.timeTracking.labelProject}</span>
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

  private renderCalculationFormModal(ctr: Contract, t: ReturnType<typeof getTranslation>) {
    return '';
  }

  private renderCalculationPreviewModal(
    ctr: Contract,
    t: ReturnType<typeof getTranslation>
  ) {
    const calc = this.previewCalculation;
    if (!calc) return '';
    const company = store.companies.find((c) => c.id === calc.companyId);
    const cp = store.counterparties.find((c) => c.id === calc.counterpartyId);
    const linkedInv = calc.invoiceId ? this.invoices.find((i) => i.id === calc.invoiceId) : undefined;

    return html`
      <app-modal
        ?open="${Boolean(calc)}"
        size="lg"
        caption="${t.calculations.previewCalculation} · ${calc.number}"
        @close="${() => (this.previewCalculation = null)}"
      >
        <div class="invoice-sheet">
          <div class="sheet-top">
            <div style="display: flex; align-items: flex-start; gap: 0.75rem;">
              <app-entity-emblem entity="calculation" size="md"></app-entity-emblem>
              <div>
                <div style="font-size: 1.15rem; font-weight: 700;" class="mono">
                  ${t.viewTexts.calculations.previewTitle} № ${calc.number}
                </div>
                <div style="font-size: 0.8rem; color: var(--text-secondary); margin-top: 0.25rem;">
                  ${t.viewTexts.calculations.previewPeriod}: <span class="mono">${calc.periodStart} → ${calc.periodEnd}</span>
                  · ${t.calculations.frequencies[calc.frequency]}
                  · ${t.viewTexts.payments.thContract}: ${ctr.number}
                </div>
              </div>
            </div>
            <app-status-chip domain="calculation" status="${calc.status}" appearance="soft"></app-status-chip>
          </div>

          <div class="sheet-parties">
            <div class="party-block">
              <span class="party-role">${t.viewTexts.calculations.partySupplier}</span>
              <span class="party-name">${company?.legalName || company?.name || '—'}</span>
              <span class="party-sub mono">${t.viewTexts.calculations.innLabel}: ${company?.inn || '—'}</span>
            </div>
            <div class="party-block">
              <span class="party-role">${t.viewTexts.calculations.partyClientApproval}</span>
              <span class="party-name">${cp?.legalName || cp?.name || '—'}</span>
              <span class="party-sub mono">${t.viewTexts.calculations.innLabel}: ${cp?.inn || '—'}</span>
            </div>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>${t.viewTexts.expenses.thDate}</th>
                  <th>${t.viewTexts.calculations.thWorkExpense}</th>
                  <th>${t.viewTexts.calculations.labelQty}</th>
                  <th>${t.viewTexts.calculations.thBillingType}</th>
                  <th>${t.viewTexts.calculations.thPrice}</th>
                  <th>${t.viewTexts.expenses.thAmount}</th>
                </tr>
              </thead>
              <tbody>
                ${calc.items.map(
                  (item) => html`
                    <tr>
                      <td class="mono" style="white-space: nowrap; font-size: 0.76rem;">
                        <div>${item.date}</div>
                        ${item.isPriorPeriod
                          ? html`<span class="micro-tag prior">${t.calculations.priorBadge}</span>`
                          : ''}
                      </td>
                      <td>${item.title}</td>
                      <td class="mono" style="white-space: nowrap;">${item.quantity} ${this.unitLabel(item.unit, t)}</td>
                      <td>
                        <span class="micro-tag ${item.billable ? 'bill' : 'zero'}">
                          ${item.billable ? t.calculations.billableLabel : t.calculations.nonBillableZero}
                        </span>
                      </td>
                      <td class="mono" style="white-space: nowrap;">
                        ${formatMoney(item.billable ? item.unitPrice : 0, calc.currency)}
                      </td>
                      <td class="mono" style="font-weight: 700; white-space: nowrap;">
                        ${formatMoney(item.billable ? item.amount : 0, calc.currency)}
                      </td>
                    </tr>
                  `
                )}
              </tbody>
            </table>
          </div>

          <div class="totals-box">
            <div class="total-line">
              <span>${t.viewTexts.calculations.totalHoursLabel}:</span>
              <span class="mono">
                ${calc.totalHours.toFixed(1)}${t.viewTexts.calculations.hoursUnitShort} (${calc.billableHours.toFixed(1)}${t.viewTexts.calculations.hoursUnitShort} / ${calc.nonBillableHours.toFixed(1)}${t.viewTexts.calculations.hoursUnitShort})
              </span>
            </div>
            <div class="total-line grand">
              <span>${t.viewTexts.calculations.subtotalLabel}:</span>
              <span class="mono">${formatMoney(calc.billableAmount, calc.currency)}</span>
            </div>
          </div>

          ${calc.notes
            ? html`<div style="font-size: 0.82rem; color: var(--text-secondary);">${calc.notes}</div>`
            : ''}
        </div>

        <div slot="footer">
          ${store.canInProject('finance:calculation:edit', ctr.projectId) &&
          (calc.status === 'draft' || calc.status === 'rejected')
            ? html`
                <app-button
                  variant="secondary"
                  @click="${() => store.updateCalculationStatus(calc.id, 'sent')}"
                >
                  ${t.calculations.sendForApproval}
                </app-button>
              `
            : ''}
          ${store.canInProject('finance:calculation:approve', ctr.projectId) && calc.status === 'sent'
            ? html`
                <app-button
                  variant="ghost"
                  @click="${() => store.updateCalculationStatus(calc.id, 'rejected')}"
                >
                  ${t.calculations.rejectCalc}
                </app-button>
                <app-button
                  variant="primary"
                  @click="${() => store.updateCalculationStatus(calc.id, 'approved')}"
                >
                  ${t.calculations.approveCalc}
                </app-button>
              `
            : ''}
          ${store.canInProject('finance:invoice:create', ctr.projectId) && calc.status === 'approved'
            ? html`
                <app-button
                  variant="primary"
                  @click="${() => {
                    this.previewCalculation = null;
                    this.openInvoiceFromCalculation(ctr, calc);
                  }}"
                >
                  <span slot="icon-start">${iconReceipt(15)}</span>
                  <span>${t.calculations.createInvoiceFromCalc}</span>
                </app-button>
              `
            : ''}
          ${linkedInv
            ? html`
                <app-button
                  variant="secondary"
                  @click="${() => {
                    this.previewCalculation = null;
                    this.previewInvoice = linkedInv;
                  }}"
                >
                  ${linkedInv.number}
                </app-button>
              `
            : ''}
          <app-button variant="ghost" @click="${() => (this.previewCalculation = null)}">
            ${t.common.close}
          </app-button>
        </div>
      </app-modal>
    `;
  }

  private renderDeleteCalculationModal(t: ReturnType<typeof getTranslation>) {
    return html`
      <app-confirm-dialog
        .open="${Boolean(this.deletingCalculation)}"
        size="sm"
        caption="${t.viewTexts.confirmDialogs.calculationDelete.title}"
        action="${t.viewTexts.confirmDialogs.calculationDelete.action(this.deletingCalculation?.number || '')}"
        result="${t.viewTexts.confirmDialogs.calculationDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.deletingCalculation = null)}"
        @confirm="${() => {
          if (this.deletingCalculation) {
            store.deleteCalculation(this.deletingCalculation.id);
            this.deletingCalculation = null;
          }
        }}"
      ></app-confirm-dialog>
    `;
  }

  private renderInvoiceFormModal(
    ctr: Contract,
    t: ReturnType<typeof getTranslation>
  ) {
    const subtotal = this.invItems.reduce((s, item) => s + (Number(item.amount) || 0), 0);
    const vatAmount = Math.round((subtotal * this.invVatRate) / 100);
    const totalAmount = subtotal + vatAmount;

    const otherInvoiced = this.invoices
      .filter((i) => i.contractId === ctr.id && i.status !== 'cancelled' && i.id !== this.editingInvoiceId)
      .reduce((s, i) => s + i.totalAmount, 0);
    const remaining = Math.max(0, ctr.amount - otherInvoiced);
    const exceedsContract = ctr.amount > 0 && totalAmount > remaining;

    const unbilled = this.getUnbilledProjectSources(ctr);
    const unbilledHours = unbilled.timeEntries.reduce((s, e) => s + e.hours, 0);

    const vatOptions = [
      { value: '0', label: t.invoices.vatNone },
      { value: '10', label: t.invoices.vat10 },
      { value: '20', label: t.invoices.vat20 },
    ];

    const statusOptions: { value: InvoiceStatus; label: string }[] = [
      { value: 'draft', label: t.invoices.statuses.draft },
      { value: 'issued', label: t.invoices.statuses.issued },
      { value: 'sent', label: t.invoices.statuses.sent },
      { value: 'partially_paid', label: t.invoices.statuses.partially_paid },
      { value: 'paid', label: t.invoices.statuses.paid },
      { value: 'overdue', label: t.invoices.statuses.overdue },
      { value: 'cancelled', label: t.invoices.statuses.cancelled },
    ];

    const availableCalcs = this.calculations.filter(
      (c) =>
        c.contractId === ctr.id &&
        (c.status === 'approved' || c.status === 'sent' || c.id === this.invCalculationId)
    );
    const calcBasisOptions = [
      { value: '', label: t.viewTexts.contractDetail.optionNoCalc },
      ...availableCalcs.map((c) => ({
        value: c.id,
        label: `${c.number} (${c.periodStart} → ${c.periodEnd} · ${formatMoney(c.billableAmount, c.currency)})`,
      })),
    ];

    return html`
      <app-modal
        ?open="${this.invoiceModalOpen}"
        size="xl"
        caption="${this.editingInvoiceId ? t.invoices.editInvoice : `${t.invoices.newInvoice} · ${ctr.number}`}"
        @close="${() => (this.invoiceModalOpen = false)}"
      >
        <app-form-grid>
          <div>
            <app-input
              label="${t.viewTexts.contractDetail.labelInvoiceNumber}"
              .value="${this.invNumber}"
              required
              error="${this.invError}"
              @input="${(e: CustomEvent<{ value: string }>) => {
                this.invNumber = eventValue(e);
                this.invError = '';
              }}"
            ></app-input>
          </div>
          <div>
            <app-select
              label="${t.viewTexts.contractDetail.invoiceStatusLabel}"
              .value="${this.invStatus}"
              .options="${statusOptions}"
              @change="${(e: CustomEvent<{ value: string }>) =>
                (this.invStatus = eventValue(e) as InvoiceStatus)}"
            ></app-select>
          </div>
          <div class="col-span-2">
            <app-select
              label="${t.viewTexts.contractDetail.labelBasis}"
              .value="${this.invCalculationId}"
              .options="${calcBasisOptions}"
              @change="${(e: CustomEvent<{ value: string }>) => {
                this.invCalculationId = eventValue(e);
                const chosen = this.calculations.find((c) => c.id === eventValue(e));
                if (chosen) {
                  this.populateInvoiceLinesFromCalculation(ctr, chosen);
                }
              }}"
            ></app-select>
          </div>
          <div>
            <app-date-input
              label="${t.viewTexts.contractDetail.labelIssueDate}"
              .value="${this.invIssueDate}"
              @change="${(e: CustomEvent<{ value: string }>) => (this.invIssueDate = eventValue(e))}"
            ></app-date-input>
          </div>
          <div>
            <app-date-input
              label="${t.viewTexts.contractDetail.dueDateLabel}"
              .value="${this.invDueDate}"
              @change="${(e: CustomEvent<{ value: string }>) => (this.invDueDate = eventValue(e))}"
            ></app-date-input>
            <div class="quick-term-row" style="margin-top: 0.35rem;">
              ${[7, 14, 30].map(
                (days) => html`
                  <app-button
                    class="quick-term-btn"
                    size="sm"
                    variant="icon"
                    @click="${() => this.applyDueDateOffset(days)}"
                  >
                    <span>+${days} ${t.viewTexts.contractDetail.daysSuffix}</span>
                  </app-button>
                `
              )}
            </div>
          </div>
          <div class="col-span-2">
            <app-select
              label="${t.viewTexts.contractDetail.labelVatRate}"
              .value="${String(this.invVatRate)}"
              .options="${vatOptions}"
              @change="${(e: CustomEvent<{ value: string }>) =>
                (this.invVatRate = Number(eventValue(e)) as 0 | 10 | 20)}"
            ></app-select>
          </div>

          ${ctr.projectId && (unbilled.timeEntries.length > 0 || unbilled.expenses.length > 0)
            ? html`
                <div class="col-span-2 autofill-bar">
                  <span class="autofill-info">
                    ${t.viewTexts.contractDetail.availableUnbilled(
                      unbilledHours.toFixed(1),
                      unbilled.expenses.length
                    )}
                  </span>
                  <app-button
                    size="sm"
                    variant="secondary"
                    @click="${() => this.pullUnbilledFromProject(ctr)}"
                  >
                    <span slot="icon-start">${iconPlus(13)}</span>
                    <span>${t.invoices.pullProjectUnbilled}</span>
                  </app-button>
                </div>
              `
            : ''}

          <div class="col-span-2 items-editor">
            <div class="items-editor-head">
              <span style="font-size: 0.85rem; font-weight: 600; color: var(--text-secondary);">
                ${t.viewTexts.contractDetail.invLineItemsTitle} (${this.invItems.length})
              </span>
              <div style="display: flex; gap: 0.45rem; flex-wrap: wrap;">
                ${remaining > 0
                  ? html`
                      <app-button
                        size="sm"
                        variant="ghost"
                        @click="${() => this.addRemainingBalanceLine(ctr, remaining)}"
                      >
                        ${t.viewTexts.contractDetail.addRemaining(formatMoney(remaining, ctr.currency))}
                      </app-button>
                    `
                  : ''}
                <app-button size="sm" variant="secondary" @click="${() => this.addEmptyLineItem()}">
                  <span slot="icon-start">${iconPlus(13)}</span>
                  <span>${t.invoices.addItem}</span>
                </app-button>
              </div>
            </div>

            ${this.invItems.map(
              (item) => html`
                <div class="item-editor-row">
                  <div>
                    <app-input
                      size="sm"
                      label="${t.viewTexts.contractDetail.labelInvItemName}"
                      .value="${item.title}"
                      @input="${(e: CustomEvent<{ value: string }>) =>
                        this.updateLineItem(item.id, { title: eventValue(e) })}"
                    ></app-input>
                  </div>
                  <div>
                    <app-number-input
                      size="sm"
                      label="${t.viewTexts.calculations.labelQty}"
                      .value="${item.quantity}"
                      min="0.25"
                      max="10000"
                      step="0.5"
                      @change="${(e: CustomEvent<{ value: number }>) =>
                        this.updateLineItem(item.id, { quantity: eventValue(e) })}"
                    ></app-number-input>
                  </div>
                  <div>
                    <app-input
                      size="sm"
                      label="${t.viewTexts.calculations.labelUnit}"
                      .value="${item.unit}"
                      @input="${(e: CustomEvent<{ value: string }>) =>
                        this.updateLineItem(item.id, { unit: eventValue(e) })}"
                    ></app-input>
                  </div>
                  <div>
                    <app-number-input
                      size="sm"
                      label="${t.viewTexts.contractDetail.labelUnitPrice}"
                      .value="${item.unitPrice}"
                      min="0"
                      max="100000000"
                      step="1000"
                      @change="${(e: CustomEvent<{ value: number }>) =>
                        this.updateLineItem(item.id, { unitPrice: eventValue(e) })}"
                    ></app-number-input>
                  </div>
                  <div class="item-amount-preview">${formatMoney(item.amount, ctr.currency)}</div>
                  <button
                    type="button"
                    class="icon-btn danger"
                    ?disabled="${this.invItems.length <= 1}"
                    title="${t.common.delete}"
                    @click="${() => this.removeLineItem(item.id)}"
                  >
                    ${iconTrash(13)}
                  </button>
                </div>
              `
            )}
          </div>

          <div class="col-span-2 totals-box">
            <div class="total-line">
              <span>${t.viewTexts.contractDetail.subtotalInvLabel}:</span>
              <span class="mono">${formatMoney(subtotal, ctr.currency)}</span>
            </div>
            <div class="total-line">
              <span>${t.viewTexts.contractDetail.vatTemplate(this.invVatRate)}:</span>
              <span class="mono">${formatMoney(vatAmount, ctr.currency)}</span>
            </div>
            <div class="total-line grand">
              <span>${t.viewTexts.contractDetail.totalDueLabel}:</span>
              <span class="mono">${formatMoney(totalAmount, ctr.currency)}</span>
            </div>
          </div>

          ${exceedsContract
            ? html`
                <div class="col-span-2 warn-banner">
                  ${t.viewTexts.contractDetail.overBalanceWarn(formatMoney(remaining, ctr.currency))}
                </div>
              `
            : ''}

          <div class="col-span-2">
            <app-textarea
              label="${t.viewTexts.contractDetail.labelPayNotes}"
              .value="${this.invNotes}"
              rows="2"
              @input="${(e: CustomEvent<{ value: string }>) => (this.invNotes = eventValue(e))}"
            ></app-textarea>
          </div>
        </app-form-grid>

        <div slot="footer">
          <app-button variant="ghost" @click="${() => (this.invoiceModalOpen = false)}">
            ${t.common.cancel}
          </app-button>
          <app-button variant="primary" @click="${() => this.handleSaveInvoice(ctr)}">
            ${t.common.save}
          </app-button>
        </div>
      </app-modal>
    `;
  }

  private renderInvoicePreviewModal(
    ctr: Contract,
    t: ReturnType<typeof getTranslation>
  ) {
    const inv = this.previewInvoice;
    if (!inv) return '';
    const company = store.companies.find((c) => c.id === inv.companyId);
    const cp = store.counterparties.find((c) => c.id === inv.counterpartyId);
    const sourceCalc = inv.calculationId
      ? this.calculations.find((c) => c.id === inv.calculationId)
      : undefined;
    const invPayments = store.getInvoicePayments(inv.id);
    const invPaid = store.getInvoicePaidAmount(inv.id);
    const invRemaining = store.getInvoiceRemainingAmount(inv);
    const invPayPct =
      inv.totalAmount > 0 ? Math.min(100, Math.round((invPaid / inv.totalAmount) * 100)) : 0;
    const canPay = inv.status !== 'draft' && inv.status !== 'cancelled' && invRemaining > 0;

    return html`
      <app-modal
        ?open="${Boolean(inv)}"
        size="lg"
        caption="${t.invoices.previewInvoice} · ${inv.number}"
        @close="${() => (this.previewInvoice = null)}"
      >
        <div class="invoice-sheet">
          <div class="sheet-top">
            <div>
              <div style="font-size: 1.15rem; font-weight: 700;" class="mono">
                ${t.viewTexts.contracts.labelInvoice} № ${inv.number}
              </div>
              <div style="font-size: 0.8rem; color: var(--text-secondary); margin-top: 0.25rem; display: flex; gap: 0.45rem; flex-wrap: wrap; align-items: center;">
                <span>${t.viewTexts.contractDetail.datedWord} <span class="mono">${inv.issueDate}</span></span>
                <span>· ${t.viewTexts.contractDetail.payBeforeWord} <span class="mono">${inv.dueDate}</span></span>
                <span>· ${t.viewTexts.contractDetail.basisWord}: ${ctr.number}</span>
                ${sourceCalc ? html`<span>· <span class="mono">${sourceCalc.number}</span></span>` : ''}
                ${this.renderDueControlTag(inv, t)}
              </div>
            </div>
            <app-status-chip domain="invoice" status="${inv.status}" appearance="soft"></app-status-chip>
          </div>

          <div class="pay-summary-card">
            <div class="billing-stat">
              <span class="billing-stat-label">${t.viewTexts.contracts.payInvTotal}</span>
              <span class="billing-stat-val">${formatMoney(inv.totalAmount, inv.currency)}</span>
            </div>
            <div class="billing-stat">
              <span class="billing-stat-label">${t.payments.paidAmount} (${invPayPct}%)</span>
              <span class="billing-stat-val" style="color: #10b981;">
                ${formatMoney(invPaid, inv.currency)}
              </span>
            </div>
            <div class="billing-stat">
              <span class="billing-stat-label">${t.payments.remainingDue}</span>
              <span
                class="billing-stat-val"
                style="color: ${invRemaining > 0 ? '#f59e0b' : '#10b981'};"
              >
                ${formatMoney(invRemaining, inv.currency)}
              </span>
            </div>
          </div>

          <div class="sheet-parties">
            <div class="party-block">
              <span class="party-role">${t.viewTexts.contractDetail.partySupplierInv}</span>
              <span class="party-name">${company?.legalName || company?.name || '—'}</span>
              <span class="party-sub mono">
                ${t.viewTexts.calculations.innLabel}: ${company?.inn || '—'}${company?.kpp ? `${t.viewTexts.contractDetail.kppInlineTemplate(company.kpp)}` : ''}
              </span>
            </div>
            <div class="party-block">
              <span class="party-role">${t.viewTexts.contractDetail.partyBuyer}</span>
              <span class="party-name">${cp?.legalName || cp?.name || '—'}</span>
              <span class="party-sub mono">
                ${t.viewTexts.calculations.innLabel}: ${cp?.inn || '—'}${cp?.kpp ? `${t.viewTexts.contractDetail.kppInlineTemplate(cp.kpp)}` : ''}
              </span>
            </div>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>${t.viewTexts.contractDetail.thItemInv}</th>
                  <th>${t.viewTexts.calculations.labelQty}</th>
                  <th>${t.viewTexts.calculations.thPrice}</th>
                  <th>${t.viewTexts.expenses.thAmount}</th>
                </tr>
              </thead>
              <tbody>
                ${inv.items.map(
                  (item, idx) => html`
                    <tr>
                      <td class="mono">${idx + 1}</td>
                      <td>${item.title}</td>
                      <td class="mono">${item.quantity} ${this.unitLabel(item.unit, t)}</td>
                      <td class="mono">${formatMoney(item.unitPrice, inv.currency)}</td>
                      <td class="mono" style="font-weight: 700;">${formatMoney(item.amount, inv.currency)}</td>
                    </tr>
                  `
                )}
              </tbody>
            </table>
          </div>

          <div class="totals-box">
            <div class="total-line">
              <span>${t.viewTexts.contractDetail.subtotalNoVat}:</span>
              <span class="mono">${formatMoney(inv.subtotal, inv.currency)}</span>
            </div>
            <div class="total-line">
              <span>${t.viewTexts.contractDetail.vatTemplate(inv.vatRate)}:</span>
              <span class="mono">${formatMoney(inv.vatAmount, inv.currency)}</span>
            </div>
            <div class="total-line grand">
              <span>${t.viewTexts.contractDetail.totalDueLabel2}:</span>
              <span class="mono">${formatMoney(inv.totalAmount, inv.currency)}</span>
            </div>
          </div>

          ${store.canInProject('finance:payment:view', ctr.projectId)
            ? html`
          <div class="items-editor">
            <div class="payments-subhead">
              <span style="font-size: 0.88rem; font-weight: 700; color: var(--text-primary);">
                ${t.payments.historyTitle} (${invPayments.length})
              </span>
              ${canPay && store.canInProject('finance:payment:record_payment', ctr.projectId)
                ? html`
                    <app-button
                      size="sm"
                      variant="secondary"
                      @click="${() => this.openPaymentModal(inv)}"
                    >
                      <span slot="icon-start">${iconCreditCard(13)}</span>
                      <span>${t.payments.recordPayment}</span>
                    </app-button>
                  `
                : ''}
            </div>

            ${invPayments.length === 0
              ? html`<app-empty-state compact caption="${t.payments.noPayments}"></app-empty-state>`
              : html`
                  <div class="table-wrap">
                    <table class="data-table">
                      <thead>
                        <tr>
                          <th>${t.payments.paymentDate}</th>
                          <th>${t.viewTexts.payments.thDirection}</th>
                          <th>${t.payments.documentNumber}</th>
                          <th>${t.viewTexts.payments.thCompanyRequisites}</th>
                          <th>${t.payments.paymentMethod}</th>
                          <th>${t.payments.notes}</th>
                          <th>${t.viewTexts.expenses.thAmount}</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        ${invPayments.map((pay) => {
                          const compReq = store.getPaymentCompanyRequisitesLabel(pay);
                          const isOutgoing = pay.direction === 'outgoing';
                          const canDelPay = store.canInProject('finance:payment:delete', ctr.projectId);
                          return html`
                            <tr>
                              <td class="mono" style="white-space: nowrap;">${pay.paymentDate}</td>
                              <td>
                                <app-status-chip
                                  domain="paymentDirection"
                                  status="${pay.direction}"
                                  appearance="soft"
                                  size="sm"
                                ></app-status-chip>
                              </td>
                              <td class="mono" style="white-space: nowrap;">${pay.documentNumber || '—'}</td>
                              <td class="mono" style="font-size: 0.75rem; color: var(--text-secondary);">
                                ${compReq || '—'}
                              </td>
                              <td>${t.payments.methods[pay.method]}</td>
                              <td style="color: var(--text-secondary);">${pay.notes || '—'}</td>
                              <td class="mono" style="color: ${isOutgoing ? '#f59e0b' : '#10b981'}; font-weight: 700; white-space: nowrap;">
                                ${isOutgoing ? '−' : '+'}${formatMoney(pay.amount, pay.currency)}
                              </td>
                              <td>
                                ${canDelPay
                                  ? html`
                                      <button
                                        type="button"
                                        class="icon-btn danger"
                                        title="${t.common.delete}"
                                        @click="${() => (this.deletingPayment = pay)}"
                                      >
                                        ${iconTrash(13)}
                                      </button>
                                    `
                                  : ''}
                              </td>
                            </tr>
                          `;
                        })}
                      </tbody>
                    </table>
                  </div>
                `}
          </div>
          `
            : ''}

          ${inv.notes
            ? html`<div style="font-size: 0.82rem; color: var(--text-secondary);">${inv.notes}</div>`
            : ''}
        </div>

        <div slot="footer">
          ${store.canInProject('finance:invoice:issue', ctr.projectId) && inv.status === 'draft'
            ? html`
                <app-button
                  variant="secondary"
                  @click="${() => store.updateInvoiceStatus(inv.id, 'issued')}"
                >
                  ${t.invoices.markIssued}
                </app-button>
              `
            : ''}
          ${store.canInProject('finance:invoice:issue', ctr.projectId) && inv.status === 'issued'
            ? html`
                <app-button
                  variant="secondary"
                  @click="${() => store.updateInvoiceStatus(inv.id, 'sent')}"
                >
                  ${t.invoices.markSent}
                </app-button>
              `
            : ''}
          ${canPay && store.canInProject('finance:payment:record_payment', ctr.projectId)
            ? html`
                <app-button
                  variant="secondary"
                  @click="${() => this.openPaymentModal(inv)}"
                >
                  <span slot="icon-start">${iconCreditCard(14)}</span>
                  <span>${t.payments.recordPayment}</span>
                </app-button>
                <app-button
                  variant="primary"
                  @click="${() => store.updateInvoiceStatus(inv.id, 'paid')}"
                >
                  ${t.invoices.markPaid}
                </app-button>
              `
            : ''}
          <app-button variant="ghost" @click="${() => (this.previewInvoice = null)}">
            ${t.common.close}
          </app-button>
        </div>
      </app-modal>
    `;
  }

  private renderDeleteInvoiceModal(t: ReturnType<typeof getTranslation>) {
    return html`
      <app-confirm-dialog
        .open="${Boolean(this.deletingInvoice)}"
        size="sm"
        caption="${t.viewTexts.confirmDialogs.invoiceDelete.title}"
        action="${t.viewTexts.confirmDialogs.invoiceDelete.action(this.deletingInvoice?.number || '')}"
        result="${t.viewTexts.confirmDialogs.invoiceDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.deletingInvoice = null)}"
        @confirm="${() => {
          if (this.deletingInvoice) {
            store.deleteInvoice(this.deletingInvoice.id);
            this.deletingInvoice = null;
          }
        }}"
      ></app-confirm-dialog>
    `;
  }

  private renderPaymentModal(
    ctr: Contract,
    t: ReturnType<typeof getTranslation>
  ) {
    const contractInvoices = this.invoices.filter(
      (i) => i.contractId === ctr.id && i.status !== 'draft' && i.status !== 'cancelled'
    );
    const payableInvoices = contractInvoices.filter(
      (i) => store.getInvoiceRemainingAmount(i) > 0 || i.id === this.paymentInvoiceId
    );
    if (!this.paymentModalOpen) return '';
    const inv = this.paymentInvoiceId
      ? contractInvoices.find((i) => i.id === this.paymentInvoiceId) || null
      : null;

    return '';
  }

  private renderDeletePaymentModal(
    t: ReturnType<typeof getTranslation>
  ) {
    return html`
      <app-confirm-dialog
        .open="${Boolean(this.deletingPayment)}"
        size="sm"
        caption="${t.viewTexts.confirmDialogs.paymentDelete.title}"
        action="${t.viewTexts.confirmDialogs.paymentDelete.action}"
        result="${t.viewTexts.confirmDialogs.paymentDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.deletingPayment = null)}"
        @confirm="${() => {
          if (this.deletingPayment) {
            store.deleteInvoicePayment(this.deletingPayment.id);
            this.deletingPayment = null;
          }
        }}"
      ></app-confirm-dialog>
    `;
  }

  private openPaymentModal(inv: Invoice | null) {
    this.paymentInvoiceId = inv?.id || '';
    this.paymentModalOpen = true;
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

  private openCreateCalculationModal(ctr: Contract) {
    this.editingCalculation = null;
    this.presetCalcContractId = ctr.id;
    this.calcModalOpen = true;
  }

  private openEditCalculationModal(calc: Calculation) {
    this.editingCalculation = calc;
    this.presetCalcContractId = calc.contractId;
    this.calcModalOpen = true;
  }

  private openInvoiceFromCalculation(ctr: Contract, calc: Calculation) {
    const today = new Date();
    const due = new Date(today);
    due.setDate(due.getDate() + 14);
    const seq = this.invoices.length + 1;

    this.editingInvoiceId = null;
    this.invNumber = `${getTranslation(this.currentLang).viewTexts.contractDetail.invNumberPrefix}${today.getFullYear()}/${String(seq).padStart(3, '0')}`;
    this.invCalculationId = calc.id;
    this.invIssueDate = today.toISOString().slice(0, 10);
    this.invDueDate = due.toISOString().slice(0, 10);
    this.invStatus = 'issued';
    this.invVatRate = 20;
    this.invError = '';

    this.populateInvoiceLinesFromCalculation(ctr, calc);
    this.invoiceModalOpen = true;
  }

  private populateInvoiceLinesFromCalculation(ctr: Contract, calc: Calculation) {
    const billableItems = calc.items.filter((i) => i.billable && i.amount > 0);
    const nonBillableCount = calc.items.filter((i) => !i.billable).length;

    if (billableItems.length > 0) {
      this.invItems = billableItems.map((i, idx) => ({
        id: `ili-calc-${calc.id}-${idx}`,
        title: i.title,
        quantity: i.quantity,
        unit: i.unit,
        unitPrice: i.unitPrice,
        amount: i.amount,
        sourceType: i.itemType,
        sourceId: i.sourceId,
      }));
    } else {
      this.invItems = [
        {
          id: `ili-calc-${calc.id}-0`,
          title: getTranslation(this.currentLang).viewTexts.contractDetail.calcWorksTitle(
            calc.number,
            calc.periodStart,
            calc.periodEnd
          ),
          quantity: 1,
          unit: 'этап',
          unitPrice: calc.billableAmount,
          amount: calc.billableAmount,
          sourceType: 'manual',
        },
      ];
    }

    this.invNotes = getTranslation(this.currentLang).viewTexts.contractDetail.invNotesCalc(
      ctr.number,
      calc.number,
      calc.periodStart,
      calc.periodEnd,
      nonBillableCount
    );
  }

  private openCreateInvoiceModal(ctr: Contract, autoPullProject = false) {
    const today = new Date();
    const due = new Date(today);
    due.setDate(due.getDate() + 14);
    const seq = this.invoices.length + 1;

    const approvedReadyCalc = this.calculations.find(
      (c) => c.contractId === ctr.id && c.status === 'approved' && !c.invoiceId
    );

    if (approvedReadyCalc && !autoPullProject) {
      this.openInvoiceFromCalculation(ctr, approvedReadyCalc);
      return;
    }

    this.editingInvoiceId = null;
    this.invNumber = `${getTranslation(this.currentLang).viewTexts.contractDetail.invNumberPrefix}${today.getFullYear()}/${String(seq).padStart(3, '0')}`;
    this.invCalculationId = '';
    this.invIssueDate = today.toISOString().slice(0, 10);
    this.invDueDate = due.toISOString().slice(0, 10);
    this.invStatus = 'issued';
    this.invVatRate = 20;
    this.invNotes = getTranslation(this.currentLang).viewTexts.contractDetail.invNotesContract(
      ctr.number,
      ctr.startDate
    );
    this.invError = '';

    const otherInvoiced = this.invoices
      .filter((i) => i.contractId === ctr.id && i.status !== 'cancelled')
      .reduce((s, i) => s + i.totalAmount, 0);
    const suggestedNet =
      ctr.amount > 0 ? Math.max(0, Math.round((ctr.amount - otherInvoiced) / 1.2)) : 100000;

    if (autoPullProject && ctr.projectId) {
      this.invItems = [];
      this.pullUnbilledFromProject(ctr);
      if (this.invItems.length === 0) {
        this.invItems = [
          {
            id: `ili-${Date.now()}`,
            title: getTranslation(this.currentLang).viewTexts.contractDetail.stageTitleWorks(ctr.title),
            quantity: 1,
            unit: 'этап',
            unitPrice: suggestedNet,
            amount: suggestedNet,
            sourceType: 'manual',
          },
        ];
      }
    } else {
      this.invItems = [
        {
          id: `ili-${Date.now()}`,
          title: getTranslation(this.currentLang).viewTexts.contractDetail.stageTitlePayment(ctr.title),
          quantity: 1,
          unit: 'этап',
          unitPrice: suggestedNet,
          amount: suggestedNet,
          sourceType: 'manual',
        },
      ];
    }

    this.invoiceModalOpen = true;
  }

  private openEditInvoiceModal(inv: Invoice) {
    this.editingInvoiceId = inv.id;
    this.invNumber = inv.number;
    this.invCalculationId = inv.calculationId || '';
    this.invIssueDate = inv.issueDate;
    this.invDueDate = inv.dueDate;
    this.invStatus = inv.status;
    this.invVatRate = inv.vatRate;
    this.invItems = inv.items.map((item) => ({ ...item }));
    this.invNotes = inv.notes;
    this.invError = '';
    this.invoiceModalOpen = true;
  }

  private applyDueDateOffset(days: number) {
    const base = this.invIssueDate ? new Date(this.invIssueDate) : new Date();
    if (isNaN(base.getTime())) return;
    base.setDate(base.getDate() + days);
    this.invDueDate = base.toISOString().slice(0, 10);
  }

  private addEmptyLineItem() {
    this.invItems = [
      ...this.invItems,
      {
        id: `ili-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: '',
        quantity: 1,
        unit: 'усл.',
        unitPrice: 0,
        amount: 0,
        sourceType: 'manual',
      },
    ];
  }

  private addRemainingBalanceLine(ctr: Contract, remainingTotal: number) {
    const divisor = 1 + this.invVatRate / 100;
    const netPrice = Math.round(remainingTotal / divisor);
    this.invItems = [
      ...this.invItems,
      {
        id: `ili-${Date.now()}-rem`,
        title: getTranslation(this.currentLang).viewTexts.contractDetail.closeBalanceTitle(ctr.number),
        quantity: 1,
        unit: 'этап',
        unitPrice: netPrice,
        amount: netPrice,
        sourceType: 'manual',
      },
    ];
  }

  private pullUnbilledFromProject(ctr: Contract) {
    const { timeEntries, expenses } = this.getUnbilledProjectSources(ctr);
    const added: InvoiceLineItem[] = [];

    for (const te of timeEntries) {
      const task = store.tasks.find((t) => t.id === te.taskId);
      const user = store.users.find((u) => u.id === te.userId);
      const rateRub = store.getUserHourlyRateRub(user);
      const rate = this.convertAmountToCurrency(rateRub, 'RUB', ctr.currency, te.date);
      const amount = Math.round(te.hours * rate);
      added.push({
        id: `ili-te-${te.id}`,
        title: getTranslation(this.currentLang).viewTexts.contractDetail.laborItemTitle(
          te.taskId,
          task ? ` · ${task.title}` : '',
          te.hours
        ),
        quantity: te.hours,
        unit: 'ч',
        unitPrice: rate,
        amount,
        sourceType: 'time_entry',
        sourceId: te.id,
      });
    }

    for (const ex of expenses) {
      const amountRub = this.convertAmountToCurrency(ex.amount, ex.currency, ctr.currency, ex.date);
      added.push({
        id: `ili-ex-${ex.id}`,
        title: getTranslation(this.currentLang).viewTexts.contractDetail.expenseItemTitle(ex.title),
        quantity: 1,
        unit: 'усл.',
        unitPrice: amountRub,
        amount: amountRub,
        sourceType: 'expense',
        sourceId: ex.id,
      });
    }

    if (added.length > 0) {
      const nonEmptyExisting = this.invItems.filter((i) => i.title.trim() && i.amount > 0);
      this.invItems = [...nonEmptyExisting, ...added];
    }
  }

  private updateLineItem(id: string, patch: Partial<InvoiceLineItem>) {
    this.invItems = this.invItems.map((item) => {
      if (item.id !== id) return item;
      const next = { ...item, ...patch };
      const qty = Math.max(0, Number(next.quantity) || 0);
      const price = Math.max(0, Number(next.unitPrice) || 0);
      next.quantity = qty;
      next.unitPrice = price;
      next.amount = Math.round(qty * price);
      return next;
    });
  }

  private removeLineItem(id: string) {
    if (this.invItems.length <= 1) return;
    this.invItems = this.invItems.filter((i) => i.id !== id);
  }

  private handleSaveInvoice(ctr: Contract) {
    if (!this.invNumber.trim()) {
      this.invError = getTranslation(this.currentLang).common.required;
      return;
    }

    const cleanItems = this.invItems
      .filter((i) => i.title.trim())
      .map((i) => ({ ...i, title: i.title.trim() }));

    if (cleanItems.length === 0) {
      this.invError = getTranslation(this.currentLang).viewTexts.calculations.addOneItemError;
      return;
    }

    const subtotal = cleanItems.reduce((s, i) => s + i.amount, 0);
    const vatAmount = Math.round((subtotal * this.invVatRate) / 100);
    const totalAmount = subtotal + vatAmount;
    const paidDate =
      this.invStatus === 'paid'
        ? this.invoices.find((i) => i.id === this.editingInvoiceId)?.paidDate ||
          new Date().toISOString().slice(0, 10)
        : undefined;

    const payload = {
      number: this.invNumber.trim(),
      contractId: ctr.id,
      calculationId: this.invCalculationId || undefined,
      projectId: ctr.projectId,
      companyId: ctr.companyId,
      counterpartyId: ctr.counterpartyId,
      issueDate: this.invIssueDate || new Date().toISOString().slice(0, 10),
      dueDate: this.invDueDate || new Date().toISOString().slice(0, 10),
      paidDate,
      currency: ctr.currency,
      vatRate: this.invVatRate,
      subtotal,
      vatAmount,
      totalAmount,
      status: this.invStatus,
      items: cleanItems,
      notes: this.invNotes.trim(),
    };

    if (this.editingInvoiceId) {
      const existing = this.invoices.find((i) => i.id === this.editingInvoiceId);
      store.updateInvoice({
        id: this.editingInvoiceId,
        createdAt: existing?.createdAt || new Date().toISOString(),
        ...payload,
      });
    } else {
      store.addInvoice(payload);
    }

    this.invoiceModalOpen = false;
  }

  private renderBillingScheduleSection(
    ctr: Contract,
    canEditCtr: boolean,
    canCreateCalc: boolean,
    canCreateInv: boolean,
    t: ReturnType<typeof getTranslation>
  ) {
    const sch = ctr.billingSchedule;
    const today = new Date().toISOString().slice(0, 10);
    const dueDates = sch?.enabled ? getDueContractOccurrences(ctr, today) : [];
    const upcomingDates = sch?.enabled ? getUpcomingContractOccurrences(ctr, today, 4) : [];
    const generated = [...(sch?.generatedPeriods || [])].sort((a, b) =>
      b.occurrenceDate.localeCompare(a.occurrenceDate)
    );
    const canGenerate = sch?.target === 'calculation_draft' ? canCreateCalc : canCreateInv;

    return html`
      <app-section-card caption="${t.viewTexts.contractDetail.billingScheduleTitle}">
        <span slot="icon">${iconRepeat(19)}</span>

        <div slot="actions" class="section-actions">
          ${dueDates.length > 0 && canGenerate
            ? html`
                <app-button
                  size="sm"
                  variant="primary"
                  @click="${() => store.runContractBillingSchedules(ctr.id)}"
                >
                  <span slot="icon-start">${iconPlus(14)}</span>
                  <span>${t.viewTexts.contractDetail.generateDueBtn(dueDates.length)}</span>
                </app-button>
              `
            : ''}
          ${sch?.enabled && canGenerate
            ? html`
                <app-button
                  size="sm"
                  variant="secondary"
                  @click="${() => store.runContractBillingSchedules(ctr.id, { forceNext: true })}"
                >
                  <span slot="icon-start">${iconRepeat(14)}</span>
                  <span>${t.viewTexts.contractDetail.generateNextNowBtn}</span>
                </app-button>
              `
            : ''}
          ${canEditCtr
            ? html`
                <app-button
                  size="sm"
                  variant="outline"
                  @click="${() => this.openEditContractModal(ctr)}"
                >
                  <span slot="icon-start">${iconEdit(14)}</span>
                  <span>${t.viewTexts.contractDetail.configureScheduleBtn}</span>
                </app-button>
              `
            : ''}
        </div>

        ${!sch || !sch.enabled
          ? html`
              <app-empty-state compact caption="${t.viewTexts.contractDetail.noBillingSchedule}">
                ${canEditCtr
                  ? html`
                      <app-button
                        slot="action"
                        size="sm"
                        variant="secondary"
                        @click="${() => this.openEditContractModal(ctr)}"
                      >
                        <span slot="icon-start">${iconRepeat(14)}</span>
                        <span>${t.viewTexts.contractDetail.configureScheduleBtn}</span>
                      </app-button>
                    `
                  : ''}
              </app-empty-state>
            `
          : html`
              <div class="schedule-meta-grid">
                <div class="meta-box">
                  <span class="meta-label">${t.viewTexts.contractDetail.scheduleRuleLabel}</span>
                  <span class="meta-val">${describeContractSchedule(sch.rrule, this.currentLang)}</span>
                </div>
                <div class="meta-box">
                  <span class="meta-label">${t.viewTexts.contractForm.billingTargetLabel}</span>
                  <span class="meta-val">
                    ${sch.target === 'calculation_draft'
                      ? t.viewTexts.contractForm.targetCalculationDraft
                      : t.viewTexts.contractForm.targetInvoiceDraft}
                  </span>
                </div>
                <div class="meta-box">
                  <span class="meta-label">${t.viewTexts.contractForm.billingModeLabel}</span>
                  <span class="meta-val">
                    ${sch.billingMode === 'fixed_retainer'
                      ? `${t.viewTexts.contractForm.modeFixedRetainer} (${formatMoney(sch.retainerAmount, ctr.currency)})`
                      : t.viewTexts.contractForm.modeUnbilledTimeExpenses}
                  </span>
                </div>
                <div class="meta-box">
                  <span class="meta-label">${t.viewTexts.contractDetail.scheduleSettingsLabel}</span>
                  <span class="meta-val">
                    ${t.viewTexts.contractForm.paymentTermDaysLabel}: ${sch.paymentTermDays ?? 14}
                    · VAT ${sch.vatRate ?? 20}%
                    ${sch.autoGenerateOnLoad ? ` · ${t.viewTexts.contractDetail.autoGenActiveTag}` : ''}
                  </span>
                </div>
              </div>

              ${dueDates.length > 0 || upcomingDates.length > 0
                ? html`
                    <div class="schedule-dates-row">
                      ${dueDates.length > 0
                        ? html`
                            <app-badge variant="warning" appearance="soft" size="sm">
                              ${t.viewTexts.contractDetail.dueDatesLabel(dueDates.length)}
                            </app-badge>
                            ${dueDates.slice(0, 6).map(
                              (d) => html`<span class="schedule-date-pill is-due">${d}</span>`
                            )}
                          `
                        : ''}
                      ${upcomingDates.length > 0
                        ? html`
                            <span>${t.viewTexts.contractForm.upcomingOccurrencesLabel}:</span>
                            ${upcomingDates.map(
                              (d) => html`<span class="schedule-date-pill">${d}</span>`
                            )}
                          `
                        : ''}
                    </div>
                  `
                : ''}

              ${generated.length > 0
                ? html`
                    <div class="table-wrap">
                      <table class="data-table">
                        <thead>
                          <tr>
                            <th>${t.viewTexts.contractDetail.thOccDate}</th>
                            <th>${t.viewTexts.contractDetail.thBillingPeriod}</th>
                            <th>${t.viewTexts.contractForm.billingTargetLabel}</th>
                            <th>${t.viewTexts.contractDetail.thGeneratedDoc}</th>
                            <th>${t.viewTexts.expenses.thAmount}</th>
                            <th>${t.viewTexts.contractDetail.thGenSource}</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${generated.map(
                            (gen) => html`
                              <tr>
                                <td class="mono">${gen.occurrenceDate}</td>
                                <td class="mono">${gen.periodStart} → ${gen.periodEnd}</td>
                                <td>
                                  ${gen.target === 'calculation_draft'
                                    ? t.viewTexts.contractForm.targetCalculationDraft
                                    : t.viewTexts.contractForm.targetInvoiceDraft}
                                </td>
                                <td>
                                  <app-link
                                    size="sm"
                                    variant="primary"
                                    @click="${() =>
                                      gen.target === 'calculation_draft'
                                        ? store.openCalculationDetail(gen.entityId)
                                        : store.openInvoiceDetail(gen.entityId)}"
                                  >
                                    <span class="mono">${gen.entityNumber}</span>
                                  </app-link>
                                </td>
                                <td class="mono" style="font-weight: 700;">
                                  ${formatMoney(gen.amount, ctr.currency)}
                                </td>
                                <td>
                                  <app-badge
                                    variant="${gen.autoGenerated ? 'info' : 'neutral'}"
                                    appearance="soft"
                                    size="sm"
                                  >
                                    ${gen.autoGenerated
                                      ? t.viewTexts.contractDetail.genAuto
                                      : t.viewTexts.contractDetail.genManual}
                                  </app-badge>
                                </td>
                              </tr>
                            `
                          )}
                        </tbody>
                      </table>
                    </div>
                  `
                : ''}
            `}
      </app-section-card>
    `;
  }

  private openEditContractModal(ctr: Contract) {
    this.editingContract = ctr;
    this.contractModalOpen = true;
  }
}