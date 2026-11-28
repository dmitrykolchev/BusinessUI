import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { CounterpartyContact } from '../../../types';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { eventValue } from '../event-value';
import { iconPlus, iconUser, iconUsers } from '../icons';
import type { ContactCardEventDetail } from '../app-contact-card/app-contact-card';
import '../app-contact-card/app-contact-card';
import '../app-avatar/app-avatar';
import '../app-badge/app-badge';
import '../app-button/app-button';
import '../app-checkbox/app-checkbox';
import '../app-confirm-dialog/app-confirm-dialog';
import '../app-empty-state/app-empty-state';
import '../app-form-grid/app-form-grid';
import '../app-input/app-input';
import styles from './app-counterparty-contacts.css';

// detail of the `contacts-change` event (named event-detail interface, AGENTS.md §6)
export interface CounterpartyContactsChangeDetail {
  contacts: CounterpartyContact[];
}

/**
 * Multi-person counterparty contacts viewer and inline manager.
 * Allows adding, editing, deleting, copying, and setting primary contact persons
 * along with their personal details (full name, role, department, birth date)
 * and contact channels (phones, email, messenger, notes).
 */
@customElement('app-counterparty-contacts')
export class AppCounterpartyContacts extends LitElement {
  @property({ type: Array, attribute: false }) contacts: CounterpartyContact[] = [];
  @property({ type: Boolean }) editable: boolean = false;
  @property({ type: Boolean }) compact: boolean = false;
  @property({ type: Boolean, attribute: 'hide-header' }) hideHeader: boolean = false;
  @property({ type: String }) heading: string = '';

  @state() private currentLang = store.customization.language;
  @state() private editorOpen = false;
  @state() private editingId: string | null = null;
  @state() private deletingContact: CounterpartyContact | null = null;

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

  public openAddEditor() {
    this.editingId = null;
    this.fFullName = '';
    this.fPosition = '';
    this.fDepartment = '';
    this.fPhone = '';
    this.fAdditionalPhone = '';
    this.fEmail = '';
    this.fMessenger = '';
    this.fBirthDate = '';
    this.fComment = '';
    this.fIsPrimary = (this.contacts || []).length === 0;
    this.formError = '';
    this.editorOpen = true;
  }

  private openEditEditor(contact: CounterpartyContact) {
    this.editingId = contact.id;
    this.fFullName = contact.fullName;
    this.fPosition = contact.position || '';
    this.fDepartment = contact.department || '';
    this.fPhone = contact.phone || '';
    this.fAdditionalPhone = contact.additionalPhone || '';
    this.fEmail = contact.email || '';
    this.fMessenger = contact.messenger || '';
    this.fBirthDate = contact.birthDate || '';
    this.fComment = contact.comment || '';
    this.fIsPrimary = Boolean(contact.isPrimary);
    this.formError = '';
    this.editorOpen = true;
  }

  private closeEditor() {
    this.editorOpen = false;
    this.editingId = null;
    this.formError = '';
  }

  private emitContacts(nextContacts: CounterpartyContact[]) {
    this.dispatchEvent(
      new CustomEvent<CounterpartyContactsChangeDetail>('contacts-change', {
        detail: { contacts: nextContacts },
        bubbles: true,
        composed: true,
      })
    );
  }

  private handleSaveContact() {
    const t = getTranslation(this.currentLang);
    const fullName = this.fFullName.trim();
    if (!fullName) {
      this.formError = t.contactPersons.requiredError;
      return;
    }

    const record: CounterpartyContact = {
      id: this.editingId || `cnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

    const current = [...(this.contacts || [])];
    let updated: CounterpartyContact[];

    if (this.editingId) {
      updated = current.map((item) => {
        if (item.id === this.editingId) return record;
        return record.isPrimary ? { ...item, isPrimary: false } : item;
      });
    } else {
      const normalized = record.isPrimary
        ? current.map((item) => ({ ...item, isPrimary: false }))
        : current;
      updated = [...normalized, record];
    }

    if (updated.length > 0 && !updated.some((c) => c.isPrimary)) {
      updated[0] = { ...updated[0], isPrimary: true };
    }

    this.closeEditor();
    this.emitContacts(updated);
  }

  private handleSetPrimary(id: string) {
    const updated = (this.contacts || []).map((item) => ({
      ...item,
      isPrimary: item.id === id,
    }));
    this.emitContacts(updated);
  }

  private requestDelete(contact: CounterpartyContact) {
    // Deletion is destructive: the confirm dialog is mandatory, there is no opt-out.
    this.deletingContact = contact;
  }

  private performDelete(id: string) {
    const filtered = (this.contacts || []).filter((item) => item.id !== id);
    if (filtered.length > 0 && !filtered.some((c) => c.isPrimary)) {
      filtered[0] = { ...filtered[0], isPrimary: true };
    }
    if (this.editingId === id) {
      this.closeEditor();
    }
    this.emitContacts(filtered);
  }

  private getSortedContacts(): CounterpartyContact[] {
    const list = [...(this.contacts || [])];
    list.sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)));
    return list;
  }

  render() {
    const t = getTranslation(this.currentLang);
    const allContacts = this.contacts || [];
    const sorted = this.getSortedContacts();

    return html`
      <div class="contacts-root ${this.compact ? 'is-compact' : ''}">
        ${!this.hideHeader
          ? html`
              <div class="contacts-header">
                <div class="contacts-title-row">
                  <span class="contacts-title-icon">${iconUsers(16)}</span>
                  <span>${this.heading || t.contactPersons.title}</span>
                  <span class="contacts-count">(${allContacts.length})</span>
                </div>
                ${this.editable && !this.editorOpen
                  ? html`
                      <app-button size="sm" variant="secondary" @click="${() => this.openAddEditor()}">
                        <span slot="start">${iconPlus(14)}</span>
                        <span>${t.contactPersons.addButton}</span>
                      </app-button>
                    `
                  : ''}
              </div>
            `
          : ''}

        ${this.editorOpen ? this.renderEditor(t) : ''}

        ${sorted.length === 0 && !this.editorOpen
          ? html`
              <app-empty-state
                compact
                caption="${t.contactPersons.empty}"
                description="${this.compact ? '' : t.contactPersons.emptyHint}"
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
                        <span>${t.contactPersons.addButton}</span>
                      </app-button>
                    `
                  : ''}
              </app-empty-state>
            `
          : sorted.length > 0
            ? html`
                <div class="contacts-grid">
                  ${sorted.map((contact) => this.renderContactCard(contact))}
                </div>
              `
            : ''}
      </div>

      <app-confirm-dialog
        .open="${Boolean(this.deletingContact)}"
        size="sm"
        caption="${t.contactPersons.deleteConfirmTitle}"
        action="${t.contactPersons.deleteConfirmAction(this.deletingContact?.fullName || '')}"
        result="${t.contactPersons.deleteConfirmResult}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.deletingContact = null)}"
        @confirm="${() => {
          if (this.deletingContact) {
            const id = this.deletingContact.id;
            this.deletingContact = null;
            this.performDelete(id);
          }
        }}"
      ></app-confirm-dialog>
    `;
  }

  private renderContactCard(contact: CounterpartyContact) {
    return html`
      <app-contact-card
        .contact="${contact}"
        ?editable="${this.editable}"
        ?compact="${this.compact}"
        @set-primary="${(e: CustomEvent<ContactCardEventDetail>) => this.handleSetPrimary(e.detail.contact.id)}"
        @edit-contact="${(e: CustomEvent<ContactCardEventDetail>) => this.openEditEditor(e.detail.contact)}"
        @delete-contact="${(e: CustomEvent<ContactCardEventDetail>) => this.requestDelete(e.detail.contact)}"
      ></app-contact-card>
    `;
  }

  private renderEditor(t: ReturnType<typeof getTranslation>) {
    return html`
      <div class="editor-panel">
        <div class="editor-title">
          ${iconUser(15)}
          <span>${this.editingId ? t.contactPersons.editTitle : t.contactPersons.newTitle}</span>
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
            <app-button size="sm" variant="ghost" @click="${() => this.closeEditor()}">
              ${t.common.cancel}
            </app-button>
            <app-button size="sm" variant="primary" @click="${() => this.handleSaveContact()}">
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
    'app-counterparty-contacts': AppCounterpartyContacts;
  }
}
