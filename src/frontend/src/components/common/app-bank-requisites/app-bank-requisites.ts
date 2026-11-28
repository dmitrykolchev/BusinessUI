import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { BankCurrency, BankRequisite } from '../../../types';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { iconLandmark, iconPlus } from '../icons';
import type { BankAccountCardEventDetail } from '../app-bank-account-card/app-bank-account-card';
import type { BankAccountFormEventDetail } from '../app-bank-account-form/app-bank-account-form';
import '../app-bank-account-card/app-bank-account-card';
import '../app-bank-account-form/app-bank-account-form';
import '../app-button/app-button';
import '../app-confirm-dialog/app-confirm-dialog';
import '../app-empty-state/app-empty-state';
import '../app-segmented-switch/app-segmented-switch';
import '../app-option/app-option';
import type { SegmentedSwitchChangeDetail } from '../app-segmented-switch/app-segmented-switch';
import styles from './app-bank-requisites.css';

// detail of the `accounts-change` event (named event-detail interface, AGENTS.md §6)
export interface BankRequisitesChangeDetail {
  accounts: BankRequisite[];
}

/**
 * Multi-bank, multi-currency bank requisites manager and viewer.
 * Supports read-only display, one-click clipboard copy, currency filtering,
 * and inline CRUD (emitting `accounts-change` with the updated BankRequisite[]).
 */
@customElement('app-bank-requisites')
export class AppBankRequisites extends LitElement {
  @property({ type: Array, attribute: false }) accounts: BankRequisite[] = [];
  @property({ type: Boolean }) editable: boolean = false;
  @property({ type: Boolean }) compact: boolean = false;
  @property({ type: Boolean, attribute: 'hide-header' }) hideHeader: boolean = false;
  @property({ type: String }) heading: string = '';

  @state() private currentLang = store.customization.language;
  @state() private currencyFilter: 'all' | BankCurrency = 'all';
  @state() private editorOpen = false;
  @state() private editorAccount: BankRequisite | null = null;
  @state() private defaultNewForAdd = false;
  @state() private deletingAccount: BankRequisite | null = null;

  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.currentLang = store.customization.language;
    this.unsubscribe = store.subscribe(() => {
      this.currentLang = store.customization.language;
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  public openAddEditor() {
    this.editorAccount = null;
    this.defaultNewForAdd = this.accounts.length === 0;
    this.editorOpen = true;
  }

  private openEditEditor(acc: BankRequisite) {
    this.editorAccount = acc;
    this.editorOpen = true;
  }

  private closeEditor() {
    this.editorOpen = false;
    this.editorAccount = null;
  }

  private emitAccounts(nextAccounts: BankRequisite[]) {
    this.dispatchEvent(
      new CustomEvent<BankRequisitesChangeDetail>('accounts-change', {
        detail: { accounts: nextAccounts },
        bubbles: true,
        composed: true,
      })
    );
  }

  private handleFormSave(e: CustomEvent<BankAccountFormEventDetail>) {
    const record = e.detail.account;
    const editingId = this.editorAccount?.id || null;

    const current = [...(this.accounts || [])];
    let updated: BankRequisite[];

    if (editingId) {
      updated = current.map((item) => {
        if (item.id === editingId) return record;
        return record.isDefault ? { ...item, isDefault: false } : item;
      });
    } else {
      const normalized = record.isDefault
        ? current.map((item) => ({ ...item, isDefault: false }))
        : current;
      updated = [...normalized, record];
    }

    if (updated.length > 0 && !updated.some((a) => a.isDefault)) {
      updated[0] = { ...updated[0], isDefault: true };
    }

    this.closeEditor();
    this.emitAccounts(updated);
  }

  private handleSetPrimary(id: string) {
    const updated = (this.accounts || []).map((item) => ({
      ...item,
      isDefault: item.id === id,
    }));
    this.emitAccounts(updated);
  }

  private requestDelete(acc: BankRequisite) {
    // Deletion is destructive: the confirm dialog is mandatory, there is no opt-out.
    this.deletingAccount = acc;
  }

  private performDelete(id: string) {
    const filtered = (this.accounts || []).filter((item) => item.id !== id);
    if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {
      filtered[0] = { ...filtered[0], isDefault: true };
    }
    if (this.currencyFilter !== 'all' && !filtered.some((a) => a.currency === this.currencyFilter)) {
      this.currencyFilter = 'all';
    }
    if (this.editorAccount?.id === id) {
      this.closeEditor();
    }
    this.emitAccounts(filtered);
  }

  private getSortedAccounts(): BankRequisite[] {
    const list = [...(this.accounts || [])];
    list.sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));
    if (this.currencyFilter === 'all') return list;
    return list.filter((a) => a.currency === this.currencyFilter);
  }

  render() {
    const t = getTranslation(this.currentLang);
    const allAccounts = this.accounts || [];
    const sorted = this.getSortedAccounts();
    const usedCurrencies = Array.from(new Set(allAccounts.map((a) => a.currency)));

    return html`
      <div class="bank-root ${this.compact ? 'is-compact' : ''}">
        ${!this.hideHeader
          ? html`
              <div class="bank-header">
                <div class="bank-title-row">
                  <span class="bank-title-icon">${iconLandmark(16)}</span>
                  <span>${this.heading || t.bankAccounts.title}</span>
                  <span class="bank-count">(${allAccounts.length})</span>
                </div>
                ${this.editable && !this.editorOpen
                  ? html`
                      <app-button size="sm" variant="secondary" @click="${() => this.openAddEditor()}">
                        <span slot="start">${iconPlus(14)}</span>
                        <span>${t.bankAccounts.addButton}</span>
                      </app-button>
                    `
                  : ''}
              </div>
            `
          : ''}

        ${usedCurrencies.length > 1
          ? html`
              <div class="currency-filter-bar">
                <app-segmented-switch
                  size="sm"
                  .value="${this.currencyFilter}"
                  @change="${(e: CustomEvent<SegmentedSwitchChangeDetail>) =>
                    (this.currencyFilter = e.detail.value as 'all' | BankCurrency)}"
                >
                  <app-option value="all" label="${t.bankAccounts.allCurrencies}">
                    <span slot="end" style="font-family: var(--font-mono, monospace); font-size: 0.7rem; opacity: 0.85">${allAccounts.length}</span>
                  </app-option>
                  ${usedCurrencies.map((cur) => {
                    const count = allAccounts.filter((a) => a.currency === cur).length;
                    return html`
                      <app-option value="${cur}" label="${cur}">
                        <span slot="end" style="font-family: var(--font-mono, monospace); font-size: 0.7rem; opacity: 0.85">${count}</span>
                      </app-option>
                    `;
                  })}
                </app-segmented-switch>
              </div>   `
          : ''}

        ${this.editorOpen ? this.renderEditor() : ''}

        ${sorted.length === 0 && !this.editorOpen
          ? html`
              <app-empty-state
                compact
                caption="${t.bankAccounts.empty}"
                description="${this.compact ? '' : t.bankAccounts.emptyHint}"
              >
                ${this.editable
                  ? html`
                      <app-button
                        slot="action"
                        size="sm"
                        variant="secondary"
                        @click="${() => this.openAddEditor()}"
                      >
                        <span slot="start">${iconPlus(14)}</span>
                        <span>${t.bankAccounts.addButton}</span>
                      </app-button>
                    `
                  : ''}
              </app-empty-state>
            `
          : sorted.length > 0
            ? html`
                <div class="accounts-grid">
                  ${sorted.map((acc) => this.renderAccountCard(acc))}
                </div>
              `
            : ''}
      </div>

      <app-confirm-dialog
        .open="${Boolean(this.deletingAccount)}"
        size="sm"
        caption="${t.bankAccounts.deleteConfirmTitle}"
        action="${t.bankAccounts.deleteConfirmAction(
          this.deletingAccount?.bankName || '',
          this.deletingAccount?.accountNumber || ''
        )}"
        result="${t.bankAccounts.deleteConfirmResult}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.deletingAccount = null)}"
        @confirm="${() => {
          if (this.deletingAccount) {
            const id = this.deletingAccount.id;
            this.deletingAccount = null;
            this.performDelete(id);
          }
        }}"
      ></app-confirm-dialog>
    `;
  }

  private renderAccountCard(acc: BankRequisite) {
    return html`
      <app-bank-account-card
        .account="${acc}"
        ?editable="${this.editable}"
        ?compact="${this.compact}"
        @set-primary="${(e: CustomEvent<BankAccountCardEventDetail>) => this.handleSetPrimary(e.detail.account.id)}"
        @edit-account="${(e: CustomEvent<BankAccountCardEventDetail>) => this.openEditEditor(e.detail.account)}"
        @delete-account="${(e: CustomEvent<BankAccountCardEventDetail>) => this.requestDelete(e.detail.account)}"
      ></app-bank-account-card>
    `;
  }

  private renderEditor() {
    return html`
      <app-bank-account-form
        .account="${this.editorAccount}"
        ?compact="${this.compact}"
        .defaultNew="${this.defaultNewForAdd}"
        @account-save="${(e: CustomEvent<BankAccountFormEventDetail>) => this.handleFormSave(e)}"
        @account-cancel="${() => this.closeEditor()}"
      ></app-bank-account-form>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-bank-requisites': AppBankRequisites;
  }
}
