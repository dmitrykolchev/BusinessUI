import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { formatTimeValue, resolveTimePolicy } from '../../../domain/time';
import { getTranslation } from '../../../i18n';
import {
  ActivityLogItem,
  AnalysisSummary,
  DocumentItem,
  Expense,
  ExpenseCategory,
  Project,
  ProjectChatMessage,
  Task,
  TaskAiClarificationMessage,
  TaskPriority,
  TaskStatus,
  TimeEntry,
  TimeEntryCategory,
} from '../../../types';
import {
  iconActivity,
  iconBookOpen,
  iconChevronLeft,
  iconClock,
  iconCornerUpLeft,
  iconDashboard,
  iconDiamond,
  iconDownload,
  iconEdit,
  iconEye,
  iconFileText,
  iconFolder,
  iconGantt,
  iconHash,
  iconLayers,
  iconList,
  iconLock,
  iconMessageSquare,
  iconPaperclip,
  iconPause,
  iconPin,
  iconPlay,
  iconPlus,
  iconSend,
  iconSquare,
  iconTrash,
  iconWallet,
  iconX,
  iconZap,
} from '../../common/icons';
import { mapKnowledgeOptions, mapRequirementOptions } from '../../common/entity-selector-options';
import '../../common/app-badge/app-badge';
import '../../common/app-button/app-button';
import '../../common/app-link/app-link';
import { effectivePresence } from '../../../domain/presence-tokens';
import '../../common/app-persona/app-persona';
import '../../common/app-draggable-list/app-draggable-list';
import '../../common/app-date-input/app-date-input';
import '../../common/app-document-previewer/app-document-previewer';
import '../../common/app-input/app-input';
import '../../common/app-modal/app-modal';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-number-input/app-number-input';
import '../../common/app-project-attachments/app-project-attachments';
import '../../common/app-segmented-switch/app-segmented-switch';
import '../../common/app-select/app-select';
import '../../common/app-switch/app-switch';
import '../../common/app-textarea/app-textarea';
import '../../common/app-empty-state/app-empty-state';
import '../../common/app-entity-selector/app-entity-selector';
import '../../common/app-progress-bar/app-progress-bar';
import '../../common/app-section-card/app-section-card';
import '../../common/app-status-chip/app-status-chip';
import '../../common/app-task-ai-panel/app-task-ai-panel';
import '../../common/app-markdown/app-markdown';
import '../../common/app-entity-emblem/app-entity-emblem';
import '../../common/app-entity-reminders/app-entity-reminders';
import '../../common/app-tabs/app-tabs';
import type { TabsChangeDetail } from '../../common/app-tabs/app-tabs';
import '../../common/app-tab-item/app-tab-item';
import styles from './app-task-detail.css';
import { eventValue } from '../../common/event-value';
import { downloadDocumentFile } from '../../common/document-utils';
import {
  AttachmentsChangeDetail,
  commitPendingAttachments,
  PendingAttachmentFile,
} from '../../common/app-project-attachments/app-project-attachments';

type DetailTab = 'overview' | 'subtasks' | 'time' | 'expenses' | 'discussions' | 'timeline' | 'ai';
type TimelineFilter = 'all' | 'time' | 'expense' | 'discussion' | 'audit';

interface HistoryEvent {
  id: string;
  kind: Exclude<TimelineFilter, 'all'>;
  timestampMs: number;
  timestampLabel: string;
  actorName: string;
  actorId?: string;
  kindLabel: string;
  body: string;
  metaParts: { label: string; highlight?: boolean }[];
}

const QUICK_REACTIONS = ['👍', '✅', '🔥', '👏', '👀'];

@customElement('app-task-detail')
export class AppTaskDetail extends LitElement {
  @state() private tasks: Task[] = store.tasks;
  @state() private detailTaskId: string = store.detailTaskId || store.tasks[0]?.id || '';
  @state() private currentLang = store.customization.language;
  @state() private activeTab: DetailTab = 'overview';
  @state() private timelineFilter: TimelineFilter = 'all';
  @state() private sortOrder: 'newest' | 'oldest' = 'newest';

  // Quick Time Log Form
  @state() private timeUserId: string = store.currentUserId || store.users[0]?.id || '';
  @state() private timeDate: string = new Date().toISOString().slice(0, 10);
  @state() private timeHours: number = 2;
  @state() private timeCategory: TimeEntryCategory = 'development';
  @state() private timeBillable: boolean = true;
  @state() private timeDesc: string = '';
  @state() private timeDocumentIds: string[] = [];
  @state() private timePendingFiles: PendingAttachmentFile[] = [];

  // Quick Expense Form
  @state() private expTitle: string = '';
  @state() private expUserId: string = store.currentUserId || store.users[0]?.id || '';
  @state() private expDate: string = new Date().toISOString().slice(0, 10);
  @state() private expCategory: ExpenseCategory = 'software';
  @state() private expAmount: number = 12000;
  @state() private expCurrency: 'RUB' | 'USD' | 'EUR' = 'RUB';
  @state() private expVendor: string = '';
  @state() private expBillable: boolean = true;
  @state() private expNotes: string = '';
  @state() private expDocumentIds: string[] = [];
  @state() private expPendingFiles: PendingAttachmentFile[] = [];

  // Document preview modal
  @state() private previewDoc: DocumentItem | null = null;

  // Discussion Form
  @state() private commentText: string = '';
  @state() private commentAuthorId: string = store.currentUserId || store.users[0]?.id || '';
  @state() private replyToId: string | null = null;
  @state() private editingMsgId: string | null = null;
  @state() private editingMsgText: string = '';

  // Subtasks
  @state() private newSubtaskTitle: string = '';
  @state() private confirmDeleteOpen: boolean = false;
  @state() private confirmRemoveSubtaskId: string | null = null;
  @state() private storeVersion = 0;
  @state() private activeTimer = store.activeTimer;
  @state() private timerTick = 0;

  private unsubscribe?: () => void;
  private timerIntervalId?: number;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.syncState();
    this.unsubscribe = store.subscribe(() => this.syncState());
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
    this.stopTicking();
  }

  /** logged time under the user display setting: decimal hours (0.25) or hh:mm (0:15); the unit caption is a decimal-hours label, so hh:mm drops it */
  private fmtH(hours: number, unit: string): string {
    const d = store.customization.timeDisplay;
    return formatTimeValue(hours, d) + (d === 'decimal' ? ` ${unit}` : '');
  }

  private syncState() {
    this.tasks = store.tasks.filter((tk) => store.canInProject('tasks:task:view', tk.projectId));
    this.currentLang = store.customization.language;
    this.storeVersion += 1;
    this.activeTimer = store.activeTimer;
    if (this.activeTimer?.running) {
      this.startTicking();
    } else {
      this.stopTicking();
    }

    const candidate = store.detailTaskId || this.detailTaskId;
    if (candidate && this.tasks.some((tk) => tk.id === candidate)) {
      this.detailTaskId = candidate;
    } else {
      this.detailTaskId = this.tasks[0]?.id || '';
    }

    if (!store.users.some((u) => u.id === this.timeUserId)) {
      this.timeUserId = store.users[0]?.id || '';
    }
    if (!store.users.some((u) => u.id === this.expUserId)) {
      this.expUserId = store.users[0]?.id || '';
    }
    if (!store.users.some((u) => u.id === this.commentAuthorId)) {
      this.commentAuthorId = store.users[0]?.id || '';
    }
  }

  private startTicking() {
    if (this.timerIntervalId !== undefined) return;
    this.timerIntervalId = window.setInterval(() => {
      this.timerTick += 1;
    }, 1000);
  }

  private stopTicking() {
    if (this.timerIntervalId !== undefined) {
      clearInterval(this.timerIntervalId);
      this.timerIntervalId = undefined;
    }
  }

  private formatElapsed(ms: number): string {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  private formatDateTime(iso: string): string {
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return iso;
    const d = new Date(ms);
    return d.toLocaleString(getTranslation(this.currentLang).common.locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private buildTimeline(
    task: Task,
    timeEntries: TimeEntry[],
    expenses: Expense[],
    discussions: ProjectChatMessage[],
    activityItems: ActivityLogItem[]
  ): HistoryEvent[] {
    const t = getTranslation(this.currentLang);
    const usersMap = new Map(store.users.map((u) => [u.id, u]));
    const events: HistoryEvent[] = [];

    // 1. Task creation event
    const createdMs = Date.parse(task.createdAt) || Date.parse(`${task.startDate}T09:00:00Z`) || Date.now();
    events.push({
      id: `created-${task.id}`,
      kind: 'audit',
      timestampMs: createdMs,
      timestampLabel: this.formatDateTime(new Date(createdMs).toISOString()),
      actorName: usersMap.get(task.assigneeId)?.name || (t.viewTexts.taskDetail.systemActor),
      actorId: task.assigneeId,
      kindLabel: t.taskDetail.createdEvent,
      body: `${task.id} · ${task.title}`,
      metaParts: [
        { label: `${t.taskModal.estimatedHours}: ${task.estimatedHours} ${t.common.hours}` },
        { label: `${t.grid.columns.dates}: ${task.startDate} → ${task.dueDate}` },
      ],
    });

    // 2. Time entries
    for (const te of timeEntries) {
      const user = usersMap.get(te.userId);
      const rate = store.getUserHourlyRateRub(user);
      const cost = Math.round(te.hours * rate);
      const ms = Date.parse(te.createdAt) || Date.parse(`${te.date}T18:00:00Z`) || Date.now();
      events.push({
        id: `tl-te-${te.id}`,
        kind: 'time',
        timestampMs: ms,
        timestampLabel: this.formatDateTime(new Date(ms).toISOString()),
        actorName: user?.name || te.userId,
        actorId: te.userId,
        kindLabel: t.taskDetail.timeLoggedEvent,
        body: te.description || t.timeTracking.categories[te.category],
        metaParts: [
          { label: `+${this.fmtH(te.hours, t.common.hours)}`, highlight: true },
          { label: t.timeTracking.categories[te.category] },
          { label: te.billable ? (t.viewTexts.timeTracking.billableSwitch) : (t.viewTexts.taskDetail.nonBillableLabel) },
          { label: `${cost.toLocaleString(t.common.locale)} ₽` },
          { label: t.timeTracking.statuses[te.status] },
        ],
      });
    }

    // 3. Expenses
    for (const ex of expenses) {
      const user = usersMap.get(ex.userId);
      const sym = store.getCurrencySymbol(ex.currency);
      const ms = Date.parse(ex.createdAt) || Date.parse(`${ex.date}T14:00:00Z`) || Date.now();
      events.push({
        id: `tl-ex-${ex.id}`,
        kind: 'expense',
        timestampMs: ms,
        timestampLabel: this.formatDateTime(new Date(ms).toISOString()),
        actorName: user?.name || ex.userId,
        actorId: ex.userId,
        kindLabel: t.taskDetail.expenseAddedEvent,
        body: `${ex.title}${ex.notes ? ` — ${ex.notes}` : ''}`,
        metaParts: [
          { label: `${ex.amount.toLocaleString(t.common.locale)} ${sym}`, highlight: true },
          { label: t.expenses.categories[ex.category] },
          ...(ex.vendor ? [{ label: ex.vendor }] : []),
          { label: t.expenses.statuses[ex.status] },
        ],
      });
    }

    // 4. Discussions
    for (const msg of discussions) {
      const user = usersMap.get(msg.senderId);
      const ms = Date.parse(msg.createdAt) || Date.now();
      events.push({
        id: `tl-msg-${msg.id}`,
        kind: 'discussion',
        timestampMs: ms,
        timestampLabel: this.formatDateTime(msg.createdAt),
        actorName: user?.name || msg.senderId,
        actorId: msg.senderId,
        kindLabel: t.taskDetail.discussionEvent,
        body: msg.text,
        metaParts: [
          ...(msg.pinned ? [{ label: t.viewTexts.taskDetail.pinnedLabel, highlight: true }] : []),
          ...(msg.editedAt ? [{ label: t.projectChat.edited }] : []),
        ],
      });
    }

    // 5. Audit items (status changes / updates not duplicated as raw create)
    for (const log of activityItems) {
      if (log.targetType === 'time_entry' || log.targetType === 'expense' || log.targetType === 'chat') {
        continue; // Already represented richly above
      }
      const ms = Date.parse(log.timestamp) || Date.now();
      events.push({
        id: `tl-act-${log.id}`,
        kind: 'audit',
        timestampMs: ms,
        timestampLabel: this.formatDateTime(log.timestamp),
        actorName: log.userName,
        actorId: log.userId,
        kindLabel: t.taskDetail.auditEvent,
        body: log.details,
        metaParts: [{ label: log.action }],
      });
    }

    const filtered =
      this.timelineFilter === 'all'
        ? events
        : events.filter((ev) => ev.kind === this.timelineFilter);

    return filtered.sort((a, b) =>
      this.sortOrder === 'newest' ? b.timestampMs - a.timestampMs : a.timestampMs - b.timestampMs
    );
  }

  private renderKindIcon(kind: HistoryEvent['kind']) {
    switch (kind) {
      case 'time':
        return iconClock(15);
      case 'expense':
        return iconWallet(15);
      case 'discussion':
        return iconMessageSquare(15);
      default:
        return iconActivity(15);
    }
  }

  render() {
    void this.storeVersion;
    const t = getTranslation(this.currentLang);
    const task = this.tasks.find((tk) => tk.id === this.detailTaskId) || null;

    if (!task) {
      return html`
        <div class="page-shell">
          <app-empty-state caption="${t.viewTexts.taskDetail.emptyNotFound}">
            <app-button slot="action" variant="primary" @click="${() => store.setActiveView('kanban')}">
              <span slot="icon-start">${iconChevronLeft(16)}</span>
              <span>${t.taskDetail.backToBoard}</span>
            </app-button>
          </app-empty-state>
        </div>
      `;
    }

    const canEditTask = store.canInProject('tasks:task:edit', task.projectId, {
      isOwner: store.isTaskOwner(task),
    });
    const canDeleteTask = store.canInProject('tasks:task:delete', task.projectId, {
      isOwner: store.isTaskOwner(task),
    });
    const canUseTaskAi = store.canInProject('tasks:task:use_ai', task.projectId);
    const canCreateTime = store.canInProject('time_expenses:time_entry:create', task.projectId);
    const canCreateExpense = store.canInProject('time_expenses:expense:create', task.projectId);
    const canViewChat = store.canInProject('knowledge:chat:view', task.projectId);
    const canCreateChat = store.canInProject('knowledge:chat:create', task.projectId);

    const project = store.projects.find((p) => p.id === task.projectId) || null;
    const assignee = store.users.find((u) => u.id === task.assigneeId) || null;
    const canViewProject = project ? store.canInProject('workspace:project:view', project.id) : false;
    const canViewEmployee = store.can('crm:employee:view');
    const timeEntries = store.timeEntries
      .filter(
        (te) =>
          te.taskId === task.id &&
          store.canInProject('time_expenses:time_entry:view', te.projectId, { ownerId: te.userId })
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    const expenses = store.expenses
      .filter(
        (ex) =>
          ex.taskId === task.id &&
          store.canInProject('time_expenses:expense:view', ex.projectId, { ownerId: ex.userId })
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    const discussions = canViewChat
      ? store.chatMessages
          .filter((m) => m.taskRefId === task.id)
          .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0))
      : [];
    const activityItems = store.activityLog.filter(
      (log) =>
        log.targetId === task.id ||
        log.targetTitle === task.title ||
        log.targetTitle.startsWith(`${task.id} `)
    );

    const timeline = this.buildTimeline(task, timeEntries, expenses, discussions, activityItems);

    const usersMap = new Map(store.users.map((u) => [u.id, u]));
    const totalHours = timeEntries.reduce((s, e) => s + e.hours, 0);
    const billableHours = timeEntries.filter((e) => e.billable).reduce((s, e) => s + e.hours, 0);
    const internalHours = Math.max(0, totalHours - billableHours);

    const laborCostRub = timeEntries.reduce((s, e) => {
      const rate = store.getUserHourlyRateRub(usersMap.get(e.userId));
      return s + e.hours * rate;
    }, 0);

    const activeExpenses = expenses.filter((e) => e.status !== 'rejected');
    const directExpensesRub = activeExpenses.reduce(
      (s, e) => s + store.convertToRub(e.amount, e.currency, e.date),
      0
    );
    const totalCostRub = laborCostRub + directExpensesRub;

    const doneSubtasks = task.subtasks.filter((s) => s.completed).length;
    const subtaskPct =
      task.subtasks.length > 0
        ? Math.round((doneSubtasks / task.subtasks.length) * 100)
        : task.status === 'done'
        ? 100
        : 0;

    const taskSwitchOptions = this.tasks.slice(0, 80).map((tk) => ({
      value: tk.id,
      label: `[${tk.id}] ${tk.title}`,
    }));

    const statusOptions = [
      { value: 'backlog', label: t.status.backlog, color: '#64748b' },
      { value: 'todo', label: t.status.todo, color: '#0284c7' },
      { value: 'in_progress', label: t.status.in_progress, color: '#f59e0b' },
      { value: 'review', label: t.status.review, color: '#8b5cf6' },
      { value: 'done', label: t.status.done, color: '#10b981' },
    ];

    const priorityOptions = [
      { value: 'low', label: t.priority.low, color: '#64748b' },
      { value: 'medium', label: t.priority.medium, color: '#0284c7' },
      { value: 'high', label: t.priority.high, color: '#f59e0b' },
      { value: 'urgent', label: t.priority.urgent, color: '#ef4444' },
    ];

    const assigneeOptions = [
      { value: '', label: t.taskModal.unassigned },
      ...store.users.map((u) => ({ value: u.id, label: `${u.name} (${u.role})` })),
    ];

    const canViewTime = store.canInProject('time_expenses:time_entry:view', task.projectId);
    const canViewExpenses = store.canInProject('time_expenses:expense:view', task.projectId);

    const availableTabs: DetailTab[] = [
      'overview',
      'subtasks',
      ...(canViewChat ? (['discussions'] as DetailTab[]) : []),
      'timeline',
      ...(canUseTaskAi ? (['ai'] as DetailTab[]) : []),
    ];
    const effectiveTab: DetailTab = availableTabs.includes(this.activeTab)
      ? this.activeTab
      : 'overview';

    return html`
      <div class="page-shell">
        <!-- Top Bar -->
        <div class="top-nav-bar">
          <div class="nav-left">
            <app-button
              size="sm"
              variant="outline"
              @click="${() => store.setActiveView('kanban')}"
            >
              <span slot="icon-start">${iconChevronLeft(15)}</span>
              <span>${t.taskDetail.backToBoard}</span>
            </app-button>

            ${project && canViewProject
              ? html`
                  <app-button
                    size="sm"
                    variant="ghost"
                    @click="${() => store.openProjectDetail(project.id)}"
                  >
                    <span slot="icon-start">${iconFolder(15)}</span>
                    <span>${project.key}</span>
                  </app-button>
                `
              : ''}

            <div class="task-switcher">
              <app-select
                size="sm"
                .value="${task.id}"
                .options="${taskSwitchOptions}"
                @change="${(e: CustomEvent<{ value: string }>) =>
                  store.openTaskDetail(eventValue(e))}"
              ></app-select>
            </div>
          </div>

          <div class="nav-actions">
            ${canViewChat
              ? html`
                  <app-button
                    size="sm"
                    variant="outline"
                    @click="${() => store.openProjectChat(task.projectId, discussions[0]?.channelId)}"
                  >
                    <span slot="icon-start">${iconMessageSquare(15)}</span>
                    <span>${t.taskDetail.openInChat}</span>
                  </app-button>
                `
              : ''}

            ${canEditTask
              ? html`
                  <app-button
                    size="sm"
                    variant="secondary"
                    @click="${() => store.openEditTaskModal(task)}"
                  >
                    <span slot="icon-start">${iconEdit(14)}</span>
                    <span>${t.taskDetail.openFullModal}</span>
                  </app-button>
                `
              : ''}

            ${canDeleteTask
              ? html`
                  <app-button
                    action="delete"
                    size="sm"
                    variant="icon"
                    title="${t.common.delete}"
                    @click="${() => (this.confirmDeleteOpen = true)}"
                  >
                    <span slot="start">${iconTrash(15)}</span>
                  </app-button>
                `
              : ''}
          </div>
        </div>

        <!-- Hero Task Overview -->
        <section class="hero-card">
          <div class="hero-main">
            <div class="hero-identity">
              <app-entity-emblem entity="task" size="lg"></app-entity-emblem>
              <div class="hero-title-group">
                <div class="hero-top-meta">
                  <app-entity-emblem entity="task" variant="pill" size="sm"></app-entity-emblem>
                  <span class="task-id-mono">${task.id}</span>
                  ${task.isMilestone
                    ? html`
                        <span class="milestone-chip">
                          ${iconDiamond(12)}
                          <span>${t.viewTexts.taskDetail.milestoneChip}</span>
                        </span>
                      `
                    : ''}
                  ${project
                    ? html`
                        <span aria-hidden="true">·</span>
                        ${canViewProject
                          ? html`
                              <app-link
                                class="link-btn"
                                size="md"
                                variant="primary"
                                @click="${() => store.openProjectDetail(project.id)}"
                              >
                                ${project.name}
                              </app-link>
                            `
                          : html`<span>${project.name}</span>`}
                      `
                    : ''}
                  ${task.tags.length > 0
                    ? html`
                        <span aria-hidden="true">·</span>
                        <span>${task.tags.join(' / ')}</span>
                      `
                    : ''}
                  ${assignee
                    ? html`
                        <span aria-hidden="true">·</span>
                        ${canViewEmployee
                          ? html`
                              <app-link
                                class="link-btn"
                                size="md"
                                variant="primary"
                                @click="${() => store.openEmployeeDetail(assignee.id)}"
                              >
                                ${assignee.name}
                              </app-link>
                            `
                          : html`<span>${assignee.name}</span>`}
                      `
                    : ''}
                </div>

                <div class="hero-title-row">
                  <h1 class="task-title">${task.title}</h1>
                </div>

                ${task.description ? html`<p class="task-desc">${task.description}</p>` : ''}
              </div>
            </div>

            <div class="inline-controls-strip">
              <div class="control-cell">
                <span class="control-label">${t.taskModal.statusLabel}</span>
                <app-select
                  size="sm"
                  ?disabled="${!canEditTask}"
                  .value="${task.status}"
                  .options="${statusOptions}"
                  @change="${(e: CustomEvent<{ value: string }>) => {
                    const nextStatus = eventValue(e) as TaskStatus;
                    if (nextStatus !== task.status) {
                      store.moveTaskStatus(task.id, nextStatus);
                    }
                  }}"
                ></app-select>
              </div>

              <div class="control-cell">
                <span class="control-label">${t.taskModal.priorityLabel}</span>
                <app-select
                  size="sm"
                  ?disabled="${!canEditTask}"
                  .value="${task.priority}"
                  .options="${priorityOptions}"
                  @change="${(e: CustomEvent<{ value: string }>) => {
                    const nextPriority = eventValue(e) as TaskPriority;
                    if (nextPriority !== task.priority) {
                      store.updateTask({ ...task, priority: nextPriority });
                    }
                  }}"
                ></app-select>
              </div>

              <div class="control-cell">
                <span class="control-label">${t.taskModal.assigneeLabel}</span>
                <app-select
                  size="sm"
                  ?disabled="${!canEditTask}"
                  .value="${task.assigneeId}"
                  .options="${assigneeOptions}"
                  @change="${(e: CustomEvent<{ value: string }>) => {
                    const nextAssignee = eventValue(e);
                    if (nextAssignee !== task.assigneeId) {
                      store.updateTask({ ...task, assigneeId: nextAssignee });
                    }
                  }}"
                ></app-select>
              </div>

              <div class="control-cell">
                <span class="control-label">${t.grid.columns.dates}</span>
                <div class="dates-display">${task.startDate} → ${task.dueDate}</div>
              </div>
            </div>
          </div>

          <!-- 4-Cell Unboxed KPI Summary Strip -->
          <div class="kpi-strip">
            <div
              class="kpi-cell kpi-interactive"
              role="button"
              tabindex="0"
              @click="${() => (this.activeTab = 'subtasks')}"
              @keydown="${(e: KeyboardEvent) => e.key === 'Enter' && (this.activeTab = 'subtasks')}"
            >
              <span class="kpi-label">${t.taskDetail.subtasksTitle}</span>
              <div class="kpi-value-row">
                <span class="kpi-val">${subtaskPct}%</span>
                <span class="kpi-sub">${doneSubtasks}/${task.subtasks.length} ${t.viewTexts.taskDetail.stepsSuffix}</span>
              </div>
            </div>

            <div
              class="kpi-cell ${canViewChat ? 'kpi-interactive' : ''}"
              role="${canViewChat ? 'button' : 'group'}"
              tabindex="${canViewChat ? 0 : -1}"
              @click="${() => canViewChat && (this.activeTab = 'discussions')}"
              @keydown="${(e: KeyboardEvent) => canViewChat && e.key === 'Enter' && (this.activeTab = 'discussions')}"
            >
              <span class="kpi-label">${t.taskDetail.tabDiscussions}</span>
              <div class="kpi-value-row">
                <span class="kpi-val">${discussions.length}</span>
                <span class="kpi-sub">${timeline.length} ${t.viewTexts.taskDetail.eventsSuffix}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- Section Navigation Tabs -->
        <app-tabs
          size="md"
          .active="${effectiveTab}"
          @tab-change="${(e: CustomEvent<TabsChangeDetail>) => {
            this.activeTab = e.detail.value as DetailTab;
          }}"
        >
          <app-tab-item value="overview">
            <span slot="start">${iconDashboard(15)}</span>
            <span>${t.viewTexts.taskDetail.tabOverview}</span>
          </app-tab-item>

          <app-tab-item value="subtasks">
            <span slot="start">${iconList(15)}</span>
            <span>${t.viewTexts.taskDetail.tabSubtasks}</span>
            <app-badge
              slot="end"
              variant="${doneSubtasks === task.subtasks.length && task.subtasks.length > 0 ? 'success' : 'default'}"
              appearance="soft"
              size="sm"
            >
              ${doneSubtasks}/${task.subtasks.length}
            </app-badge>
          </app-tab-item>

          ${canViewChat
            ? html`
                <app-tab-item value="discussions">
                  <span slot="start">${iconMessageSquare(15)}</span>
                  <span>${t.viewTexts.taskDetail.tabDiscussions}</span>
                  <app-badge slot="end" variant="default" appearance="soft" size="sm">
                    ${discussions.length}
                  </app-badge>
                </app-tab-item>
              `
            : ''}

          <app-tab-item value="timeline">
            <span slot="start">${iconActivity(15)}</span>
            <span>${t.viewTexts.taskDetail.tabTimeline}</span>
            <app-badge slot="end" variant="default" appearance="soft" size="sm">
              ${timeline.length}
            </app-badge>
          </app-tab-item>

          ${canUseTaskAi
            ? html`
                <app-tab-item value="ai">
                  <span slot="start">${iconZap(15)}</span>
                  <span>${t.viewTexts.taskDetail.tabAi}</span>
                </app-tab-item>
              `
            : ''}
        </app-tabs>

        <!-- Active Tab Content -->
        ${this.renderActiveTab(effectiveTab, {
          task,
          project,
          canEditTask,
          canDeleteTask,
          canViewProject,
          canViewEmployee,
          canViewChat,
          canCreateTime,
          canCreateExpense,
          canCreateChat,
          canUseTaskAi,
          timeEntries,
          expenses,
          activeExpenses,
          discussions,
          timeline,
          totalHours,
          laborCostRub,
          directExpensesRub,
          totalCostRub,
          billableHours,
          internalHours,
          doneSubtasks,
          subtaskPct,
          t,
        })}
      </div>

      <app-confirm-dialog
        .open="${this.confirmDeleteOpen}"
        size="sm"
        variant="danger"
        caption="${t.viewTexts.confirmDialogs.taskDelete.title}"
        action="${t.viewTexts.confirmDialogs.taskDelete.action(task.title)}"
        result="${t.viewTexts.confirmDialogs.taskDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.confirmDeleteOpen = false)}"
        @confirm="${() => {
          this.confirmDeleteOpen = false;
          store.deleteTask(task.id);
          store.setActiveView('kanban');
        }}"
      ></app-confirm-dialog>

      <app-confirm-dialog
        .open="${Boolean(this.confirmRemoveSubtaskId)}"
        size="sm"
        variant="danger"
        caption="${t.viewTexts.confirmDialogs.subtaskDelete.title}"
        action="${t.viewTexts.confirmDialogs.subtaskDelete.action(
          (task.subtasks.find((s) => s.id === this.confirmRemoveSubtaskId) || { title: '' }).title
        )}"
        result="${t.viewTexts.confirmDialogs.subtaskDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.confirmRemoveSubtaskId = null)}"
        @confirm="${() => {
          const id = this.confirmRemoveSubtaskId;
          this.confirmRemoveSubtaskId = null;
          if (id) {
            this.removeSubtask(task, id);
          }
        }}"
      ></app-confirm-dialog>

      <app-modal
        ?open="${this.previewDoc !== null}"
        size="xl"
        caption="${this.previewDoc?.title || ''}"
        @close="${() => (this.previewDoc = null)}"
      >
        ${this.previewDoc
          ? html`
              <app-document-previewer
                .document="${this.previewDoc}"
                @download="${() => this.previewDoc && downloadDocumentFile(this.previewDoc)}"
              ></app-document-previewer>
            `
          : ''}
        <div slot="footer">
          ${this.previewDoc
            ? html`
                <app-button variant="secondary" @click="${() => this.previewDoc && downloadDocumentFile(this.previewDoc)}">
                  <span slot="icon-start">${iconDownload(14)}</span>
                  <span>${t.documents.downloadFile}</span>
                </app-button>
              `
            : ''}
          <app-button variant="ghost" @click="${() => (this.previewDoc = null)}">
            ${t.common.cancel}
          </app-button>
        </div>
      </app-modal>
    `;
  }

  private renderActiveTab(
    tab: DetailTab,
    ctx: {
      task: Task;
      project: Project | null;
      canEditTask: boolean;
      canDeleteTask: boolean;
      canViewProject: boolean;
      canViewEmployee: boolean;
      canViewChat: boolean;
      canCreateTime: boolean;
      canCreateExpense: boolean;
      canCreateChat: boolean;
      canUseTaskAi: boolean;
      timeEntries: TimeEntry[];
      expenses: Expense[];
      activeExpenses: Expense[];
      discussions: ProjectChatMessage[];
      timeline: HistoryEvent[];
      totalHours: number;
      laborCostRub: number;
      directExpensesRub: number;
      totalCostRub: number;
      billableHours: number;
      internalHours: number;
      doneSubtasks: number;
      subtaskPct: number;
      t: ReturnType<typeof getTranslation>;
    }
  ) {
    const {
      task,
      canEditTask,
      canViewChat,
      canCreateTime,
      canCreateExpense,
      canCreateChat,
      canUseTaskAi,
      timeEntries,
      expenses,
      activeExpenses,
      discussions,
      timeline,
      totalHours,
      laborCostRub,
      directExpensesRub,
      totalCostRub,
      billableHours,
      internalHours,
      doneSubtasks,
      subtaskPct,
      t,
    } = ctx;

    switch (tab) {
      case 'overview':
        return html`
          <div class="tab-panel">
            <div class="overview-grid">
              <div class="overview-main-col">
                ${this.renderAiDescriptionCard(task, t)}
                ${this.renderSubtasksOverviewCard(task, doneSubtasks, subtaskPct, canEditTask, canUseTaskAi, t)}
                <app-entity-reminders entity-type="task" .entityId="${task.id}"></app-entity-reminders>
              </div>
              <div class="overview-side-col">
                ${this.renderTraceabilitySidebarCard(task, t)}
              </div>
            </div>
          </div>
        `;

      case 'subtasks':
        return html`
          <div class="tab-panel">
            ${this.renderSubtasksTab(task, doneSubtasks, subtaskPct, canEditTask, canUseTaskAi, t)}
          </div>
        `;

      case 'discussions':
        return html`
          <div class="tab-panel">
            <app-section-card
              caption="${t.viewTexts.taskDetail.tabDiscussions}"
              subtitle="${discussions.length} ${t.viewTexts.projectChat.msgsSuffix}"
            >
              <span slot="icon">${iconMessageSquare(18)}</span>
              ${canViewChat
                ? html`
                    <div slot="actions">
                      <app-button
                        size="sm"
                        variant="outline"
                        @click="${() => store.openProjectChat(task.projectId, discussions[0]?.channelId)}"
                      >
                        <span slot="icon-start">${iconMessageSquare(14)}</span>
                        <span>${t.taskDetail.openInChat}</span>
                      </app-button>
                    </div>
                  `
                : ''}
              ${this.renderDiscussionsTab(t, task, discussions, canCreateChat)}
            </app-section-card>
          </div>
        `;

      case 'timeline':
        return html`
          <div class="tab-panel">
            <app-section-card
              caption="${t.viewTexts.taskDetail.tabTimeline}"
              subtitle="${timeline.length} ${t.viewTexts.taskDetail.eventsSuffix}"
            >
              <span slot="icon">${iconActivity(18)}</span>
              ${this.renderTimelineTab(t, timeline)}
            </app-section-card>
          </div>
        `;

      case 'ai':
        return html`
          <div class="tab-panel">
            ${canUseTaskAi
              ? this.renderAiTab(task, timeEntries, activeExpenses, discussions, t)
              : html`<app-empty-state caption="${t.common.empty}"></app-empty-state>`}
          </div>
        `;

      default:
        return html``;
    }
  }

  private renderSubtasksOverviewCard(
    task: Task,
    doneSubtasks: number,
    subtaskPct: number,
    canEditTask: boolean,
    canUseTaskAi: boolean,
    t: ReturnType<typeof getTranslation>
  ) {
    return html`
      <app-section-card
        variant="tabbed"
        caption="${t.taskDetail.subtasksTitle}"
      >
        <span slot="icon">${iconList(16)}</span>
        <div slot="actions" style="display: flex; align-items: center; gap: 0.5rem;">
          <span class="mono-num" style="font-size: 0.8rem; color: var(--text-secondary);">
            ${doneSubtasks}/${task.subtasks.length} (${subtaskPct}%)
          </span>
          <app-button
            size="sm"
            variant="ghost"
            title="${t.viewTexts.taskDetail.viewAllSubtasks}"
            @click="${() => (this.activeTab = 'subtasks')}"
          >
            <span>${t.viewTexts.taskDetail.viewAllSubtasks}</span>
          </app-button>
        </div>

        <app-progress-bar value="${subtaskPct}"></app-progress-bar>

        ${task.subtasks.length === 0
          ? html`<div style="font-size: 0.8125rem; color: var(--text-muted);">${t.common.empty}</div>`
          : html`
              <app-draggable-list
                ?readonly="${!canEditTask}"
                .items="${task.subtasks.map((s) => ({ value: s.id, label: s.title, checked: s.completed }))}"
                @item-toggle="${(e: CustomEvent<{ value: string }>) => canEditTask && this.toggleSubtask(task, e.detail.value)}"
                @item-remove="${(e: CustomEvent<{ value: string }>) => canEditTask && (this.confirmRemoveSubtaskId = e.detail.value)}"
                @list-reorder="${(e: CustomEvent<{ items: { value: string; label: string; checked?: boolean }[] }>) => {
                  if (!canEditTask) return;
                  const byId = new Map(task.subtasks.map((s) => [s.id, s]));
                  store.updateTask({ ...task, subtasks: e.detail.items.map((it) => byId.get(it.value)!).filter(Boolean) });
                }}"
              ></app-draggable-list>
            `}

        ${canEditTask
          ? html`
              <div class="subtask-add-row">
                <app-input
                  size="sm"
                  placeholder="${t.taskDetail.addSubtaskPlaceholder}"
                  .value="${this.newSubtaskTitle}"
                  @input="${(e: CustomEvent<{ value: string }>) => (this.newSubtaskTitle = eventValue(e))}"
                  @keydown="${(e: KeyboardEvent) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      this.addSubtask(task);
                    }
                  }}"
                ></app-input>
                <app-button
                  size="sm"
                  variant="secondary"
                  ?disabled="${!this.newSubtaskTitle.trim()}"
                  @click="${() => this.addSubtask(task)}"
                >
                  <span slot="icon-start">${iconPlus(14)}</span>
                  <span>${t.common.add}</span>
                </app-button>
              </div>
            `
          : ''}
      </app-section-card>
    `;
  }

  private renderSubtasksTab(
    task: Task,
    doneSubtasks: number,
    subtaskPct: number,
    canEditTask: boolean,
    canUseTaskAi: boolean,
    t: ReturnType<typeof getTranslation>
  ) {
    return html`
      <app-section-card
        caption="${t.viewTexts.taskDetail.subtasksWorkspaceTitle}"
        subtitle="${t.viewTexts.taskDetail.subtasksProgress(doneSubtasks, task.subtasks.length, subtaskPct)}"
      >
        <span slot="icon">${iconList(18)}</span>

        <div slot="actions" style="display: flex; align-items: center; gap: 0.5rem;">
          ${canUseTaskAi
            ? html`
                <app-button
                  size="sm"
                  variant="secondary"
                  title="${t.viewTexts.taskDetail.generateSubtasksAi}"
                  @click="${() => (this.activeTab = 'ai')}"
                >
                  <span slot="icon-start">${iconZap(14)}</span>
                  <span>${t.viewTexts.taskDetail.generateSubtasksAi}</span>
                </app-button>
              `
            : ''}
        </div>

        <div class="subtasks-workspace-head">
          <div class="subtasks-hero-stat">
            <span>${t.viewTexts.taskDetail.subtasksProgress(doneSubtasks, task.subtasks.length, subtaskPct)}</span>
            ${doneSubtasks === task.subtasks.length && task.subtasks.length > 0
              ? html`
                  <app-badge variant="success" appearance="soft" size="sm">
                    ${t.viewTexts.taskDetail.allSubtasksDone}
                  </app-badge>
                `
              : ''}
          </div>
        </div>

        <app-progress-bar value="${subtaskPct}"></app-progress-bar>

        ${task.subtasks.length === 0
          ? html`
              <app-empty-state
                caption="${t.viewTexts.taskDetail.noSubtasksYet}"
                subtitle="${t.taskDetail.addSubtaskPlaceholder}"
              ></app-empty-state>
            `
          : html`
              <app-draggable-list
                ?readonly="${!canEditTask}"
                .items="${task.subtasks.map((s) => ({ value: s.id, label: s.title, checked: s.completed }))}"
                @item-toggle="${(e: CustomEvent<{ value: string }>) => canEditTask && this.toggleSubtask(task, e.detail.value)}"
                @item-remove="${(e: CustomEvent<{ value: string }>) => canEditTask && (this.confirmRemoveSubtaskId = e.detail.value)}"
                @list-reorder="${(e: CustomEvent<{ items: { value: string; label: string; checked?: boolean }[] }>) => {
                  if (!canEditTask) return;
                  const byId = new Map(task.subtasks.map((s) => [s.id, s]));
                  store.updateTask({ ...task, subtasks: e.detail.items.map((it) => byId.get(it.value)!).filter(Boolean) });
                }}"
              ></app-draggable-list>
            `}

        ${canEditTask
          ? html`
              <div class="subtask-add-row" style="margin-top: 0.5rem;">
                <app-input
                  size="md"
                  placeholder="${t.taskDetail.addSubtaskPlaceholder}"
                  .value="${this.newSubtaskTitle}"
                  @input="${(e: CustomEvent<{ value: string }>) => (this.newSubtaskTitle = eventValue(e))}"
                  @keydown="${(e: KeyboardEvent) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      this.addSubtask(task);
                    }
                  }}"
                ></app-input>
                <app-button
                  size="md"
                  variant="primary"
                  ?disabled="${!this.newSubtaskTitle.trim()}"
                  @click="${() => this.addSubtask(task)}"
                >
                  <span slot="icon-start">${iconPlus(16)}</span>
                  <span>${t.common.add}</span>
                </app-button>
              </div>
            `
          : ''}
      </app-section-card>
    `;
  }

  private renderCostSummaryCard(
    task: Task,
    billableHours: number,
    internalHours: number,
    laborCostRub: number,
    directExpensesRub: number,
    totalCostRub: number,
    t: ReturnType<typeof getTranslation>
  ) {
    return html`
      <app-section-card variant="tabbed" caption="${t.taskDetail.costSummaryTitle}">
        <span slot="icon">${iconWallet(16)}</span>
        <div class="cost-list">
          <div class="cost-row">
            <span class="cost-label">${t.taskModal.estimatedHours}</span>
            <span class="cost-val">${task.estimatedHours} ${t.common.hours}</span>
          </div>
          <div class="cost-row">
            <span class="cost-label">${t.taskDetail.billableHours}</span>
            <span class="cost-val">${billableHours.toFixed(1)} ${t.common.hours}</span>
          </div>
          <div class="cost-row">
            <span class="cost-label">${t.taskDetail.internalHours}</span>
            <span class="cost-val">${internalHours.toFixed(1)} ${t.common.hours}</span>
          </div>
          <div class="cost-row">
            <span class="cost-label">${t.taskDetail.laborCost}</span>
            <span class="cost-val">${Math.round(laborCostRub).toLocaleString(t.common.locale)} ₽</span>
          </div>
          <div class="cost-row">
            <span class="cost-label">${t.taskDetail.directExpenses}</span>
            <span class="cost-val">${Math.round(directExpensesRub).toLocaleString(t.common.locale)} ₽</span>
          </div>
          <div class="cost-row total-row">
            <span>${t.taskDetail.totalCost}</span>
            <span class="cost-val">${Math.round(totalCostRub).toLocaleString(t.common.locale)} ₽</span>
          </div>
        </div>
      </app-section-card>
    `;
  }

  private renderAiTab(
    task: Task,
    timeEntries: TimeEntry[],
    activeExpenses: Expense[],
    discussions: ProjectChatMessage[],
    t: ReturnType<typeof getTranslation>
  ) {
    return html`
      <app-section-card
        caption="${t.viewTexts.taskDetail.tabAi}"
        subtitle="${t.taskDetail.aiDescSubtitle}"
      >
        <span slot="icon">${iconZap(18)}</span>
        <app-task-ai-panel
          .task="${task}"
          .analyses="${task.aiAnalyses || []}"
          .clarifications="${task.aiClarifications || []}"
          .timeSummary="${timeEntries
            .slice(0, 6)
            .map((te) => `${te.date}: ${te.hours}h (${te.category}) - ${te.description}`)
            .join('; ')}"
          .expenseSummary="${activeExpenses
            .slice(0, 5)
            .map((ex) => `${ex.title}: ${ex.amount} ${ex.currency}`)
            .join('; ')}"
          .discussionsSummary="${discussions
            .slice(-5)
            .map((m) => m.text)
            .join(' | ')}"
          @apply-description="${(e: CustomEvent<{ description: string; mode: 'replace' | 'append' }>) => {
            const { description, mode } = e.detail;
            const nextAiDescription =
              mode === 'append' && task.aiDescription?.trim()
                ? `${task.aiDescription.trim()}\n\n${description}`
                : description;
            store.updateTask({ ...task, aiDescription: nextAiDescription });
            store.addNotification('success', t.viewTexts.ai.taskSectionTitle, t.viewTexts.ai.descAppliedToast);
          }}"
          @analyses-update="${(e: CustomEvent<{ analyses: AnalysisSummary[] }>) => {
            store.updateTask({ ...task, aiAnalyses: e.detail.analyses });
          }}"
          @clarification-update="${(e: CustomEvent<{ messages: TaskAiClarificationMessage[] }>) => {
            store.updateTask({ ...task, aiClarifications: e.detail.messages });
          }}"
          @add-subtask="${(e: CustomEvent<{ title: string }>) => {
            const title = e.detail?.title?.trim();
            if (!title) return;
            store.updateTask({
              ...task,
              subtasks: [
                ...task.subtasks,
                { id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, title, completed: false },
              ],
            });
          }}"
        ></app-task-ai-panel>
      </app-section-card>
    `;
  }

  private renderAiDescriptionCard(task: Task, t: ReturnType<typeof getTranslation>) {
    return html`
      <app-section-card
        caption="${t.taskDetail.aiDescTitle}"
        subtitle="${t.taskDetail.aiDescSubtitle}"
      >
        <span slot="icon">${iconFileText(17)}</span>
        ${task.aiDescription?.trim()
          ? html`
              <div class="ai-desc-scroll">
                <app-markdown .content="${task.aiDescription}"></app-markdown>
              </div>
            `
          : html`<app-empty-state compact caption="${t.taskDetail.aiDescEmpty}"></app-empty-state>`}
      </app-section-card>
    `;
  }

  private renderTimelineTab(t: ReturnType<typeof getTranslation>, timeline: HistoryEvent[]) {
    return html`
      <div class="timeline-toolbar">
        <app-segmented-switch
          size="sm"
          .value="${this.timelineFilter}"
          .options="${[
            { value: 'all', label: t.taskDetail.filterAll },
            { value: 'time', label: t.taskDetail.filterTime },
            { value: 'expense', label: t.taskDetail.filterExpenses },
            { value: 'discussion', label: t.taskDetail.filterDiscussions },
            { value: 'audit', label: t.taskDetail.filterChanges },
          ]}"
          @change="${(e: CustomEvent<{ value: string }>) => {
            this.timelineFilter = eventValue(e) as TimelineFilter;
          }}"
        ></app-segmented-switch>

        <app-segmented-switch
          size="sm"
          .value="${this.sortOrder}"
          .options="${[
            { value: 'newest', label: t.taskDetail.sortNewest },
            { value: 'oldest', label: t.taskDetail.sortChronological },
          ]}"
          @change="${(e: CustomEvent<{ value: string }>) => {
            this.sortOrder = eventValue(e) as 'newest' | 'oldest';
          }}"
        ></app-segmented-switch>
      </div>

      ${timeline.length === 0
        ? html`<app-empty-state compact caption="${t.taskDetail.noHistory}"></app-empty-state>`
        : html`
            <div class="timeline-list">
              ${timeline.map(
                (ev) => html`
                  <div class="timeline-item">
                    <div class="tl-icon-col">
                      <div class="tl-node kind-${ev.kind}">${this.renderKindIcon(ev.kind)}</div>
                    </div>
                    <div class="tl-content">
                      <div class="tl-head">
                        <div class="tl-title-wrap">
                          <span class="tl-actor">${ev.actorName}</span>
                          <span aria-hidden="true" style="color: var(--text-muted);">·</span>
                          <span class="tl-kind-label">${ev.kindLabel}</span>
                        </div>
                        <span class="tl-time">${ev.timestampLabel}</span>
                      </div>
                      <div class="tl-body">${ev.body}</div>
                      ${ev.metaParts.length > 0
                        ? html`
                            <div class="tl-meta-line">
                              ${ev.metaParts.map(
                                (part, idx) => html`
                                  ${idx > 0 ? html`<span aria-hidden="true">·</span>` : ''}
                                  <span class="${part.highlight ? 'tl-highlight' : ''}">${part.label}</span>
                                `
                              )}
                            </div>
                          `
                        : ''}
                    </div>
                  </div>
                `
              )}
            </div>
          `}
    `;
  }

  private renderTimeTab(
    t: ReturnType<typeof getTranslation>,
    task: Task,
    timeEntries: TimeEntry[],
    canCreateTime: boolean
  ) {
    const userOptions = store.users.map((u) => ({ value: u.id, label: `${u.name}` }));
    // the hours field steps by the accounting quantum of the task's project
    const quantumHours = resolveTimePolicy(
      store.projects.find((p) => p.id === task.projectId),
      store.customization
    ).quantumMin / 60;
    const catOptions = (Object.keys(t.timeTracking.categories) as TimeEntryCategory[]).map((cat) => ({
      value: cat,
      label: t.timeTracking.categories[cat],
    }));

    const canPickTimeUser =
      store.can('system:rbac:manage') ||
      store.canInProject('time_expenses:time_entry:approve', task.projectId);
    const effectiveTimeUserId = canPickTimeUser ? this.timeUserId : store.currentUserId;

    return html`
      <!-- Inline Log Time Form -->
      ${canCreateTime
        ? html`
            <div class="inline-form-box">
              <div class="inline-form-title">${t.taskDetail.logTimeTitle}</div>
        <div class="form-row-3">
          <app-select
            size="sm"
            label="${t.taskDetail.fieldEmployee}"
            ?disabled="${!canPickTimeUser}"
            .value="${effectiveTimeUserId}"
            .options="${userOptions}"
            @change="${(e: CustomEvent<{ value: string }>) => (this.timeUserId = eventValue(e))}"
          ></app-select>

          <app-date-input
            size="sm"
            label="${t.taskDetail.fieldDate}"
            .value="${this.timeDate}"
            @change="${(e: CustomEvent<{ value: string }>) => (this.timeDate = eventValue(e))}"
          ></app-date-input>

          <app-number-input
            size="sm"
            label="${t.taskDetail.fieldHours}"
            .value="${this.timeHours}"
            min="${quantumHours}"
            max="24"
            step="${quantumHours}"
            unit="${t.common.hours}"
            @change="${(e: CustomEvent<{ value: number }>) => (this.timeHours = eventValue(e))}"
          ></app-number-input>
        </div>

        <div class="form-row-2">
          <app-select
            size="sm"
            label="${t.taskDetail.fieldCategory}"
            .value="${this.timeCategory}"
            .options="${catOptions}"
            @change="${(e: CustomEvent<{ value: string }>) =>
              (this.timeCategory = eventValue(e) as TimeEntryCategory)}"
          ></app-select>

          <app-input
            size="sm"
            label="${t.taskDetail.fieldDescription}"
            placeholder="${t.viewTexts.taskDetail.workPlaceholder}"
            .value="${this.timeDesc}"
            @input="${(e: CustomEvent<{ value: string }>) => (this.timeDesc = eventValue(e))}"
          ></app-input>
        </div>

        <app-project-attachments
          compact
          project-id="${task.projectId}"
          .documentIds="${this.timeDocumentIds}"
          .pendingFiles="${this.timePendingFiles}"
          @attachments-change="${(e: CustomEvent<AttachmentsChangeDetail>) => {
            this.timeDocumentIds = e.detail.documentIds;
            this.timePendingFiles = e.detail.pendingFiles;
          }}"
        ></app-project-attachments>

        <div class="form-actions-row">
          <app-switch
            label="${t.taskDetail.fieldBillable}"
            ?checked="${this.timeBillable}"
            @change="${(e: CustomEvent<{ checked: boolean }>) => (this.timeBillable = e.detail.checked)}"
          ></app-switch>

          <app-button
            size="sm"
            variant="primary"
            ?disabled="${this.timeHours <= 0}"
            @click="${() => this.handleAddTimeEntry(task)}"
          >
            <span slot="icon-start">${iconPlus(14)}</span>
            <span>${t.taskDetail.logTimeTitle}</span>
          </app-button>
        </div>
      </div>
          `
        : ''}

      ${timeEntries.length === 0
        ? html`<app-empty-state compact caption="${t.taskDetail.noTimeEntries}"></app-empty-state>`
        : html`
            <div class="records-table-wrap">
              <table class="records-table">
                <thead>
                  <tr>
                    <th>${t.taskDetail.fieldDate}</th>
                    <th>${t.taskDetail.fieldEmployee}</th>
                    <th>${t.taskDetail.fieldDescription}</th>
                    <th class="num-col">${t.taskDetail.fieldHours}</th>
                    <th class="num-col">${t.viewTexts.taskDetail.thCost}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${timeEntries.map((te) => {
                    const user = store.users.find((u) => u.id === te.userId);
                    const rate = store.getUserHourlyRateRub(user);
                    const cost = Math.round(te.hours * rate);
                    const attachedDocs = (te.documentIds || [])
                      .map((id) => store.documents.find((d) => d.id === id))
                      .filter((d): d is DocumentItem => Boolean(d));
                    const lock = store.getTimeEntryLockInfo(te);
                    const lockHint = lock.calculation
                      ? t.viewTexts.timeTracking.lockedByCalcHint(lock.calculation.number)
                      : t.viewTexts.timeTracking.lockedApprovedHint;
                    const canDeleteEntry = store.canDeleteTimeEntry(te);
                    const canOpenEmp = store.can('crm:employee:view');
                    return html`
                      <tr>
                        <td class="num-col" style="text-align: left;">
                          <app-link
                            size="sm"
                            variant="primary"
                            title="${t.viewTexts.timeTracking.openDetailsTitle}"
                            @click="${() => store.openTimeEntryDetail(te.id)}"
                          >
                            <span class="mono">${te.date}</span>
                          </app-link>
                        </td>
                        <td>
                          ${user
                            ? canOpenEmp
                              ? html`
                                  <app-link
                                    class="link-btn text-primary-link"
                                    size="md"
                                    variant="primary"
                                    @click="${() => store.openEmployeeDetail(user.id)}"
                                  >
                                    ${user.name}
                                  </app-link>
                                `
                              : html`<span>${user.name}</span>`
                            : te.userId}
                        </td>
                        <td>
                          <div>
                            <app-link
                              size="md"
                              variant="primary"
                              title="${t.viewTexts.timeTracking.openDetailsTitle}"
                              @click="${() => store.openTimeEntryDetail(te.id)}"
                            >
                              ${te.description || t.timeTracking.categories[te.category]}
                            </app-link>
                          </div>
                          <div class="sub-line">
                            ${t.timeTracking.categories[te.category]} · ${te.billable ? 'Billable' : 'Internal'} · ${t.timeTracking.statuses[te.status]}
                          </div>
                          ${attachedDocs.length > 0
                            ? html`
                                <div class="record-attachments-row">
                                  ${attachedDocs.map(
                                    (doc) => html`
                                      <button
                                        type="button"
                                        class="record-doc-chip"
                                        title="${doc.fileName}"
                                        @click="${() => (this.previewDoc = doc)}"
                                      >
                                        ${iconPaperclip(11)}
                                        <span>${doc.title}</span>
                                      </button>
                                    `
                                  )}
                                </div>
                              `
                            : ''}
                        </td>
                        <td class="num-col"><strong>${this.fmtH(te.hours, t.common.hours)}</strong></td>
                        <td class="num-col">${cost.toLocaleString(t.common.locale)} ₽</td>
                        <td style="text-align: right; white-space: nowrap;">
                          ${lock.locked
                            ? html`<span class="lock-hint-icon" title="${lockHint}">${iconLock(13)}</span>`
                            : ''}
                          <button
                            type="button"
                            class="mini-action-btn"
                            title="${t.viewTexts.timeTracking.openDetailsTitle}"
                            @click="${() => store.openTimeEntryDetail(te.id)}"
                          >
                            ${iconEye(14)}
                          </button>
                          ${canDeleteEntry
                            ? html`
                                <button
                                  type="button"
                                  class="mini-action-btn"
                                  title="${t.common.delete}"
                                  @click="${() => store.deleteTimeEntry(te.id)}"
                                >
                                  ${iconTrash(14)}
                                </button>
                              `
                            : ''}
                        </td>
                      </tr>
                    `;
                  })}
                </tbody>
              </table>
            </div>
          `}
    `;
  }

  private renderExpensesTab(
    t: ReturnType<typeof getTranslation>,
    task: Task,
    expenses: Expense[],
    canCreateExpense: boolean
  ) {
    const catOptions = (Object.keys(t.expenses.categories) as ExpenseCategory[]).map((cat) => ({
      value: cat,
      label: t.expenses.categories[cat],
    }));
    const currencyOptions = [
      { value: 'RUB', label: 'RUB (₽)' },
      { value: 'USD', label: 'USD ($)' },
      { value: 'EUR', label: 'EUR (€)' },
    ];

    return html`
      <!-- Inline Add Expense Form -->
      ${canCreateExpense
        ? html`
            <div class="inline-form-box">
              <div class="inline-form-title">${t.taskDetail.addExpenseTitle}</div>
        <div class="form-row-2">
          <app-input
            size="sm"
            label="${t.taskDetail.fieldExpenseTitle}"
            placeholder="${t.viewTexts.taskDetail.expensePlaceholder}"
            .value="${this.expTitle}"
            @input="${(e: CustomEvent<{ value: string }>) => (this.expTitle = eventValue(e))}"
          ></app-input>

          <app-select
            size="sm"
            label="${t.taskDetail.fieldCategory}"
            .value="${this.expCategory}"
            .options="${catOptions}"
            @change="${(e: CustomEvent<{ value: string }>) =>
              (this.expCategory = eventValue(e) as ExpenseCategory)}"
          ></app-select>
        </div>

        <div class="form-row-3">
          <app-number-input
            size="sm"
            label="${t.taskDetail.fieldAmount}"
            .value="${this.expAmount}"
            min="0"
            max="100000000"
            step="500"
            @change="${(e: CustomEvent<{ value: number }>) => (this.expAmount = eventValue(e))}"
          ></app-number-input>

          <app-select
            size="sm"
            label="${t.taskDetail.fieldCurrency}"
            .value="${this.expCurrency}"
            .options="${currencyOptions}"
            @change="${(e: CustomEvent<{ value: string }>) =>
              (this.expCurrency = eventValue(e) as 'RUB' | 'USD' | 'EUR')}"
          ></app-select>

          <app-input
            size="sm"
            label="${t.taskDetail.fieldVendor}"
            placeholder="Yandex Cloud, JetBrains..."
            .value="${this.expVendor}"
            @input="${(e: CustomEvent<{ value: string }>) => (this.expVendor = eventValue(e))}"
          ></app-input>
        </div>

        <app-project-attachments
          compact
          project-id="${task.projectId}"
          .documentIds="${this.expDocumentIds}"
          .pendingFiles="${this.expPendingFiles}"
          @attachments-change="${(e: CustomEvent<AttachmentsChangeDetail>) => {
            this.expDocumentIds = e.detail.documentIds;
            this.expPendingFiles = e.detail.pendingFiles;
          }}"
        ></app-project-attachments>

        <div class="form-actions-row">
          <app-switch
            label="${t.taskDetail.fieldBillable}"
            ?checked="${this.expBillable}"
            @change="${(e: CustomEvent<{ checked: boolean }>) => (this.expBillable = e.detail.checked)}"
          ></app-switch>

          <app-button
            size="sm"
            variant="primary"
            ?disabled="${!this.expTitle.trim()}"
            @click="${() => this.handleAddExpense(task)}"
          >
            <span slot="icon-start">${iconPlus(14)}</span>
            <span>${t.taskDetail.addExpenseTitle}</span>
          </app-button>
        </div>
      </div>
          `
        : ''}

      ${expenses.length === 0
        ? html`<app-empty-state compact caption="${t.taskDetail.noExpenses}"></app-empty-state>`
        : html`
            <div class="records-table-wrap">
              <table class="records-table">
                <thead>
                  <tr>
                    <th>${t.taskDetail.fieldDate}</th>
                    <th>${t.taskDetail.fieldExpenseTitle}</th>
                    <th>${t.taskDetail.fieldStatus}</th>
                    <th class="num-col">${t.taskDetail.fieldAmount}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${expenses.map((exp) => {
                    const sym = store.getCurrencySymbol(exp.currency);
                    const author = store.users.find((u) => u.id === exp.userId);
                    const attachedDocs = (exp.documentIds || [])
                      .map((id) => store.documents.find((d) => d.id === id))
                      .filter((d): d is DocumentItem => Boolean(d));
                    const lock = store.getExpenseLockInfo(exp);
                    const lockHint = lock.calculation
                      ? t.viewTexts.expenses.lockedByCalcHint(lock.calculation.number)
                      : t.viewTexts.expenses.lockedReimbursedHint;
                    const canDeleteExp = store.canDeleteExpense(exp);
                    return html`
                      <tr>
                        <td class="num-col" style="text-align: left;">${exp.date}</td>
                        <td>
                          <div>
                            <app-link
                              size="md"
                              variant="primary"
                              title="${t.viewTexts.expenses.openDetailsTitle}"
                              @click="${() => store.openExpenseDetail(exp.id)}"
                            >
                              ${exp.title}
                            </app-link>
                          </div>
                          <div class="sub-line">
                            ${t.expenses.categories[exp.category]}${exp.vendor ? ` · ${exp.vendor}` : ''}${author ? ` · ${author.name}` : ''}
                          </div>
                          ${attachedDocs.length > 0
                            ? html`
                                <div class="record-attachments-row">
                                  ${attachedDocs.map(
                                    (doc) => html`
                                      <button
                                        type="button"
                                        class="record-doc-chip"
                                        title="${doc.fileName}"
                                        @click="${() => (this.previewDoc = doc)}"
                                      >
                                        ${iconPaperclip(11)}
                                        <span>${doc.title}</span>
                                      </button>
                                    `
                                  )}
                                </div>
                              `
                            : ''}
                        </td>
                        <td>
                          <span style="color: ${exp.status === 'approved' || exp.status === 'reimbursed' ? 'var(--color-success)' : exp.status === 'rejected' ? 'var(--color-danger)' : 'var(--color-warning)'}; font-weight: 600;">
                            ${t.expenses.statuses[exp.status]}
                          </span>
                        </td>
                        <td class="num-col"><strong>${exp.amount.toLocaleString(t.common.locale)} ${sym}</strong></td>
                        <td style="text-align: right; white-space: nowrap;">
                          ${lock.locked
                            ? html`<span class="lock-hint-icon" title="${lockHint}">${iconLock(13)}</span>`
                            : ''}
                          <button
                            type="button"
                            class="mini-action-btn"
                            title="${t.viewTexts.expenses.openDetailsTitle}"
                            @click="${() => store.openExpenseDetail(exp.id)}"
                          >
                            ${iconEye(14)}
                          </button>
                          ${canDeleteExp
                            ? html`
                                <button
                                  type="button"
                                  class="mini-action-btn"
                                  title="${t.common.delete}"
                                  @click="${() => store.deleteExpense(exp.id)}"
                                >
                                  ${iconTrash(14)}
                                </button>
                              `
                            : ''}
                        </td>
                      </tr>
                    `;
                  })}
                </tbody>
              </table>
            </div>
          `}
    `;
  }

  private renderDiscussionsTab(
    t: ReturnType<typeof getTranslation>,
    task: Task,
    discussions: ProjectChatMessage[],
    canCreateChat: boolean
  ) {
    const userOptions = store.users.map((u) => ({ value: u.id, label: `${u.name} (${u.role})` }));
    const replyTarget = this.replyToId ? discussions.find((m) => m.id === this.replyToId) || null : null;
    const replyAuthor = replyTarget ? store.users.find((u) => u.id === replyTarget.senderId) : null;

    return html`
      ${discussions.length === 0
        ? html`<app-empty-state compact caption="${t.taskDetail.noDiscussions}"></app-empty-state>`
        : html`
            <div class="discussion-feed">
              ${discussions.map((msg) => {
                const sender = store.users.find((u) => u.id === msg.senderId);
                const msgChannel = store.chatChannels.find((c) => c.id === msg.channelId);
                const parent = msg.replyToId ? discussions.find((x) => x.id === msg.replyToId) : null;
                const parentAuthor = parent ? store.users.find((u) => u.id === parent.senderId) : null;
                const isEditing = this.editingMsgId === msg.id;

                return html`
                  <div class="msg-card">
                    <div class="msg-head">
                      <div class="msg-author-wrap">
                        ${sender
                          ? html`
                              <app-persona
                                size="24"
                                .initials="${sender.avatar}"
                                .presence="${effectivePresence(sender)}"
                                .tooltip="${sender.name}"
                                @click="${() => store.openEmployeeDetail(sender.id)}"
                              ></app-persona>
                            `
                          : html`<span class="avatar-sm">${msg.senderId.slice(0, 2).toUpperCase()}</span>`}
                        <span class="msg-author">${sender?.name || msg.senderId}</span>
                        <span aria-hidden="true" style="color: var(--text-muted);">·</span>
                        <span class="msg-time">${this.formatDateTime(msg.createdAt)}</span>
                        ${msgChannel
                          ? html`
                              <app-link
                                size="sm"
                                title="${t.taskDetail.openInChat}"
                                @click="${() => store.openProjectChat(task.projectId, msgChannel.id)}"
                              >
                                <span slot="icon-start">${iconHash(12)}</span>
                                <span>${msgChannel.name}</span>
                              </app-link>
                            `
                          : ''}
                        ${msg.editedAt ? html`<span class="msg-time">(${t.projectChat.edited})</span>` : ''}
                      </div>

                      ${(() => {
                        const canManageChat = store.canInProject('knowledge:chat:manage', task.projectId);
                        const canEditMsg = store.canInProject(
                          msg.senderId === store.currentUserId
                            ? 'knowledge:chat:create'
                            : 'knowledge:chat:manage',
                          task.projectId,
                          { ownerId: msg.senderId }
                        );
                        return html`
                          <div class="msg-actions">
                            ${canCreateChat
                              ? html`
                                  <button
                                    type="button"
                                    class="mini-action-btn"
                                    title="${t.projectChat.reply}"
                                    @click="${() => (this.replyToId = msg.id)}"
                                  >
                                    ${iconCornerUpLeft(13)}
                                  </button>
                                `
                              : ''}
                            ${canManageChat
                              ? html`
                                  <button
                                    type="button"
                                    class="mini-action-btn ${msg.pinned ? 'active' : ''}"
                                    title="${msg.pinned ? t.projectChat.unpin : t.projectChat.pin}"
                                    @click="${() => store.togglePinChatMessage(msg.id)}"
                                  >
                                    ${iconPin(13)}
                                  </button>
                                `
                              : ''}
                            ${canEditMsg
                              ? html`
                                  <button
                                    type="button"
                                    class="mini-action-btn"
                                    title="${t.projectChat.edit}"
                                    @click="${() => {
                                      this.editingMsgId = msg.id;
                                      this.editingMsgText = msg.text;
                                    }}"
                                  >
                                    ${iconEdit(13)}
                                  </button>
                                  <button
                                    type="button"
                                    class="mini-action-btn"
                                    title="${t.projectChat.delete}"
                                    @click="${() => store.deleteChatMessage(msg.id)}"
                                  >
                                    ${iconTrash(13)}
                                  </button>
                                `
                              : ''}
                          </div>
                        `;
                      })()}
                    </div>

                    ${parent
                      ? html`
                          <div class="reply-quote">
                            <strong>${parentAuthor?.name || parent.senderId}:</strong> ${parent.text.slice(0, 90)}
                          </div>
                        `
                      : ''}

                    ${isEditing
                      ? html`
                          <div style="display: flex; flex-direction: column; gap: 0.5rem;">
                            <app-textarea
                              rows="2"
                              .value="${this.editingMsgText}"
                              @input="${(e: CustomEvent<{ value: string }>) =>
                                (this.editingMsgText = eventValue(e))}"
                            ></app-textarea>
                            <div style="display: flex; gap: 0.5rem; justify-content: flex-end;">
                              <app-button
                                size="sm"
                                variant="ghost"
                                @click="${() => (this.editingMsgId = null)}"
                              >
                                ${t.projectChat.cancelEdit}
                              </app-button>
                              <app-button
                                size="sm"
                                variant="primary"
                                @click="${() => {
                                  store.updateChatMessage(msg.id, this.editingMsgText);
                                  this.editingMsgId = null;
                                }}"
                              >
                                ${t.projectChat.saveEdit}
                              </app-button>
                            </div>
                          </div>
                        `
                      : html`<div class="msg-text">${msg.text}</div>`}

                    <div class="reactions-row">
                      ${(msg.reactions || []).map((r) => {
                        const actorId = store.can('system:rbac:manage')
                          ? this.commentAuthorId
                          : store.currentUserId;
                        const isMine = r.userIds.includes(actorId);
                        return html`
                          <button
                            type="button"
                            class="reaction-btn ${isMine ? 'is-mine' : ''}"
                            ?disabled="${!canCreateChat}"
                            @click="${() => canCreateChat && store.toggleChatReaction(msg.id, r.emoji, actorId)}"
                          >
                            <span>${r.emoji}</span>
                            <span>${r.userIds.length}</span>
                          </button>
                        `;
                      })}
                      ${canCreateChat
                        ? QUICK_REACTIONS.filter((em) => !(msg.reactions || []).some((r) => r.emoji === em))
                            .slice(0, 3)
                            .map(
                              (em) => html`
                                <button
                                  type="button"
                                  class="reaction-btn"
                                  @click="${() =>
                                    store.toggleChatReaction(
                                      msg.id,
                                      em,
                                      store.can('system:rbac:manage')
                                        ? this.commentAuthorId
                                        : store.currentUserId
                                    )}"
                                >
                                  ${em}
                                </button>
                              `
                            )
                        : ''}
                    </div>
                  </div>
                `;
              })}
            </div>
          `}

      <!-- Comment Composer -->
      ${canCreateChat
        ? html`
            <div class="composer-box">
              ${replyTarget
                ? html`
                    <div class="composer-reply-banner">
                      <span>
                        ${t.projectChat.replyingTo} <strong>${replyAuthor?.name || replyTarget.senderId}</strong>:
                        ${replyTarget.text.slice(0, 70)}
                      </span>
                      <button
                        type="button"
                        class="mini-action-btn"
                        @click="${() => (this.replyToId = null)}"
                      >
                        ${iconX(13)}
                      </button>
                    </div>
                  `
                : ''}

              <app-textarea
                rows="2"
                placeholder="${t.taskDetail.discussionPlaceholder}"
                .value="${this.commentText}"
                @input="${(e: CustomEvent<{ value: string }>) => (this.commentText = eventValue(e))}"
                @keydown="${(e: KeyboardEvent) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    this.handleSendComment(task);
                  }
                }}"
              ></app-textarea>

              <div class="composer-controls">
                <div style="width: 240px; max-width: 100%;">
                  <app-select
                    size="sm"
                    label="${t.projectChat.actingAs}"
                    ?disabled="${!store.can('system:rbac:manage')}"
                    .value="${store.can('system:rbac:manage') ? this.commentAuthorId : store.currentUserId}"
                    .options="${userOptions}"
                    @change="${(e: CustomEvent<{ value: string }>) => (this.commentAuthorId = eventValue(e))}"
                  ></app-select>
                </div>

                <app-button
                  size="sm"
                  variant="primary"
                  ?disabled="${!this.commentText.trim()}"
                  @click="${() => this.handleSendComment(task)}"
                >
                  <span slot="icon-start">${iconSend(14)}</span>
                  <span>${t.taskDetail.sendComment}</span>
                </app-button>
              </div>
            </div>
          `
        : ''}
    `;
  }

  private handleAddTimeEntry(task: Task) {
    if (this.timeHours <= 0) return;
    const t = getTranslation(this.currentLang);
    const canPickTimeUser =
      store.can('system:rbac:manage') ||
      store.canInProject('time_expenses:time_entry:approve', task.projectId);
    const userId = canPickTimeUser
      ? this.timeUserId || task.assigneeId || store.users[0]?.id || 'user-1'
      : store.currentUserId;
    const documentIds = commitPendingAttachments({
      projectId: task.projectId,
      taskId: task.id,
      uploadedById: userId,
      category: 'report',
      tags: [t.viewTexts.attachments.tagTimeEntry, task.id],
      existingDocumentIds: this.timeDocumentIds,
      pendingFiles: this.timePendingFiles,
      description:
        this.timeDesc.trim() || t.viewTexts.attachments.defaultTimeDescription(task.id),
      versionNote: t.viewTexts.attachments.defaultTimeDescription(task.id),
    });
    store.addTimeEntry({
      taskId: task.id,
      projectId: task.projectId,
      userId,
      date: this.timeDate || new Date().toISOString().slice(0, 10),
      hours: this.timeHours,
      billable: this.timeBillable,
      category: this.timeCategory,
      status: 'logged',
      description: this.timeDesc.trim(),
      documentIds,
    });
    this.timeDesc = '';
    this.timeDocumentIds = [];
    this.timePendingFiles = [];
  }

  private handleAddExpense(task: Task) {
    if (!this.expTitle.trim()) return;
    const t = getTranslation(this.currentLang);
    const userId = this.expUserId || task.assigneeId || store.users[0]?.id || 'user-1';
    const documentIds = commitPendingAttachments({
      projectId: task.projectId,
      taskId: task.id,
      uploadedById: userId,
      category: 'act_invoice',
      tags: [t.viewTexts.attachments.tagExpense, task.id],
      existingDocumentIds: this.expDocumentIds,
      pendingFiles: this.expPendingFiles,
      description:
        this.expNotes.trim() ||
        t.viewTexts.attachments.defaultExpenseDescription(this.expTitle.trim()),
      versionNote: t.viewTexts.attachments.defaultExpenseDescription(this.expTitle.trim()),
    });
    store.addExpense({
      projectId: task.projectId,
      taskId: task.id,
      userId,
      date: this.expDate || new Date().toISOString().slice(0, 10),
      title: this.expTitle.trim(),
      category: this.expCategory,
      amount: Math.max(0, Number(this.expAmount) || 0),
      currency: this.expCurrency,
      billable: this.expBillable,
      status: 'pending',
      vendor: this.expVendor.trim() || undefined,
      notes: this.expNotes.trim() || t.viewTexts.taskDetail.taskExpenseNote(task.id),
      documentIds,
    });
    this.expTitle = '';
    this.expVendor = '';
    this.expNotes = '';
    this.expDocumentIds = [];
    this.expPendingFiles = [];
  }

  private handleSendComment(task: Task) {
    if (!this.commentText.trim()) return;
    const senderId = store.can('system:rbac:manage') ? this.commentAuthorId : store.currentUserId;
    store.addChatMessage({
      projectId: task.projectId,
      senderId,
      text: this.commentText.trim(),
      replyToId: this.replyToId || undefined,
      taskRefId: task.id,
    });
    this.commentText = '';
    this.replyToId = null;
  }

  private toggleSubtask(task: Task, subtaskId: string) {
    const next = task.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, completed: !s.completed } : s
    );
    store.updateTask({ ...task, subtasks: next });
  }

  private addSubtask(task: Task) {
    const title = this.newSubtaskTitle.trim();
    if (!title) return;
    const next = [
      ...task.subtasks,
      { id: `sub-${Date.now()}`, title, completed: false },
    ];
    store.updateTask({ ...task, subtasks: next });
    this.newSubtaskTitle = '';
  }

  private removeSubtask(task: Task, subtaskId: string) {
    const next = task.subtasks.filter((s) => s.id !== subtaskId);
    store.updateTask({ ...task, subtasks: next });
  }

  private renderTraceabilitySidebarCard(
    task: Task,
    t: ReturnType<typeof getTranslation>
  ) {
    const canEditTask = store.canInProject('tasks:task:edit', task.projectId, {
      isOwner: store.isTaskOwner(task),
    });
    const canViewKb = store.canInProject('knowledge:article:view', task.projectId);
    const linkedReqs = store.requirements.filter(
      (r) =>
        ((task.requirementIds || []).includes(r.id) || (r.linkedTaskIds || []).includes(task.id)) &&
        store.canInProject('tasks:requirement:view', r.projectId)
    );
    const linkedKbIds = new Set(task.knowledgeArticleIds || []);
    const linkedKbs = store.knowledgeArticles.filter(
      (a) =>
        (linkedKbIds.has(a.id) || (a.linkedTaskIds || []).includes(task.id)) &&
        (a.projectId
          ? store.canInProject('knowledge:article:view', a.projectId)
          : store.can('knowledge:article:view'))
    );

    const availableReqOptions = mapRequirementOptions(
      store.requirements.filter(
        (r) =>
          r.projectId === task.projectId &&
          !linkedReqs.some((lr) => lr.id === r.id) &&
          store.canInProject('tasks:requirement:view', r.projectId)
      ),
      t
    );
    const availableKbOptions = mapKnowledgeOptions(
      store.knowledgeArticles.filter(
        (a) =>
          !linkedKbs.some((la) => la.id === a.id) &&
          (a.projectId
            ? store.canInProject('knowledge:article:view', a.projectId)
            : store.can('knowledge:article:view'))
      ),
      t
    );

    return html`
      <app-section-card
        variant="tabbed"
        caption="${t.viewTexts.taskDetail.requirementsSectionTitle}"
      >
        <span slot="icon">${iconLayers(16)}</span>
        ${canViewKb
          ? html`
              <div slot="actions" style="display: flex; align-items: center; gap: 0.4rem;">
                <app-link
                  class="link-btn kb-icon-link"
                  size="md"
                  variant="primary"
                  title="${t.navigation.knowledgeBase}"
                  @click="${() => store.openKnowledgeBase({ scope: 'project', projectId: task.projectId })}"
                >
                  <span slot="start">${iconBookOpen(14)}</span>
                </app-link>
              </div>
            `
          : ''}

        <div class="trace-sidebar-block">
          <div class="trace-subhead">${t.viewTexts.taskDetail.linkedKnowledgeLabel} (${linkedKbs.length})</div>
          ${linkedKbs.length > 0
            ? html`
                <div class="trace-link-list">
                  ${linkedKbs.map(
                    (art) => html`
                      <div class="trace-link-item">
                        <button
                          type="button"
                          class="trace-link-main"
                          @click="${() =>
                            store.openKnowledgeBase({
                              scope: art.scope,
                              projectId: art.projectId || 'all',
                              companyId: art.companyId || 'all',
                              articleId: art.id,
                            })}"
                        >
                          ${iconBookOpen(13)}
                          <span class="trace-name" title="${art.title}">${art.title}</span>
                        </button>
                        ${canEditTask
                          ? html`
                              <button
                                type="button"
                                class="mini-action-btn"
                                title="${t.common.delete}"
                                @click="${() => this.unlinkKnowledge(task, art.id)}"
                              >
                                ${iconX(12)}
                              </button>
                            `
                          : ''}
                      </div>
                    `
                  )}
                </div>
              `
            : ''}
          ${availableKbOptions.length > 0 && canEditTask
            ? html`
                <app-entity-selector
                  size="sm"
                  placeholder="${t.viewTexts.taskDetail.attachKnowledgePlaceholder}"
                  .options="${availableKbOptions}"
                  value=""
                  @change="${(e: CustomEvent<{ value: string }>) => {
                    const id = eventValue(e);
                    if (id) this.linkKnowledge(task, id);
                  }}"
                ></app-entity-selector>
              `
            : ''}
        </div>
      </app-section-card>
    `;
  }

  private linkRequirement(task: Task, reqId: string) {
    const nextReqIds = Array.from(new Set([...(task.requirementIds || []), reqId]));
    store.updateTask({ ...task, requirementIds: nextReqIds });
    const req = store.requirements.find((r) => r.id === reqId);
    if (req && !(req.linkedTaskIds || []).includes(task.id)) {
      store.updateRequirement({
        ...req,
        linkedTaskIds: [...(req.linkedTaskIds || []), task.id],
      });
    }
  }

  private unlinkRequirement(task: Task, reqId: string) {
    const nextReqIds = (task.requirementIds || []).filter((id) => id !== reqId);
    store.updateTask({ ...task, requirementIds: nextReqIds });
    const req = store.requirements.find((r) => r.id === reqId);
    if (req && (req.linkedTaskIds || []).includes(task.id)) {
      store.updateRequirement({
        ...req,
        linkedTaskIds: (req.linkedTaskIds || []).filter((id) => id !== task.id),
      });
    }
  }

  private linkKnowledge(task: Task, kbId: string) {
    const nextKbIds = Array.from(new Set([...(task.knowledgeArticleIds || []), kbId]));
    store.updateTask({ ...task, knowledgeArticleIds: nextKbIds });
  }

  private unlinkKnowledge(task: Task, kbId: string) {
    const nextKbIds = (task.knowledgeArticleIds || []).filter((id) => id !== kbId);
    store.updateTask({ ...task, knowledgeArticleIds: nextKbIds });
    const art = store.knowledgeArticles.find((a) => a.id === kbId);
    if (art && (art.linkedTaskIds || []).includes(task.id)) {
      store.updateKnowledgeArticle({
        ...art,
        linkedTaskIds: (art.linkedTaskIds || []).filter((id) => id !== task.id),
      });
    }
  }
}