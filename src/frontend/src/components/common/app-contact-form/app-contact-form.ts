import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { CounterpartyContact } from '../../../types';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { eventValue } from '../event-value';
import { iconUser } from '../icons';
import '../app-button/app-button';
import '../app-checkbox/app-checkbox';
import '../app-form-grid/app-form-grid';
import '../app-input/app-input';
import styles from './app-contact-form.css';

// detail of the form events (named event-detail interface, AGENTS.md §6)
export interface ContactFormEventDetail {
  contact: CounterpartyContact;
}

/**
 * Canonical contact person editor form. Bound to a CounterpartyContact via .contact (null = create mode);
 * validation and field state live inside, the saved record is delegated to the consumer through
 * the contact-save event, cancellation through contact-cancel. Collection semantics (merging into
 * the contacts array, primary normalization, ids) stay with the parent. Used by
 * app-counterparty-contacts (counterparty detail tab, the counterparty form modal).
 */
@customElement('app-contact-form')
export class AppContactForm extends LitElement {
  @property({ type: Object, attribute: false }) contact: CounterpartyContact | null = null;
  @property({ type: Boolean }) compact: boolean = false;
  @property({ type: Boolean }) defaultNew: boolean = false;

  @state() private currentLang = store.customization.language;

  @state() private fFullName = '';
  @state() private fPosition = '';
  @state() private fDepartment = '';
  @state() private fPhone = '';
  @state() private fAdditionalPhone = '';
  @state() private fEmail = '';
  @state() private fMessenger = '';
  @state() private fBirthDate = '';
  @state() private fComment = '';
  @state() private fIsPrimary = false;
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
    if (changed.has('contact') || changed.has('defaultNew')) {
      const c = this.contact;
      if (c) {
        this.fFullName = c.fullName;
        this.fPosition = c.position || '';
        this.fDepartment = c.department || '';
        this.fPhone = c.phone || '';
        this.fAdditionalPhone = c.additionalPhone || '';
        this.fEmail = c.email || '';
        this.fMessenger = c.messenger || '';
        this.fBirthDate = c.birthDate || '';
        this.fComment = c.comment || '';
        this.fIsPrimary = Boolean(c.isPrimary);
      } else {
        this.fFullName = '';
        this.fPosition = '';
        this.fDepartment = '';
        this.fPhone = '';
        this.fAdditionalPhone = '';
        this.fEmail = '';
        this.fMessenger = '';
        this.fBirthDate = '';
        this.fComment = '';
        this.fIsPrimary = this.defaultNew;
      }
      this.formError = '';
    }
  }

  private handleSave() {
    const t = getTranslation(this.currentLang);
    const fullName = this.fFullName.trim();
    if (!fullName) {
      this.formError = t.contactPersons.requiredError;
      return;
    }

    const record: CounterpartyContact = {
      id: this.contact?.id || `cnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fullName,
      position: this.fPosition.trim() || undefined,
      department: this.fDepartment.trim() || undefined,
      phone: this.fPhone.trim() || undefined,
      additionalPhone: this.fAdditionalPhone.trim() || undefined,
      email: this.fEmail.trim() || undefined,
      messenger: this.fMessenger.trim() || undefined,
      birthDate: this.fBirthDate.trim() || undefined,
      comment: this.fComment.trim() || undefined,
      isPrimary: this.fIsPrimary,
    };

    this.dispatchEvent(
      new CustomEvent<ContactFormEventDetail>('contact-save', {
        detail: { contact: record },
        bubbles: true,
        composed: true,
      })
    );
  }

  private handleCancel() {
    this.dispatchEvent(
      new CustomEvent('contact-cancel', {
        bubbles: true,
        composed: true,
      })
    );
  }

  render() {
    const t = getTranslation(this.currentLang);

    return html`
      <div class="editor-panel ${this.compact ? 'is-compact' : ''}">
        <div class="editor-title">
          ${iconUser(15)}
          <span>${this.contact ? t.contactPersons.editTitle : t.contactPersons.newTitle}</span>
        </div>

        <app-form-grid>
          <div class="col-span-2">
            <app-input
              label="${t.contactPersons.fullNameLabel}"
              placeholder="${t.contactPersons.fullNamePlaceholder}"
              .value="${this.fFullName}"
              required
              @input="${(e: CustomEvent<{ value: string }>) => {
                this.fFullName = eventValue(e);
                this.formError = '';
              }}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.contactPersons.positionLabel}"
              placeholder="${t.contactPersons.positionPlaceholder}"
              .value="${this.fPosition}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fPosition = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.contactPersons.departmentLabel}"
              placeholder="${t.contactPersons.departmentPlaceholder}"
              .value="${this.fDepartment}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fDepartment = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.contactPersons.phoneLabel}"
              placeholder="${t.contactPersons.phonePlaceholder}"
              .value="${this.fPhone}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fPhone = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.contactPersons.additionalPhoneLabel}"
              placeholder="${t.contactPersons.additionalPhonePlaceholder}"
              .value="${this.fAdditionalPhone}"
              @input="${(e: CustomEvent<{ value: string }>) =>
                (this.fAdditionalPhone = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.contactPersons.emailLabel}"
              type="email"
              placeholder="${t.contactPersons.emailPlaceholder}"
              .value="${this.fEmail}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fEmail = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.contactPersons.messengerLabel}"
              placeholder="${t.contactPersons.messengerPlaceholder}"
              .value="${this.fMessenger}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fMessenger = eventValue(e))}"
            ></app-input>
          </div>

          <div>
            <app-input
              label="${t.contactPersons.birthDateLabel}"
              type="date"
              .value="${this.fBirthDate}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fBirthDate = eventValue(e))}"
            ></app-input>
          </div>

          <div class="col-span-2">
            <app-input
              label="${t.contactPersons.commentLabel}"
              placeholder="${t.contactPersons.commentPlaceholder}"
              .value="${this.fComment}"
              @input="${(e: CustomEvent<{ value: string }>) => (this.fComment = eventValue(e))}"
            ></app-input>
          </div>
        </app-form-grid>

        ${this.formError ? html`<div class="editor-error">${this.formError}</div>` : ''}

        <div class="editor-footer">
          <app-checkbox
            label="${t.contactPersons.isPrimaryLabel}"
            .checked="${this.fIsPrimary}"
            @change="${(e: CustomEvent<{ checked: boolean }>) =>
              (this.fIsPrimary = Boolean(e.detail?.checked))}"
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
    'app-contact-form': AppContactForm;
  }
}
