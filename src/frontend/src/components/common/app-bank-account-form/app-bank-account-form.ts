import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { BankCurrency, BankRequisite } from '../../../types';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { eventValue } from '../event-value';
import { iconLandmark } from '../icons';
import '../app-button/app-button';
import '../app-checkbox/app-checkbox';
import '../app-form-grid/app-form-grid';
import '../app-input/app-input';
import '../app-select/app-select';
import styles from './app-bank-account-form.css';

// detail of the form events (named event-detail interface, AGENTS.md §6)
export interface BankAccountFormEventDetail {
  account: BankRequisite;
}

const BANK_CURRENCIES: BankCurrency[] = ['RUB', 'USD', 'EUR', 'CNY', 'GBP', 'KZT', 'AED'];

/**
 * Canonical bank requisites editor form. Bound to a BankRequisite via .account (null = create mode);
 * validation and field state live inside, the saved record is delegated to the consumer through
 * the account-save event, cancellation through account-cancel. Collection semantics (merging into
 * the accounts array, default normalization, ids) stay with the parent. Used by app-bank-requisites
 * (company and counterparty detail tabs, the company and counterparty form modals).
 */
@customElement('app-bank-account-form')
export class AppBankAccountForm extends LitElement {
  @property({ type: Object, attribute: false }) account: BankRequisite | null = null;
  @property({ type: Boolean }) compact: boolean = false;
  @property({ type: Boolean }) defaultNew: boolean = false;

  @state() private currentLang = store.customization.language;

  @state() private fBankName = '';
  @state() private fCurrency: BankCurrency = 'RUB';
  @state() private fAccountNumber = '';
  @state() private fBik = '';
  @state() private fCorrAccount = '';
  @state() private fSwift = '';
  @state() private fIban = '';
  @state() private fBankAddress = '';
  @state() private fComment = '';
  @state() private fIsDefault = false;
  @state() private formError = '';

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

  // re-seed the fields whenever the bound record changes (open add / open edit)
  willUpdate(changed: Map<string, unknown>) {
    if (changed.has('account') || changed.has('defaultNew')) {
      const acc = this.account;
      if (acc) {
        this.fBankName = acc.bankName;
        this.fCurrency = acc.currency;
        this.fAccountNumber = acc.accountNumber;
        this.fBik = acc.bik || '';
        this.fCorrAccount = acc.corrAccount || '';
        this.fSwift = acc.swift || '';
        this.fIban = acc.iban || '';
        this.fBankAddress = acc.bankAddress || '';
        this.fComment = acc.comment || '';
        this.fIsDefault = Boolean(acc.isDefault);
      } else {
        this.fBankName = '';
        this.fCurrency = 'RUB';
        this.fAccountNumber = '';
        this.fBik = '';
        this.fCorrAccount = '';
        this.fSwift = '';
        this.fIban = '';
        this.fBankAddress = '';
        this.fComment = '';
        this.fIsDefault = this.defaultNew;
      }
      this.formError = '';
    }
  }

  private handleSave() {
    const t = getTranslation(this.currentLang);
    const bankName = this.fBankName.trim();
    const accountNumber = this.fAccountNumber.trim();
    if (!bankName || !accountNumber) {
      this.formError = t.bankAccounts.requiredError;
      return;
    }

    const record: BankRequisite = {
      id: this.account?.id || `ba-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      bankName,
      currency: this.fCurrency,
      accountNumber,
      bik: this.fBik.trim() || undefined,
      corrAccount: this.fCorrAccount.trim() || undefined,
      swift: this.fSwift.trim() || undefined,
      iban: this.fIban.trim() || undefined,
      bankAddress: this.fBankAddress.trim() || undefined,
      comment: this.fComment.trim() || undefined,
      isDefault: this.fIsDefault,
    };

    this.dispatchEvent(
      new CustomEvent<BankAccountFormEventDetail>('account-save', {
        detail: { account: record },
        bubbles: true,
        composed: true,
      })
    );
  }

  private handleCancel() {
    this.dispatchEvent(
      new CustomEvent('account-cancel', {
        bubbles: true,
        composed: true,
      })
    );
  }

  render() {
    const t = getTranslation(this.currentLang);
    const currencyOptions = BANK_CURRENCIES.map((cur) => ({
      value: cur,
      label: t.bankAccounts.currencies[cur],
    }));

    return html`
      <div class="editor-panel ${this.compact ? 'is-compact' : ''}">
        <div class="editor-title">
          ${iconLandmark(15)}
          <span>${this.account ? t.bankAccounts.editTitle : t.bankAccounts.newTitle}</span>
        </div>

        <app-form-grid>
          <div>
            <app-input
              label="${t.bankAccounts.bankNameLabel}"
              placeholder="${t.bankAccounts.bankNamePlaceholder}"
              .value="${this.fBankName}"
              required
              @input="${(e: CustomEvent<{ value: string }>) => {
                this.fBankName = eventValue(e);
                this.formError = '';
              }}"
            ></app-input>
          </div>

          <div>
            <app-select
              label="${t.bankAccounts.currencyLabel}"
              .value="${this.fCurrency}"
              .options="${currencyOptions}"
              @change="${(e: CustomEvent<{ value: string }>) =>
                (this.fCurrency = eventValue(e) as BankCurrency)}"
            ></app-select>
          </div>

          <div class="col-span-2">
            <app-input
              label="${t.bankAccounts.accountNumberLabel}"
              placeholder="${t.bankAccounts.accountNumberPlaceholder}"
              .value="${this.fAccountNumber}"
              required
              @input="${(e: CustomEvent<{ value: string }>) => {
                this.fAccountNumber = eventValue(e);
                this.formError = '';
              }}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.bankAccounts.bikLabel}"
              placeholder="${t.bankAccounts.bikPlaceholder}"
              .value="${this.fBik}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fBik = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.bankAccounts.corrAccountLabel}"
              placeholder="${t.bankAccounts.corrAccountPlaceholder}"
              .value="${this.fCorrAccount}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fCorrAccount = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.bankAccounts.swiftLabel}"
              placeholder="${t.bankAccounts.swiftPlaceholder}"
              .value="${this.fSwift}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fSwift = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.bankAccounts.ibanLabel}"
              placeholder="${t.bankAccounts.ibanPlaceholder}"
              .value="${this.fIban}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fIban = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.bankAccounts.bankAddressLabel}"
              placeholder="${t.bankAccounts.bankAddressPlaceholder}"
              .value="${this.fBankAddress}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fBankAddress = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.bankAccounts.commentLabel}"
              placeholder="${t.bankAccounts.commentPlaceholder}"
              .value="${this.fComment}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fComment = eventValue(e))}"
            ></app-input>
          </div>
        </app-form-grid>

        ${this.formError ? html`<div class="editor-error">${this.formError}</div>` : ''}

        <div class="editor-footer">
          <app-checkbox
            label="${t.bankAccounts.isDefaultLabel}"
            .checked="${this.fIsDefault}"
            @change="${(e: CustomEvent<{ checked: boolean }>) =>
              (this.fIsDefault = Boolean(e.detail?.checked))}"
          ></app-checkbox>

          <div class="editor-buttons">
            <app-button size="sm" variant="ghost" @click="${() => this.handleCancel()}">
              ${t.common.cancel}
            </app-button>
            <app-button size="sm" variant="primary" @click="${() => this.handleSave()}">
              ${t.common.save}
            </app-button>
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-bank-account-form': AppBankAccountForm;
  }
}
