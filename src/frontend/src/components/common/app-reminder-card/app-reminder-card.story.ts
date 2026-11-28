import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import { store } from '../../../state/store';
import './app-reminder-card';

const seedReminders = store.reminders;
const plainReminder = seedReminders[0] || null;
const recurringReminder = seedReminders.find((r) => r.recurrence.enabled) || seedReminders[1] || null;

export const meta: ComponentStoryMeta = {
  title: 'Common/ReminderCard',
  component: 'app-reminder-card',
  description:
    'Canonical reminder card: status/priority chips with overdue and due-today badges, title button, description, entity link bar, schedule meta row (due date, recurrence template and human summary, occurrence badge, owner, attachments), rrule token copy, tags, notification rule and policy chips, footer actions. Store-driven actions live inside; edit and delete are delegated as events.',
  category: 'Common',
  propsDoc: {
    reminder: 'Reminder record bound via .reminder (null renders nothing)',
    compact: 'Tighter spacing used inside entity sections',
    detail: "Display detail level: brief (chips, title, due date, actions), expanded (adds recurrence label and human summary, occurrence badge, owner, attachments, entity bar, tags, notification rules), full (adds the RFC 5545 rrule token row)",
    hideEntity: 'Hide the entity link bar when the card renders inside the entity\'s own page',
    framed: 'Draw the card inside a card-shell frame (bg-surface, subtle border, radius-lg, padding, shadow) for lists outside app-cards-table — same frame as the main /reminders view',
  },
  eventsDoc: {
    'edit-reminder': {
      detail: '{ reminder: Reminder }',
      description: 'Fires on the Edit footer action; opening the form modal is the parent\'s decision',
    },
    'delete-reminder': {
      detail: '{ reminder: Reminder }',
      description: 'Fires on the Delete footer action; the confirm dialog stays with the parent',
    },
  },
  typesDoc: [
    {
      name: 'Reminder',
      description: 'reminder record bound to the card via .reminder',
      fields: {
        id: 'unique record id (required)',
        title: 'title shown as the clickable card heading (required)',
        description: 'description, two-line clamped',
        entityType: 'ReminderEntityType union; drives the entity emblem and link bar',
        entityId: 'linked entity id (resolved via store.getReminderEntityInfo)',
        dueAt: 'due datetime YYYY-MM-DDTHH:mm (required); snoozedUntil overrides the effective due',
        status: 'ReminderStatus: renders the status chip, completed/cancelled dim the card',
        priority: 'ReminderPriority: renders the priority chip',
        ownerId: 'owner user id; resolved to a name in the meta row, gates edit/delete permissions',
        recurrence: 'ReminderRecurrence: template label, human summary, rrule token copy, occurrence badge',
        notifications: 'ReminderNotificationConfig: enabled rule chips and ack/sound/quiet policy chips',
        tags: 'tags row (max 4 visible)',
        attachmentIds: 'attachments count button opening the reminder detail',
      },
    },
  ],
  stories: [
    {
      name: 'Brief Detail',
      description: 'Framed card with chips, title, due date and actions only — dense lists and entity sections',
      render: () =>
        html`<div style="max-width: 460px;">
          <app-reminder-card compact framed detail="brief" hide-entity .reminder="${recurringReminder}"></app-reminder-card>
        </div>`,
    },
    {
      name: 'Expanded Detail',
      description: 'Human-readable context: recurrence label and summary, owner, attachments, entity bar, tags, notification rules',
      render: () =>
        html`<div style="max-width: 460px;">
          <app-reminder-card .reminder="${recurringReminder}"></app-reminder-card>
        </div>`,
    },
    {
      name: 'Full Detail',
      description: 'Canonical /reminders page card: expanded plus the RFC 5545 rrule token copy row',
      render: () =>
        html`<div style="max-width: 460px;">
          <app-reminder-card detail="full" .reminder="${recurringReminder}"></app-reminder-card>
        </div>`,
    },
    {
      name: 'Two Column List',
      description: 'Framed compact cards side by side — the full-width entity sections (contract, counterparty, employee, company detail) render the reminder list in two columns; grid rows stretch every card to the same frame height',
      render: () => {
        const short = plainReminder
          ? { ...plainReminder, description: 'Короткое описание', tags: [] }
          : null;
        const long = recurringReminder
          ? {
              ...recurringReminder,
              description:
                'Длинное описание напоминания: проверка восстановления из PITR-бэкапов, тестовый failover базы данных, аудит ключей доступа, сверка журналов сканера контейнеров и отчёт по комплаенсу ФСТЭК за текущий месяц.',
            }
          : null;
        return html`<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.65rem;">
          <app-reminder-card compact framed hide-entity detail="brief" .reminder="${short}"></app-reminder-card>
          <app-reminder-card compact framed hide-entity .reminder="${long}"></app-reminder-card>
        </div>`;
      },
    },
  ],
};

export default meta;
