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
      name: 'Reminder Card',
      description: 'Canonical card from the /reminders page (seed store data)',
      render: () =>
        html`<div style="max-width: 460px;">
          <app-reminder-card .reminder="${plainReminder}"></app-reminder-card>
        </div>`,
    },
    {
      name: 'Recurring Card',
      description: 'Recurring reminder with rrule token, occurrence badge and snooze presets',
      render: () =>
        html`<div style="max-width: 460px;">
          <app-reminder-card .reminder="${recurringReminder}"></app-reminder-card>
        </div>`,
    },
    {
      name: 'Compact Card',
      description: 'Compact spacing used inside entity sections',
      render: () =>
        html`<div style="max-width: 460px;">
          <app-reminder-card compact .reminder="${recurringReminder}"></app-reminder-card>
        </div>`,
    },
  ],
};

export default meta;
