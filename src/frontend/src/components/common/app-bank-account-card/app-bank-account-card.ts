import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { BankRequisite } from '../../../types';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { iconCheck, iconCopy, iconEdit, iconTrash } from '../icons';
import '../app-badge/app-badge';
import '../app-button/app-button';
import styles from './app-bank-account-card.css';

// detail of the card action events (named event-detail interface, AGENTS.md §6)
export interface BankAccountCardEventDetail {
  account: BankRequisite;
}

/**
 * Canonical bank requisites card: currency tag, bank name, default badge, requisites grid
 * (account number, BIK, corr. account, SWIFT, IBAN, bank address) and an optional comment.
 * Copy-to-clipboard is handled inside the card; the editing actions (set default / edit /
 * delete) are delegated to the consumer through set-primary / edit-account / delete-account
 * events. Used by app-bank-requisites (company and counterparty detail tabs, the company
 * and counterparty form modals).
 */
@customElement('app-bank-account-card')
export class AppBankAccountCard extends LitElement {
  @property({ type: Object, attribute: false }) account: BankRequisite | null = null;
  @property({ type: Boolean }) editable: boolean = false;
  @property({ type: Boolean }) compact: boolean = false;

  @state() private currentLang = store.customization.language;
  @state() private copied = false;

  private unsubscribe?: () => void;
  private copyTimer?: ReturnType<typeof setTimeout>;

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
    if (this.copyTimer) clearTimeout(this.copyTimer);
  }

  private emitAction(name: string, account: BankRequisite) {
    this.dispatchEvent(
      new CustomEvent<BankAccountCardEventDetail>(name, {
        detail: { account },
        bubbles: true,
        composed: true,
      })
    );
  }

  private async copyAccount(account: BankRequisite) {
    const t = getTranslation(this.currentLang);
    const lines = [
      `${t.bankAccounts.bankNameLabel}: ${account.bankName}`,
      `${t.bankAccounts.currencyLabel}: ${account.currency}`,
      `${t.bankAccounts.accountNumberLabel}: ${account.accountNumber}`,
      account.bik ? `${t.bankAccounts.bikLabel}: ${account.bik}` : '',
      account.corrAccount ? `${t.bankAccounts.corrAccountLabel}: ${account.corrAccount}` : '',
      account.swift ? `${t.bankAccounts.swiftLabel}: ${account.swift}` : '',
      account.iban ? `${t.bankAccounts.ibanLabel}: ${account.iban}` : '',
      account.bankAddress ? `${t.bankAccounts.bankAddressLabel}: ${account.bankAddress}` : '',
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      // Clipboard API may be blocked in restricted iframes
    }

    this.copied = true;
    if (this.copyTimer) clearTimeout(this.copyTimer);
    this.copyTimer = setTimeout(() => {
      this.copied = false;
    }, 1800);
  }

  render() {
    const account = this.account;
    if (!account) return html``;

    const t = getTranslation(this.currentLang);
    const isCopied = this.copied;

    return html`
      <article class="account-card ${account.isDefault ? 'is-default' : ''}">
        <div class="account-head">
          <div class="account-head-left">
            <span class="currency-tag cur-${account.currency}">${account.currency}</span>
            <span class="bank-name">${account.bankName}</span>
            ${account.isDefault
              ? html`
                  <app-badge variant="success" appearance="soft" size="sm">
                    ${t.bankAccounts.primaryBadge}
                  </app-badge>
                `
              : ''}
          </div>

          <div class="account-actions">
            <app-button
              size="sm"
              variant="icon"
              class="${isCopied ? 'copy-success' : ''}"
              title="${isCopied ? t.bankAccounts.copied : t.bankAccounts.copyRequisites}"
              @click="${() => this.copyAccount(account)}"
            >
              <span slot="start">${isCopied ? iconCheck(14) : iconCopy(14)}</span>
            </app-button>

            ${this.editable && !account.isDefault
              ? html`
                  <app-button
                    size="sm"
                    variant="icon"
                    title="${t.bankAccounts.setPrimary}"
                    @click="${() => this.emitAction('set-primary', account)}"
                  >
                    <span slot="start">${iconCheck(14)}</span>
                  </app-button>
                `
              : ''}

            ${this.editable
              ? html`
                  <app-button
                    size="sm"
                    variant="icon"
                    title="${t.common.edit}"
                    @click="${() => this.emitAction('edit-account', account)}"
                  >
                    <span slot="start">${iconEdit(14)}</span>
                  </app-button>
                  <app-button
                    size="sm"
                    variant="icon"
                    action="delete"
                    title="${t.common.delete}"
                    @click="${() => this.emitAction('delete-account', account)}"
                  >
                    <span slot="start">${iconTrash(14)}</span>
                  </app-button>
                `
              : ''}
          </div>
        </div>

        <div class="reqs-grid">
          <div class="req-field full-span">
            <span class="req-label">${t.bankAccounts.accountNumberLabel}</span>
            <span class="req-value mono primary-number">${account.accountNumber}</span>
          </div>

          ${account.bik
            ? html`
                <div class="req-field">
                  <span class="req-label">${t.bankAccounts.bikLabel}</span>
                  <span class="req-value mono">${account.bik}</span>
                </div>
              `
            : ''}

          ${account.corrAccount
            ? html`
                <div class="req-field">
                  <span class="req-label">${t.bankAccounts.corrAccountLabel}</span>
                  <span class="req-value mono">${account.corrAccount}</span>
                </div>
              `
            : ''}

          ${account.swift
            ? html`
                <div class="req-field">
                  <span class="req-label">${t.bankAccounts.swiftLabel}</span>
                  <span class="req-value mono">${account.swift}</span>
                </div>
              `
            : ''}

          ${account.iban
            ? html`
                <div class="req-field">
                  <span class="req-label">${t.bankAccounts.ibanLabel}</span>
                  <span class="req-value mono">${account.iban}</span>
                </div>
              `
            : ''}

          ${account.bankAddress
            ? html`
                <div class="req-field full-span">
                  <span class="req-label">${t.bankAccounts.bankAddressLabel}</span>
                  <span class="req-value">${account.bankAddress}</span>
                </div>
              `
            : ''}
        </div>

        ${account.comment ? html`<div class="account-comment">${account.comment}</div>` : ''}
      </article>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-bank-account-card': AppBankAccountCard;
  }
}
