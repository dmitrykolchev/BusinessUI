import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { CounterpartyContact } from '../../../types';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { iconPlus, iconUsers } from '../icons';
import type { ContactCardEventDetail } from '../app-contact-card/app-contact-card';
import type { ContactFormEventDetail } from '../app-contact-form/app-contact-form';
import '../app-contact-card/app-contact-card';
import '../app-contact-form/app-contact-form';
import '../app-button/app-button';
import '../app-confirm-dialog/app-confirm-dialog';
import '../app-empty-state/app-empty-state';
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
  @state() private editorContact: CounterpartyContact | null = null;
  @state() private defaultNewForAdd = false;
  @state() private deletingContact: CounterpartyContact | null = null;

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
    this.editorContact = null;
    this.defaultNewForAdd = (this.contacts || []).length === 0;
    this.editorOpen = true;
  }

  private openEditEditor(contact: CounterpartyContact) {
    this.editorContact = contact;
    this.editorOpen = true;
  }

  private closeEditor() {
    this.editorOpen = false;
    this.editorContact = null;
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

  private handleFormSave(e: CustomEvent<ContactFormEventDetail>) {
    const record = e.detail.contact;
    const editingId = this.editorContact?.id || null;

    const current = [...(this.contacts || [])];
    let updated: CounterpartyContact[];

    if (editingId) {
      updated = current.map((item) => {
        if (item.id === editingId) return record;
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
    if (this.editorContact?.id === id) {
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

        ${this.editorOpen ? this.renderEditor() : ''}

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

  private renderEditor() {
    return html`
      <app-contact-form
        .contact="${this.editorContact}"
        ?compact="${this.compact}"
        .defaultNew="${this.defaultNewForAdd}"
        @contact-save="${(e: CustomEvent<ContactFormEventDetail>) => this.handleFormSave(e)}"
        @contact-cancel="${() => this.closeEditor()}"
      ></app-contact-form>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-counterparty-contacts': AppCounterpartyContacts;
  }
}
