import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { Reminder, ReminderEntityType, ReminderNotificationRule } from '../../../types';
import { getTranslation } from '../../../i18n';
import {
  formatRRuleHumanSummary,
  recurrenceToRRule,
  serializeRRule,
} from '../../../domain/rfc5545';
import {
  iconArrowUpRight,
  iconBellRing,
  iconCheck,
  iconClock,
  iconCopy,
  iconEdit,
  iconEye,
  iconPaperclip,
  iconPause,
  iconPlay,
  iconRepeat,
  iconTrash,
} from '../icons';
import type { MenuItem } from '../app-menu/app-menu';
import type { EntityEmblemKind } from '../app-entity-emblem/app-entity-emblem';
import '../app-badge/app-badge';
import '../app-status-chip/app-status-chip';
import '../app-entity-emblem/app-entity-emblem';
import '../app-tags-row/app-tags-row';
import '../app-card-footer/app-card-footer';
import '../app-button/app-button';
import '../app-dropdown-button/app-dropdown-button';
import styles from './app-reminder-card.css';

// detail of the card action events (named event-detail interface, AGENTS.md §6)
export interface ReminderCardEventDetail {
  reminder: Reminder;
}

const ENTITY_EMBLEM_MAP: Record<ReminderEntityType, EntityEmblemKind> = {
  company: 'company',
  counterparty: 'counterparty',
  contact: 'contact',
  contract: 'contract',
  employee: 'employee',
  project: 'project',
  task: 'task',
  document: 'document',
  none: 'reminder',
};

/**
 * Canonical reminder card: status/priority chips with overdue and due-today badges, title button,
 * description, entity link bar, schedule meta row (due date, recurrence template and human summary,
 * occurrence badge, owner, attachments), rrule token copy, tags, notification rule and policy chips,
 * and the footer actions (complete/advance cycle, snooze presets, pause/resume, view, test notify).
 * Store-driven actions live inside the card; edit and delete are delegated to the consumer through
 * the edit-reminder / delete-reminder events (the form modal and confirm dialog stay with the parent).
 * Used by app-reminders (the /reminders page) and app-entity-reminders (entity pages).
 */
@customElement('app-reminder-card')
export class AppReminderCard extends LitElement {
  @property({ type: Object, attribute: false }) reminder: Reminder | null = null;
  @property({ type: Boolean }) compact: boolean = false;
  /** display detail level: brief (chips + title + due + actions), expanded (adds recurrence,
      owner, attachments, entity bar, tags, notification rules), full (adds the RFC 5545 token row) */
  @property({ type: String }) detail: 'brief' | 'expanded' | 'full' = 'expanded';
  /** hide the entity link bar when the card is rendered inside the entity's own page */
  @property({ type: Boolean, attribute: 'hide-entity' }) hideEntity: boolean = false;
  /** draw the card inside a card-shell frame (bg-surface, subtle border, radius-lg, padding, shadow)
      for lists outside app-cards-table — the main /reminders view shell canon */
  @property({ type: Boolean }) framed: boolean = false;

  @state() private currentLang = store.customization.language;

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

  private handleSnoozePreset(rem: Reminder, presetId: string) {
    const now = new Date();
    const next = new Date(now.getTime());
    if (presetId === 'min15') {
      next.setMinutes(next.getMinutes() + 15);
    } else if (presetId === 'hour1') {
      next.setHours(next.getHours() + 1);
    } else if (presetId === 'hour3') {
      next.setHours(next.getHours() + 3);
    } else if (presetId === 'tomorrow9') {
      next.setDate(next.getDate() + 1);
      next.setHours(9, 0, 0, 0);
    } else if (presetId === 'nextWeek') {
      const day = next.getDay();
      const diff = day === 0 ? 1 : 8 - day;
      next.setDate(next.getDate() + diff);
      next.setHours(9, 0, 0, 0);
    }
    store.snoozeReminder(rem.id, store.formatLocalDateTime(next));
  }

  private formatRuleChip(rule: ReminderNotificationRule, t: ReturnType<typeof getTranslation>): string {
    const ch = t.reminders.channels[rule.channel];
    if (rule.offsetUnit === 'at_time' || rule.offsetValue === 0) {
      return `${ch} · ${t.reminders.leadUnits.at_time}`;
    }
    return `${ch} · ${rule.offsetValue} ${t.reminders.leadUnits[rule.offsetUnit]}`;
  }

  private async copyRRuleText(text: string, t: ReturnType<typeof getTranslation>) {
    if (!text) return;
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // Clipboard fallback notification still confirms copied text
    }
    store.addNotification('info', t.reminders.rruleCopiedToast, text);
  }

  render() {
    const rem = this.reminder;
    if (!rem) return html``;

    const t = getTranslation(this.currentLang);
    const templates = store.getRecurrenceTemplates();
    const useEnNames = t.common.locale.startsWith('en');
    // human-readable recurrence line in the card meta row: template name plus the plain-language
    // summary, canon of the editor/reminder-form summary card; separator is a typographic glyph
    const summarySep = ' — ';

    const snoozeMenuItems: MenuItem[] = [
      { id: 'min15', label: t.reminders.snoozePresets.min15 },
      { id: 'hour1', label: t.reminders.snoozePresets.hour1 },
      { id: 'hour3', label: t.reminders.snoozePresets.hour3 },
      { id: 'tomorrow9', label: t.reminders.snoozePresets.tomorrow9 },
      { id: 'nextWeek', label: t.reminders.snoozePresets.nextWeek },
    ];

    const overdue = store.isReminderOverdue(rem);
    const dueToday = store.isReminderDueToday(rem);
    const effectiveDue = store.getEffectiveReminderDueAt(rem);
    const formattedDue = store.parseLocalDateTime(effectiveDue).toLocaleString(t.common.locale, {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const entityInfo = store.getReminderEntityInfo(rem.entityType, rem.entityId);
    const isRecurring = rem.recurrence.enabled;
    const tpl = templates.find((item) => item.code === rem.recurrence.templateCode);
    const summary = isRecurring
      ? formatRRuleHumanSummary(rem.recurrence, {
          freqEvery: t.reminders.rfcFreqEvery,
          weekdaysShortMap: t.reminders.rfcWeekdaysShort,
          monthsShort: t.reminders.monthsShort,
          nthPrefix: t.reminders.nthPrefix,
          monthDayPrefix: t.reminders.monthDayPrefix,
          setPosLabel: t.reminders.setPosLabel,
        })
      : t.viewTexts.recurrenceEditor.summaryOnce;
    const tplLabel = !isRecurring
      ? t.reminders.rfcFreqs.NONE
      : rem.recurrence.templateCode !== 'CUSTOM' && tpl
      ? useEnNames && tpl.nameEn
        ? tpl.nameEn
        : tpl.name
      : summary || (rem.recurrence.freq ? t.reminders.rfcFreqs[rem.recurrence.freq] : t.reminders.rfcFreqs.NONE);
    const parsedRule = isRecurring ? recurrenceToRRule(rem.recurrence) : null;
    const rruleToken = isRecurring
      ? parsedRule
        ? serializeRRule(parsedRule, true)
        : rem.recurrence.rrule
      : '';
    const owner = store.users.find((u) => u.id === rem.ownerId);
    const enabledRules = rem.notifications.rules.filter((r) => r.enabled);
    const isDone = rem.status === 'completed' || rem.status === 'cancelled';
    const canEdit = store.can('workspace:reminder:edit', rem.ownerId);
    const canDelete = store.can('workspace:reminder:delete', rem.ownerId);
    // detail level groups: brief keeps chips/title/due/actions; expanded adds the human-readable
    // context (recurrence, owner, attachments, entity bar, tags, rules); full adds the RFC 5545 token
    const isBrief = this.detail === 'brief';
    const isFull = this.detail === 'full';

    return html`
      <div class="rem-card ${isDone ? 'is-dimmed' : ''} ${this.compact ? 'is-compact' : ''} ${this.framed ? 'is-framed' : ''}">
        <div class="rem-card-head">
          <div class="rem-chips-row">
            <app-status-chip domain="reminder" status="${rem.status}" size="sm"></app-status-chip>
            <app-status-chip domain="reminderPriority" status="${rem.priority}" size="sm"></app-status-chip>
            ${overdue
              ? html`<app-badge variant="danger" size="sm">${t.reminders.overdueLabel}</app-badge>`
              : dueToday
              ? html`<app-badge variant="warning" size="sm">${t.reminders.dueTodayLabel}</app-badge>`
              : ''}
          </div>
        </div>

        <h3 class="rem-card-title ${isDone ? 'is-done' : ''}">
          <button
            type="button"
            class="rem-card-title-btn"
            title="${t.reminders.actionDetails}"
            @click="${() => store.openReminderDetail(rem.id)}"
          >
            ${rem.title}
          </button>
        </h3>
        ${rem.description ? html`<p class="rem-card-desc">${rem.description}</p>` : ''}

        ${!isBrief && !this.hideEntity
          ? html`
              <div class="rem-entity-bar">
                <button
                  type="button"
                  class="rem-entity-btn"
                  ?disabled="${!entityInfo.navigable}"
                  title="${entityInfo.navigable ? t.reminders.actionOpenEntity : ''}"
                  @click="${() => store.navigateToReminderEntity(rem.entityType, rem.entityId)}"
                >
                  <app-entity-emblem
                    entity="${ENTITY_EMBLEM_MAP[rem.entityType] || 'reminder'}"
                    size="xs"
                  ></app-entity-emblem>
                  <span class="rem-entity-col">
                    <span class="rem-entity-type">${entityInfo.typeLabel}</span>
                    <span class="rem-entity-name">${entityInfo.label}</span>
                  </span>
                  ${entityInfo.navigable ? iconArrowUpRight(14) : ''}
                </button>
              </div>
            `
          : ''}

        <div class="rem-schedule">
          <span class="rem-meta-item ${overdue ? 'is-overdue' : dueToday ? 'is-today' : ''}">
            ${iconClock(13)}
            <span>${formattedDue}</span>
          </span>
          ${!isBrief
            ? html`
                <span class="rem-meta-dot">·</span>
                <span class="rem-meta-item" title="${summary}">
                  ${iconRepeat(13)}
                  <span>${tplLabel}</span>
                  ${summary && summary !== tplLabel
                    ? html`<span class="rem-summary-sep">${summarySep}</span><span class="rem-summary-text">${summary}</span>`
                    : ''}
                </span>
                ${isRecurring
                  ? html`
                      <span class="rem-meta-dot">·</span>
                      <span class="rem-meta-item">
                        ${t.reminders.occurrenceBadge(
                          rem.recurrence.occurrenceCount,
                          rem.recurrence.endType === 'max_occurrences' ? rem.recurrence.maxOccurrences : undefined
                        )}
                      </span>
                    `
                  : ''}
                ${owner
                  ? html`
                      <span class="rem-meta-dot">·</span>
                      <span class="rem-meta-item">${owner.name}</span>
                    `
                  : ''}
                ${(rem.attachmentIds || []).length > 0
                  ? html`
                      <span class="rem-meta-dot">·</span>
                      <button
                        type="button"
                        class="rem-attach-btn"
                        title="${t.reminders.actionDetails}"
                        @click="${() => store.openReminderDetail(rem.id)}"
                      >
                        ${iconPaperclip(12)}
                        <span>${t.reminders.detailAttachmentsCount((rem.attachmentIds || []).length)}</span>
                      </button>
                    `
                  : ''}
              `
            : ''}
        </div>

        ${isFull && rruleToken
          ? html`
              <div class="rem-rrule-row">
                <button
                  type="button"
                  class="rem-rrule-btn"
                  title="${t.reminders.rruleCopyBtn}"
                  @click="${() => this.copyRRuleText(rruleToken, t)}"
                >
                  <span class="rem-rrule-text">${rruleToken}</span>
                  ${iconCopy(12)}
                </button>
              </div>
            `
          : ''}

        ${!isBrief && rem.tags.length > 0
          ? html`<app-tags-row .tags="${rem.tags}" max-visible="4"></app-tags-row>`
          : ''}

        ${!isBrief
          ? html`
              <div class="rem-rules-box">
                <div class="rem-rules-list">
                  ${enabledRules.map(
                    (rule) => html`
                      <span class="rem-rule-chip">
                        ${iconBellRing(11)}
                        <span>${this.formatRuleChip(rule, t)}</span>
                      </span>
                    `
                  )}
                  ${rem.notifications.requireAck
                    ? html`<span class="rem-policy-chip">${t.viewTexts.reminders.policiesAckChip}</span>`
                    : ''}
                  ${rem.notifications.soundEnabled
                    ? html`<span class="rem-policy-chip">${t.viewTexts.reminders.policiesSoundChip}</span>`
                    : ''}
                  ${rem.notifications.quietHoursRespect
                    ? html`<span class="rem-policy-chip">${t.viewTexts.reminders.policiesQuietChip}</span>`
                    : ''}
                </div>
              </div>
            `
          : ''}

        <app-card-footer class="rem-footer-actions">
          ${!isDone && canEdit
            ? html`
                <app-button
                  slot="start"
                  size="sm"
                  variant="primary"
                  @click="${() => store.completeReminder(rem.id)}"
                >
                  <span slot="start">${iconCheck(13)}</span>
                  <span>${isRecurring ? t.reminders.actionAdvanceCycle : t.reminders.actionComplete}</span>
                </app-button>

                <app-dropdown-button
                  slot="start"
                  size="sm"
                  variant="outline"
                  label="${t.reminders.actionSnooze}"
                  .items="${snoozeMenuItems}"
                  @select="${(e: CustomEvent<{ id: string }>) =>
                    this.handleSnoozePreset(rem, e.detail.id)}"
                ></app-dropdown-button>

                ${isRecurring
                  ? html`
                      <app-button
                        slot="start"
                        size="sm"
                        variant="icon"
                        title="${rem.status === 'paused' ? t.reminders.actionResume : t.reminders.actionPause}"
                        @click="${() => store.toggleReminderPause(rem.id)}"
                      >
                        <span slot="start">
                          ${rem.status === 'paused' ? iconPlay(13) : iconPause(13)}
                        </span>
                      </app-button>
                    `
                  : ''}
              `
            : ''}

          <app-button
            slot="end"
            size="sm"
            variant="icon"
            action="view"
            title="${t.reminders.actionDetails}"
            @click="${() => store.openReminderDetail(rem.id)}"
          >
            <span slot="start">${iconEye(14)}</span>
          </app-button>
          <app-button
            slot="end"
            size="sm"
            variant="icon"
            title="${t.reminders.actionTestNotify}"
            @click="${() => store.triggerReminderNotification(rem.id)}"
          >
            <span slot="start">${iconBellRing(14)}</span>
          </app-button>
          ${canEdit
            ? html`
                <app-button
                  slot="end"
                  size="sm"
                  variant="icon"
                  action="edit"
                  title="${t.common.edit}"
                  @click="${() =>
                    this.dispatchEvent(
                      new CustomEvent<ReminderCardEventDetail>('edit-reminder', {
                        detail: { reminder: rem },
                        bubbles: true,
                        composed: true,
                      })
                    )}"
                >
                  <span slot="start">${iconEdit(14)}</span>
                </app-button>
              `
            : ''}
          ${canDelete
            ? html`
                <app-button
                  slot="end"
                  size="sm"
                  variant="icon"
                  action="delete"
                  title="${t.common.delete}"
                  @click="${() =>
                    this.dispatchEvent(
                      new CustomEvent<ReminderCardEventDetail>('delete-reminder', {
                        detail: { reminder: rem },
                        bubbles: true,
                        composed: true,
                      })
                    )}"
                >
                  <span slot="start">${iconTrash(14)}</span>
                </app-button>
              `
            : ''}
        </app-card-footer>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-reminder-card': AppReminderCard;
  }
}
