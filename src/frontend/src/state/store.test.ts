import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { normalizeReminderRecurrence } from '../domain/rfc5545';
import type { Reminder, WorkspaceBackupPayload } from '../types';
import type { AppStore } from './store';

const KEY_CUSTOMIZATION = 'businessui_customization_v1';
const KEY_REMINDERS = 'businessui_reminders_v1';
const KEY_TASKS = 'businessui_tasks_v2';
const KEY_PROJECTS = 'businessui_projects_v2';

let store: AppStore;

function mkReminderData(overrides: Partial<Reminder> = {}): Omit<Reminder, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    title: 'Test reminder',
    description: '',
    entityType: 'none',
    dueAt: '2030-01-01T09:00',
    status: 'active',
    priority: 'medium',
    ownerId: 'user-1',
    assigneeIds: [],
    recurrence: normalizeReminderRecurrence(null),
    notifications: {
      rules: [],
      soundEnabled: false,
      requireAck: false,
      quietHoursRespect: false,
      repeatNagMinutes: 0,
    },
    tags: [],
    ...overrides,
  };
}

function mkBackupPayload(overrides: Partial<WorkspaceBackupPayload> = {}): WorkspaceBackupPayload {
  return {
    format: 'projectflow-backup',
    version: 1,
    exportedAt: '2026-12-14T00:00:00.000Z',
    appVersion: '2.0',
    data: {
      tasks: [],
      projects: [
        {
          id: 'p-x',
          name: 'X',
          key: 'X',
          description: '',
          color: '#6366f1',
          dueDate: '2026-12-31',
          progress: 0,
        },
      ],
      companies: [],
      employees: [
        { id: 'user-1', name: 'Admin', email: 'a@b.c', avatar: '', role: 'admin', appRoleIds: ['role-sys-admin'] },
      ],
      counterparties: [],
      contracts: [],
      chatChannels: [],
      chatMessages: [],
      knowledgeArticles: [],
      blogPosts: [],
      documents: [],
      directories: [],
      reminders: [],
    },
    ...overrides,
  };
}

beforeAll(async () => {
  // Seed before the singleton is created: legacy reminder with a removed-domain
  // entity type and a legacy recurrence shape, plus broken customization values.
  localStorage.setItem(
    KEY_REMINDERS,
    JSON.stringify([
      {
        id: 'rem-legacy',
        title: 'Legacy',
        description: '',
        entityType: 'invoice', // removed domain -> must normalize to 'none'
        entityId: 'inv-1',
        dueAt: '2030-01-01T09:00',
        status: 'active',
        priority: 'low',
        ownerId: 'user-1',
        assigneeIds: [],
        recurrence: { unit: 'week', interval: 1, daysOfWeek: [2], templateCode: 'CUSTOM' },
        notifications: { rules: [], soundEnabled: false, requireAck: false, quietHoursRespect: false, repeatNagMinutes: 0 },
        tags: [],
      },
    ])
  );
  localStorage.setItem(
    KEY_CUSTOMIZATION,
    JSON.stringify({ tablePageSize: 0, cardGridPageSize: 'x', sidebarGroupMode: 'bogus', aiEndpoint: '' })
  );
  store = (await import('./store')).store;
});

beforeEach(() => {
  store.currentUserId = 'user-1'; // SYS_ADMIN unless a test says otherwise
});

describe('loadState normalization', () => {
  it('normalizes removed-domain reminder entity types to unlinked', () => {
    const rem = store.reminders.find((r) => r.id === 'rem-legacy');
    expect(rem).toBeDefined();
    expect(rem!.entityType).toBe('none');
    expect(rem!.entityId).toBeUndefined();
  });

  it('migrates legacy recurrence into RFC 5545', () => {
    const rem = store.reminders.find((r) => r.id === 'rem-legacy')!;
    expect(rem.recurrence.enabled).toBe(true);
    expect(rem.recurrence.freq).toBe('WEEKLY');
    expect(rem.recurrence.byDay).toEqual([{ day: 'TU' }]);
    expect(rem.recurrence.rrule).toBe('RRULE:FREQ=WEEKLY;BYDAY=TU');
  });

  it('repairs broken customization values with defaults', () => {
    expect(store.customization.tablePageSize).toBe(10);
    expect(store.customization.cardGridPageSize).toBe(6);
    expect(store.customization.sidebarGroupMode).toBe('multiple');
    expect(store.customization.aiEndpoint).toBe('http://127.0.0.1:3000/v1');
  });
});

describe('reminder CRUD invariants', () => {
  it('addReminder prepends, persists, logs activity and notifies', () => {
    const before = store.notifications.length;
    const created = store.addReminder(mkReminderData({ title: 'CRUD add' }));
    expect(created).not.toBeNull();
    expect(created!.id).toBeTruthy();
    expect(store.reminders[0].id).toBe(created!.id);
    expect(store.reminders[0].title).toBe('CRUD add');

    const stored = JSON.parse(localStorage.getItem(KEY_REMINDERS) || '[]');
    expect(stored.some((r: Reminder) => r.id === created!.id)).toBe(true);

    expect(
      store.activityLog.some((a) => a.action === 'create' && a.targetType === 'reminder' && a.targetId === created!.id)
    ).toBe(true);
    expect(store.notifications.length).toBeGreaterThan(before);
  });

  it('addReminder returns null without create permission', () => {
    store.currentUserId = 'user-2';
    // EMPLOYEE role does have reminder create; strip it temporarily to test the guard
    const employeeRole = store.rbacPolicy.applicationRoles.find((r) => r.id === 'role-employee')!;
    const originalPerms = employeeRole.permissions;
    employeeRole.permissions = originalPerms.filter((p) => p !== 'workspace:reminder:create');
    try {
      expect(store.addReminder(mkReminderData())).toBeNull();
    } finally {
      employeeRole.permissions = originalPerms;
    }
  });

  it('updateReminder changes the record and stamps updatedAt', () => {
    const created = store.addReminder(mkReminderData({ title: 'before' }))!;
    store.updateReminder({ ...created, title: 'after' });
    const stored = store.reminders.find((r) => r.id === created.id)!;
    expect(stored.title).toBe('after');
    expect(stored.updatedAt).toBeTruthy();
  });

  it('ownership scope: employees may only edit their own reminders', () => {
    const foreign = store.addReminder(mkReminderData({ title: 'foreign', ownerId: 'user-1' }))!;
    store.currentUserId = 'user-2'; // EMPLOYEE, reminder edit scope = own

    store.updateReminder({ ...foreign, title: 'hacked' });
    expect(store.reminders.find((r) => r.id === foreign.id)!.title).toBe('foreign');

    const own = store.addReminder(mkReminderData({ title: 'own', ownerId: 'user-2' }))!;
    store.updateReminder({ ...own, title: 'own-edited' });
    expect(store.reminders.find((r) => r.id === own.id)!.title).toBe('own-edited');
  });

  it('deleteReminder removes the record and fixes the detail selection', () => {
    const created = store.addReminder(mkReminderData())!;
    store.detailReminderId = created.id;
    store.setActiveView('reminder-detail');
    store.deleteReminder(created.id);
    expect(store.reminders.some((r) => r.id === created.id)).toBe(false);
    expect(store.activeView).toBe('reminders');
  });

  it('completeReminder advances recurring reminders', () => {
    const rec = normalizeReminderRecurrence({ unit: 'day' });
    const created = store.addReminder(mkReminderData({ dueAt: '2026-01-01T09:00', recurrence: rec }))!;
    const res = store.completeReminder(created.id);
    expect(res.advanced).toBe(true);
    expect(res.nextDueAt).toBe('2026-01-02T09:00');
    const stored = store.reminders.find((r) => r.id === created.id)!;
    expect(stored.dueAt).toBe('2026-01-02T09:00');
    expect(stored.status).toBe('active');
    expect(stored.recurrence.occurrenceCount).toBe(1);
  });

  it('completeReminder finishes one-time and max-occurrence reminders', () => {
    const once = store.addReminder(mkReminderData({ recurrence: normalizeReminderRecurrence(null) }))!;
    expect(store.completeReminder(once.id)).toEqual({ advanced: false });
    expect(store.reminders.find((r) => r.id === once.id)!.status).toBe('completed');

    const maxed = store.addReminder(
      mkReminderData({ recurrence: normalizeReminderRecurrence({ unit: 'day', endType: 'max_occurrences', maxOccurrences: 1 }) })
    )!;
    store.completeReminder(maxed.id);
    const stored = store.reminders.find((r) => r.id === maxed.id)!;
    expect(stored.status).toBe('completed');
    expect(stored.recurrence.occurrenceCount).toBe(1);
  });

  it('snooze and pause change status and effective due date', () => {
    const created = store.addReminder(mkReminderData({ dueAt: '2020-01-01T09:00' }))!;
    store.snoozeReminder(created.id, '2030-06-01T09:00');
    const snoozed = store.reminders.find((r) => r.id === created.id)!;
    expect(snoozed.status).toBe('snoozed');
    expect(store.getEffectiveReminderDueAt(snoozed)).toBe('2030-06-01T09:00');

    store.toggleReminderPause(created.id);
    expect(store.reminders.find((r) => r.id === created.id)!.status).toBe('paused');
  });
});

describe('reminder counting', () => {
  it('getDueRemindersCount counts only active/snoozed due today or earlier', () => {
    const base = store.getDueRemindersCount();
    const past = store.addReminder(mkReminderData({ dueAt: '2020-01-01T09:00' }))!;
    const future = store.addReminder(mkReminderData({ dueAt: '2030-01-01T09:00' }))!;
    expect(store.getDueRemindersCount()).toBe(base + 1);

    store.completeReminder(past.id);
    expect(store.getDueRemindersCount()).toBe(base);
    expect(store.reminders.some((r) => r.id === future.id)).toBe(true);
  });
});

describe('subscription', () => {
  it('notifies listeners on state changes and stops after unsubscribe', () => {
    let calls = 0;
    const unsubscribe = store.subscribe(() => {
      calls += 1;
    });
    store.setActiveView('companies');
    expect(calls).toBeGreaterThan(0);
    const seen = calls;
    unsubscribe();
    store.setActiveView('dashboard');
    expect(calls).toBe(seen);
  });
});

describe('workspace backup', () => {
  it('inspect rejects bad json, schema and version', () => {
    expect(store.inspectWorkspaceBackup('{oops')).toEqual({ ok: false, errorCode: 'invalid_json' });
    expect(store.inspectWorkspaceBackup({ foo: 1 })).toEqual({ ok: false, errorCode: 'invalid_schema' });
    expect(store.inspectWorkspaceBackup({ format: 'other', data: {} })).toEqual({ ok: false, errorCode: 'invalid_schema' });
    expect(
      store.inspectWorkspaceBackup({ format: 'projectflow-backup', version: 2, data: { tasks: [] } })
    ).toEqual({ ok: false, errorCode: 'unsupported_version' });
  });

  it('inspect accepts a minimal payload and counts records', () => {
    const res = store.inspectWorkspaceBackup(mkBackupPayload());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.summary.projects).toBe(1);
    expect(res.summary.employees).toBe(1);
    expect(res.totalRecords).toBe(2);
  });

  it('import denies non-admin users', () => {
    store.currentUserId = 'user-2';
    expect(store.importWorkspaceBackup(mkBackupPayload())).toEqual({ ok: false, errorCode: 'permission_denied' });
    expect(store.exportWorkspaceBackup()).toBeNull();
  });

  it('import replaces state, defaults project types and persists', () => {
    const res = store.importWorkspaceBackup(mkBackupPayload());
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(store.projects).toHaveLength(1);
    expect(store.projects[0].projectType).toBe('commercial'); // defaulted
    expect(store.users).toHaveLength(1);
    expect(store.users[0].appRoleIds).toEqual(['role-sys-admin']);
    expect(store.detailProjectId).toBe('p-x');

    const storedProjects = JSON.parse(localStorage.getItem(KEY_PROJECTS) || '[]');
    expect(storedProjects.some((p: { id: string }) => p.id === 'p-x')).toBe(true);
    expect(localStorage.getItem(KEY_TASKS)).toBe('[]');
  });

  it('export returns the current state as a projectflow backup', () => {
    const payload = store.exportWorkspaceBackup();
    expect(payload).not.toBeNull();
    expect(payload!.format).toBe('projectflow-backup');
    expect(payload!.data.projects).toHaveLength(store.projects.length);
    expect(payload!.data.employees).toHaveLength(store.users.length);
  });

  it('import repairs employees without app roles', () => {
    const payload = mkBackupPayload();
    payload.data.employees = [
      { id: 'user-9', name: 'NoRoles', email: 'n@b.c', avatar: '', role: 'dev' },
    ];
    const res = store.importWorkspaceBackup(payload);
    expect(res.ok).toBe(true);
    // default role is added; syncRbacWithDirectories may additionally grant sys-admin
    expect(store.users[0].appRoleIds).toContain('role-employee');
  });
});
