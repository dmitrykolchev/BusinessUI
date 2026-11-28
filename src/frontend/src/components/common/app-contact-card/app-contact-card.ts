import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { CounterpartyContact, CounterpartyStatus, CounterpartyType } from '../../../types';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { iconCheck, iconChevronRight, iconCopy, iconEdit, iconTrash } from '../icons';
import '../app-avatar/app-avatar';
import '../app-badge/app-badge';
import '../app-button/app-button';
import '../app-status-chip/app-status-chip';
import '../app-entity-emblem/app-entity-emblem';
import '../app-card-footer/app-card-footer';
import styles from './app-contact-card.css';

// detail of the card action events (named event-detail interface, AGENTS.md §6)
export interface ContactCardEventDetail {
  contact: CounterpartyContact;
}

/** joined counterparty context for the directory mode: the contact record alone carries no
   counterparty link, so the consumer passes the row's counterparty fields */
export interface ContactCardCounterpartyContext {
  counterpartyId: string;
  counterpartyName: string;
  counterpartyCity?: string;
  counterpartyType: CounterpartyType;
  counterpartyStatus: CounterpartyStatus;
  isLegacyFallback?: boolean;
}

/**
 * Canonical contact person card: avatar, name, primary badge, role line, communication
 * channels (phones, email, messenger, birth date) and an optional comment. Copy-to-clipboard
 * is handled inside the card; the editing actions (set primary / edit / delete) are delegated
 * to the consumer through set-primary / edit-contact / delete-contact events. Used by
 * app-counterparty-contacts (counterparty detail page and the counterparty form modal).
 * The directory mode (withCounterparty + .counterparty context, the /contacts page) adds the
 * counterparty type chip, the entity link bar to the counterparty and a footer with the
 * counterparty status chip; actions move from the head into that footer.
 */
@customElement('app-contact-card')
export class AppContactCard extends LitElement {
  @property({ type: Object, attribute: false }) contact: CounterpartyContact | null = null;
  @property({ type: Boolean }) editable: boolean = false;
  @property({ type: Boolean }) compact: boolean = false;
  /** render the counterparty context blocks (type chip, entity bar, status footer) */
  @property({ type: Boolean, attribute: 'with-counterparty' }) withCounterparty: boolean = false;
  @property({ type: Object, attribute: false }) counterparty: ContactCardCounterpartyContext | null = null;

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

  private emitAction(name: string, contact: CounterpartyContact) {
    this.dispatchEvent(
      new CustomEvent<ContactCardEventDetail>(name, {
        detail: { contact },
        bubbles: true,
        composed: true,
      })
    );
  }

  private async copyContact(contact: CounterpartyContact) {
    const t = getTranslation(this.currentLang);
    const lines = [
      `${t.contactPersons.fullNameLabel}: ${contact.fullName}`,
      contact.position ? `${t.contactPersons.positionLabel}: ${contact.position}` : '',
      contact.department ? `${t.contactPersons.departmentLabel}: ${contact.department}` : '',
      contact.phone ? `${t.contactPersons.phoneLabel}: ${contact.phone}` : '',
      contact.additionalPhone ? `${t.contactPersons.additionalPhoneLabel}: ${contact.additionalPhone}` : '',
      contact.email ? `${t.contactPersons.emailLabel}: ${contact.email}` : '',
      contact.messenger ? `${t.contactPersons.messengerLabel}: ${contact.messenger}` : '',
      contact.birthDate ? `${t.contactPersons.birthDateLabel}: ${contact.birthDate}` : '',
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

  private getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  private formatBirthDate(dateStr: string, locale: string): string {
    if (!dateStr) return '';
    const parsed = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString(locale);
  }

  render() {
    const contact = this.contact;
    if (!contact) return html``;

    const t = getTranslation(this.currentLang);
    const isCopied = this.copied;
    const roleParts = [contact.position, contact.department].filter(Boolean);
    const cp = this.counterparty;
    const canViewCp = store.can('crm:counterparty:view');
    const canManage = store.can('crm:counterparty:edit');

    const copyButton = html`
      <app-button
        size="sm"
        variant="icon"
        class="${isCopied ? 'copy-success' : ''}"
        title="${isCopied ? t.contactPersons.copied : t.contactPersons.copyContact}"
        @click="${() => this.copyContact(contact)}"
      >
        <span slot="start">${isCopied ? iconCheck(14) : iconCopy(14)}</span>
      </app-button>
    `;
    const setPrimaryButton = html`
      <app-button
        size="sm"
        variant="icon"
        title="${t.contactPersons.setPrimary}"
        @click="${() => this.emitAction('set-primary', contact)}"
      >
        <span slot="start">${iconCheck(14)}</span>
      </app-button>
    `;
    const editButton = html`
      <app-button
        size="sm"
        variant="icon"
        title="${t.common.edit}"
        @click="${() => this.emitAction('edit-contact', contact)}"
      >
        <span slot="start">${iconEdit(14)}</span>
      </app-button>
    `;
    const deleteButton = html`
      <app-button
        size="sm"
        variant="icon"
        action="delete"
        title="${t.common.delete}"
        @click="${() => this.emitAction('delete-contact', contact)}"
      >
        <span slot="start">${iconTrash(14)}</span>
      </app-button>
    `;

    const showActions = this.withCounterparty ? canManage : this.editable;

    return html`
      <article class="contact-card ${contact.isPrimary ? 'is-primary' : ''}">
        <div class="contact-head">
          <div class="contact-identity">
            <app-avatar
              size="md"
              initials="${this.getInitials(contact.fullName)}"
              title="${contact.fullName}"
            ></app-avatar>

            <div class="contact-heading">
              <div class="contact-name-row">
                <span class="contact-name">${contact.fullName}</span>
                ${contact.isPrimary
                  ? html`
                      <app-badge variant="success" appearance="soft" size="sm">
                        ${t.contactPersons.primaryBadge}
                      </app-badge>
                    `
                  : ''}
              </div>
              ${roleParts.length > 0
                ? html`<div class="contact-role">${roleParts.join(' · ')}</div>`
                : ''}
            </div>
          </div>

          <div class="contact-actions">
            ${this.withCounterparty && cp
              ? html`
                  <app-status-chip
                    domain="counterpartyType"
                    status="${cp.counterpartyType}"
                    appearance="soft"
                    size="sm"
                  ></app-status-chip>
                `
              : ''}
          </div>
        </div>

        ${this.withCounterparty && cp
          ? html`
              <div class="cp-entity-bar">
                <button
                  type="button"
                  class="cp-entity-btn"
                  ?disabled="${!canViewCp}"
                  title="${canViewCp ? t.viewTexts.contacts.openCounterparty : ''}"
                  @click="${() => canViewCp && store.openCounterpartyDetail(cp.counterpartyId)}"
                >
                  <app-entity-emblem entity="counterparty" size="xs"></app-entity-emblem>
                  <span class="cp-entity-col">
                    <span class="cp-entity-type">${t.entityTypes.counterparty}</span>
                    <span class="cp-entity-name">
                      ${cp.counterpartyName}${cp.counterpartyCity ? ` · ${cp.counterpartyCity}` : ''}
                    </span>
                  </span>
                </button>
                ${canViewCp
                  ? html`
                      <app-button
                        size="sm"
                        variant="icon"
                        title="${t.viewTexts.contacts.openCounterparty}"
                        @click="${() => store.openCounterpartyDetail(cp.counterpartyId)}"
                      >
                        <span slot="start">${iconChevronRight(14)}</span>
                      </app-button>
                    `
                  : ''}
              </div>
            `
          : ''}

        <div class="details-grid">
          ${contact.phone
            ? html`
                <div class="detail-field">
                  <span class="detail-label">${t.contactPersons.phoneLabel}</span>
                  <span class="detail-value mono">${contact.phone}</span>
                </div>
              `
            : ''}

          ${contact.additionalPhone
            ? html`
                <div class="detail-field">
                  <span class="detail-label">${t.contactPersons.additionalPhoneLabel}</span>
                  <span class="detail-value mono">${contact.additionalPhone}</span>
                </div>
              `
            : ''}

          ${contact.email
            ? html`
                <div class="detail-field">
                  <span class="detail-label">${t.contactPersons.emailLabel}</span>
                  <span class="detail-value">
                    <a class="contact-link" href="mailto:${contact.email}">${contact.email}</a>
                  </span>
                </div>
              `
            : ''}

          ${contact.messenger
            ? html`
                <div class="detail-field">
                  <span class="detail-label">${t.contactPersons.messengerLabel}</span>
                  <span class="detail-value">${contact.messenger}</span>
                </div>
              `
            : ''}

          ${contact.birthDate
            ? html`
                <div class="detail-field">
                  <span class="detail-label">${t.contactPersons.birthDateLabel}</span>
                  <span class="detail-value mono">${this.formatBirthDate(contact.birthDate, t.common.locale)}</span>
                </div>
              `
            : ''}
        </div>

        ${contact.comment ? html`<div class="contact-comment">${contact.comment}</div>` : ''}

        <app-card-footer class="footer-pin">
          ${this.withCounterparty && cp
            ? html`
                <app-status-chip
                  slot="start"
                  domain="counterparty"
                  status="${cp.counterpartyStatus}"
                  appearance="outline"
                  size="sm"
                ></app-status-chip>
              `
            : ''}
          ${showActions
            ? html`
                <span slot="end" class="footer-actions">
                  ${copyButton}
                  ${!contact.isPrimary && !(cp && cp.isLegacyFallback) ? setPrimaryButton : ''}
                  ${html`${editButton}${deleteButton}`}
                </span>
              `
            : html`<span slot="end" class="footer-actions">${copyButton}</span>`}
        </app-card-footer>
      </article>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-contact-card': AppContactCard;
  }
}
