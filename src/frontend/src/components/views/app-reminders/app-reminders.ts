import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import {
  Reminder,
  ReminderEntityType,
  ReminderPriority,
  ReminderStatus,
} from '../../../types';
import { getTranslation } from '../../../i18n';
import baseStyles from '../../../styles/base.css';
import styles from './app-reminders.css';
import { eventValue } from '../../common/event-value';
import type { FilterDef } from '../../common/app-filter-bar/app-filter-bar';
import { iconBell, iconDatabase, iconFilter, iconPlus } from '../../common/icons';
import '../../common/app-page-header/app-page-header';
import '../../common/app-kpi-strip/app-kpi-strip';
import '../../dashboard/app-metric-card/app-metric-card';
import '../../common/app-filter-bar/app-filter-bar';
import '../../common/app-segmented-switch/app-segmented-switch';
import '../../common/app-toggle-button/app-toggle-button';
import '../../common/app-button/app-button';
import '../../common/app-reminder-card/app-reminder-card';
import '../../common/app-empty-state/app-empty-state';
import '../../common/app-cards-table/app-cards-table';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-reminder-form/app-reminder-form';

type ReminderScopeTab = 'all' | 'overdue' | 'today' | 'recurring' | 'completed';

const ENTITY_FILTER_TYPES: ReminderEntityType[] = [
  'company',
  'counterparty',
  'contact',
  'contract',
  'employee',
  'project',
  'task',
  'document',
  'none',
];

@customElement('app-reminders')
export class AppReminders extends LitElement {
  @state() private currentLang = store.customization.language;
  @state() private reminders: Reminder[] = store.reminders;
  @state() private pageSize = store.customization.cardGridPageSize;
  @state() private currentPage = store.activePage;

  @state() private scopeTab: ReminderScopeTab = 'all';
  @state() private localSearch = '';
  @state() private filterVisible: boolean = false;
  @state() private statusFilter = 'all';
  @state() private entityTypeFilter = 'all';
  @state() private priorityFilter = 'all';

  @state() private formOpen = false;
  @state() private editingReminder: Reminder | null = null;
  @state() private deleteTarget: Reminder | null = null;

  private unsubscribe?: () => void;

  static styles = [baseStyles, styles];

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
    this.currentLang = store.customization.language;
    this.reminders = store.reminders.filter((r) => store.can('workspace:reminder:view', r.ownerId));
    this.pageSize = store.customization.cardGridPageSize;
    this.currentPage = store.activePage;
    this.scopeTab = (store.viewModeFor('reminders') as ReminderScopeTab) ?? 'all';
  }

  private openRecurrenceDirectory() {
    store.openDirectory('recurrence_templates');
  }

  render() {
    const t = getTranslation(this.currentLang);

    const overdueCount = this.reminders.filter((r) => store.isReminderOverdue(r)).length;
    const dueCount = this.reminders.filter(
      (r) =>
        (r.status === 'active' || r.status === 'snoozed') &&
        (store.isReminderOverdue(r) || store.isReminderDueToday(r))
    ).length;
    const recurringCount = this.reminders.filter(
      (r) => r.recurrence.enabled && r.status !== 'completed' && r.status !== 'cancelled'
    ).length;
    const activeRulesTotal = this.reminders
      .filter((r) => r.status === 'active' || r.status === 'snoozed')
      .reduce((sum, r) => sum + r.notifications.rules.filter((rule) => rule.enabled).length, 0);

    const filtered = this.reminders
      .filter((rem) => {
        if (this.scopeTab === 'overdue' && !store.isReminderOverdue(rem)) return false;
        if (this.scopeTab === 'today' && !store.isReminderDueToday(rem)) return false;
        if (this.scopeTab === 'recurring' && !rem.recurrence.enabled) return false;
        if (this.scopeTab === 'completed' && rem.status !== 'completed' && rem.status !== 'cancelled') return false;

        if (this.statusFilter !== 'all' && rem.status !== this.statusFilter) return false;
        if (this.entityTypeFilter !== 'all' && rem.entityType !== this.entityTypeFilter) return false;
        if (this.priorityFilter !== 'all' && rem.priority !== this.priorityFilter) return false;

        if (this.localSearch.trim()) {
          const q = this.localSearch.trim().toLowerCase();
          const info = store.getReminderEntityInfo(rem.entityType, rem.entityId);
          const matchTitle = rem.title.toLowerCase().includes(q);
          const matchDesc = (rem.description || '').toLowerCase().includes(q);
          const matchEntity = info.label.toLowerCase().includes(q) || (info.subtitle || '').toLowerCase().includes(q);
          const matchTag = rem.tags.some((tag) => tag.toLowerCase().includes(q));
          if (!matchTitle && !matchDesc && !matchEntity && !matchTag) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aDone = a.status === 'completed' || a.status === 'cancelled' ? 1 : 0;
        const bDone = b.status === 'completed' || b.status === 'cancelled' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return store.getEffectiveReminderDueAt(a).localeCompare(store.getEffectiveReminderDueAt(b));
      });

    const scopeOptions = [
      { value: 'all', label: t.viewTexts.reminders.scopeAll },
      { value: 'overdue', label: `${t.viewTexts.reminders.scopeOverdue}${overdueCount > 0 ? ` (${overdueCount})` : ''}` },
      { value: 'today', label: t.viewTexts.reminders.scopeToday },
      { value: 'recurring', label: t.viewTexts.reminders.scopeRecurring },
      { value: 'completed', label: t.viewTexts.reminders.scopeCompleted },
    ];

    const filters: FilterDef[] = [
      {
        key: 'status',
        options: [
          { value: 'all', label: t.viewTexts.reminders.filterAllStatuses },
          ...(['active', 'snoozed', 'paused', 'completed', 'cancelled'] as ReminderStatus[]).map((s) => ({
            value: s,
            label: t.reminders.statuses[s],
          })),
        ],
      },
      {
        key: 'entityType',
        options: [
          { value: 'all', label: t.viewTexts.reminders.filterAllEntities },
          ...ENTITY_FILTER_TYPES.map((et) => ({
            value: et,
            label: t.entityTypes[et],
          })),
        ],
      },
      {
        key: 'priority',
        options: [
          { value: 'all', label: t.viewTexts.reminders.filterAllPriorities },
          ...(['urgent', 'high', 'medium', 'low'] as ReminderPriority[]).map((p) => ({
            value: p,
            label: t.priority[p],
          })),
        ],
      },
    ];

    const canViewDirectories = store.can('system:directory:view');
    const canCreate = store.can('workspace:reminder:create');

    return html`
      <app-page-header
        caption="${t.navigation.reminders}"
        subtitle="${t.viewTexts.pageSubtitles.reminders}"
      >
        <span slot="icon">${iconBell(28)}</span>
        <div slot="actions" class="header-actions">
          ${canViewDirectories
            ? html`
                <app-button variant="outline" size="md" @click="${() => this.openRecurrenceDirectory()}">
                  <span slot="start">${iconDatabase(16)}</span>
                  <span>${t.viewTexts.reminders.templatesDirectoryBtn}</span>
                </app-button>
              `
            : ''}
          ${canCreate
            ? html`
                <app-button
                  variant="primary"
                  size="md"
                  @click="${() => {
                    this.editingReminder = null;
                    this.formOpen = true;
                  }}"
                >
                  <span slot="start">${iconPlus(16)}</span>
                  <span>${t.viewTexts.reminders.newButton}</span>
                </app-button>
              `
            : ''}
        </div>
      </app-page-header>

      <app-kpi-strip columns="4">
        <app-metric-card
          size="compact"
          label="${t.viewTexts.reminders.kpiTotal}"
          value="${String(this.reminders.length)}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${t.viewTexts.reminders.kpiDueOverdue}"
          value="${String(dueCount)}"
          valueColor="${dueCount > 0 ? '#ef4444' : ''}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${t.viewTexts.reminders.kpiRecurring}"
          value="${String(recurringCount)}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${t.viewTexts.reminders.kpiNotificationRules}"
          value="${String(activeRulesTotal)}"
        ></app-metric-card>
      </app-kpi-strip>

      <!-- Canonical skeleton order: page header, KPI strip, display-mode switcher with the filter
           toggle, filter bar, data representation -->
      <div class="mode-row">
        <app-segmented-switch
          size="sm"
          .value="${this.scopeTab}"
          .options="${scopeOptions}"
          @change="${(e: Event) => {
            store.setActivePage(1, false);
            store.setViewMode('reminders', eventValue(e) as ReminderScopeTab);
          }}"
        ></app-segmented-switch>

        <app-toggle-button
          size="sm"
          .pressed="${this.filterVisible}"
          @change="${(e: CustomEvent<{ pressed: boolean }>) => (this.filterVisible = e.detail.pressed)}"
        >
          <span slot="start">${iconFilter(14)}</span>
          <span>${t.common.filterToggle}</span>
        </app-toggle-button>
      </div>

      ${this.filterVisible
        ? html`<app-filter-bar
            style="--filter-search-min: 280px; --filter-search-max: 280px;"
            placeholder="${t.viewTexts.reminders.searchPlaceholder}"
            .searchValue="${this.localSearch}"
            show-reset
            .filters="${filters}"
            .values="${{
              status: this.statusFilter,
              entityType: this.entityTypeFilter,
              priority: this.priorityFilter,
            }}"
            @search-change="${(e: Event) => {
              this.localSearch = eventValue(e);
              store.setActivePage(1, false);
            }}"
            @filter-change="${(e: CustomEvent<{ key: string; value: string }>) => {
              const { key, value } = e.detail;
              if (key === 'status') this.statusFilter = value;
              else if (key === 'entityType') this.entityTypeFilter = value;
              else if (key === 'priority') this.priorityFilter = value;
              store.setActivePage(1, false);
            }}"
            @reset="${() => {
              this.localSearch = '';
              this.statusFilter = 'all';
              this.entityTypeFilter = 'all';
              this.priorityFilter = 'all';
              this.scopeTab = 'all';
              store.setActivePage(1, false);
            }}"
          ></app-filter-bar>`
        : ''}

      ${filtered.length === 0
        ? html`
            <app-empty-state
              caption="${t.viewTexts.reminders.emptyTitle}"
              subtitle="${t.viewTexts.reminders.emptySubtitle}"
            ></app-empty-state>
          `
        : html`
            <app-cards-table
              .rows="${filtered}"
              .cardRender="${(row: Record<string, unknown>) => {
                const rem = row as unknown as Reminder;
                return html`
                  <app-reminder-card
                    detail="full"
                    .reminder="${rem}"
                    @edit-reminder="${() => {
                      this.editingReminder = rem;
                      this.formOpen = true;
                    }}"
                    @delete-reminder="${() => (this.deleteTarget = rem)}"
                  ></app-reminder-card>
                `;
              }}"
              .cardClass="${(row: Record<string, unknown>) => {
                const rem = row as unknown as Reminder;
                return rem.status === 'completed' || rem.status === 'cancelled' ? 'is-dimmed' : '';
              }}"
              page-size="${this.pageSize}"
              page="${this.currentPage}"
              locale="${t.common.locale}"
              wide-collapse
              @page-change="${(e: CustomEvent<{ page: number }>) => {
                this.currentPage = e.detail.page;
                store.setActivePage(e.detail.page, true);
              }}"
              @page-size-change="${(e: CustomEvent<{ pageSize: number }>) => {
                this.currentPage = 1;
                store.setActivePage(1, false);
                store.setCardGridPageSize(e.detail.pageSize);
              }}"
            ></app-cards-table>
          `}

      <app-reminder-form
        ?open="${this.formOpen}"
        .reminder="${this.editingReminder}"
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
