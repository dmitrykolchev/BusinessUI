import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { Reminder, ReminderEntityType } from '../../../types';
import { getTranslation } from '../../../i18n';
import styles from './app-entity-reminders.css';
import { iconBell, iconPlus } from '../icons';
import '../app-section-card/app-section-card';
import '../app-button/app-button';
import '../app-reminder-card/app-reminder-card';
import '../app-empty-state/app-empty-state';
import '../app-confirm-dialog/app-confirm-dialog';
import '../app-reminder-form/app-reminder-form';

@customElement('app-entity-reminders')
export class AppEntityReminders extends LitElement {
  @property({ type: String, attribute: 'entity-type' }) entityType: ReminderEntityType = 'project';
  @property({ type: String, attribute: 'entity-id' }) entityId: string = '';
  /** number of card columns in the list; 2 is used where the section spans the full page width */
  @property({ type: Number }) columns: number = 1;

  @state() private currentLang = store.customization.language;
  @state() private reminders: Reminder[] = [];
  @state() private formOpen = false;
  @state() private editingReminder: Reminder | null = null;
  @state() private deleteTarget: Reminder | null = null;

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

  protected willUpdate(changed: Map<PropertyKey, unknown>) {
    if (changed.has('entityType') || changed.has('entityId')) {
      this.reminders = store
        .getRemindersForEntity(this.entityType, this.entityId)
        .filter((r) => store.can('workspace:reminder:view', r.ownerId));
    }
  }

  private syncState() {
    this.currentLang = store.customization.language;
    this.reminders = store
      .getRemindersForEntity(this.entityType, this.entityId)
      .filter((r) => store.can('workspace:reminder:view', r.ownerId));
  }

  private openCreateModal() {
    if (!store.can('workspace:reminder:create')) return;
    this.editingReminder = null;
    this.formOpen = true;
  }

  private openEditModal(rem: Reminder) {
    this.editingReminder = rem;
    this.formOpen = true;
  }

  render() {
    const t = getTranslation(this.currentLang);
    const activeCount = this.reminders.filter((r) => r.status === 'active' || r.status === 'snoozed').length;
    const canCreate = store.can('workspace:reminder:create');
    const canViewList = store.canView('reminders');

    return html`
      <app-section-card
        caption="${t.navigation.reminders}"
        subtitle="${this.reminders.length > 0 ? `${activeCount} / ${this.reminders.length}` : ''}"
      >
        <div slot="actions" class="header-actions">
          ${canViewList
            ? html`
                <app-button size="sm" variant="outline" @click="${() => store.setActiveView('reminders')}">
                  <span slot="start">${iconBell(14)}</span>
                  <span>${t.common.all}</span>
                </app-button>
              `
            : ''}
          ${canCreate
            ? html`
                <app-button size="sm" variant="primary" @click="${() => this.openCreateModal()}">
                  <span slot="start">${iconPlus(14)}</span>
                  <span>${t.reminders.actionAddForEntity}</span>
                </app-button>
              `
            : ''}
        </div>

        ${this.reminders.length === 0
          ? html`
              <app-empty-state
                compact
                caption="${t.reminders.emptyEntityReminders}"
              ></app-empty-state>
            `
          : html`
              <div class="reminder-list ${this.columns > 1 ? 'is-grid' : ''}" style="${this.columns > 1 ? `grid-template-columns: repeat(${this.columns}, minmax(0, 1fr));` : ''}">
                ${this.reminders.map(
                  (rem) => html`
                    <app-reminder-card
                      compact
                      framed
                      hide-entity
                      .reminder="${rem}"
                      @edit-reminder="${() => this.openEditModal(rem)}"
                      @delete-reminder="${() => (this.deleteTarget = rem)}"
                    ></app-reminder-card>
                  `
                )}
              </div>
            `}
      </app-section-card>

      <app-reminder-form
        ?open="${this.formOpen}"
        .reminder="${this.editingReminder}"
        preset-entity-type="${this.entityType}"
        preset-entity-id="${this.entityId}"
        @close="${() => {
          this.formOpen = false;
          this.editingReminder = null;
        }}"
      ></app-reminder-form>

      <app-confirm-dialog
        ?open="${Boolean(this.deleteTarget)}"
        variant="danger"
        caption="${t.viewTexts.confirmDialogs.reminderDelete.title}"
        action="${this.deleteTarget ? t.viewTexts.confirmDialogs.reminderDelete.action(this.deleteTarget.title) : ''}"
        result="${t.viewTexts.confirmDialogs.reminderDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.deleteTarget = null)}"
        @confirm="${() => {
          if (this.deleteTarget) {
            store.deleteReminder(this.deleteTarget.id);
            this.deleteTarget = null;
          }
        }}"
      ></app-confirm-dialog>
    `;
  }
}
