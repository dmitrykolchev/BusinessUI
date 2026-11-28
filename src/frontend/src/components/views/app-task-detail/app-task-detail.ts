import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import {
  ActivityLogItem,
  AnalysisSummary,
  DocumentItem,
  Project,
  ProjectChatMessage,
  Task,
  TaskAiClarificationMessage,
  TaskPriority,
  TaskStatus,
} from '../../../types';
import {
  iconActivity,
  iconBookOpen,
  iconChevronLeft,
  iconCornerUpLeft,
  iconDashboard,
  iconDiamond,
  iconDownload,
  iconEdit,
  iconFileText,
  iconFolder,
  iconHash,
  iconLayers,
  iconList,
  iconMessageSquare,
  iconPin,
  iconPlus,
  iconSend,
  iconTrash,
  iconX,
  iconZap,
} from '../../common/icons';
import { mapKnowledgeOptions } from '../../common/entity-selector-options';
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

type DetailTab = 'overview' | 'subtasks' | 'discussions' | 'timeline' | 'ai';
type TimelineFilter = 'all' | 'discussion' | 'audit';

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

  private syncState() {
    this.tasks = store.tasks.filter((tk) => store.canInProject('tasks:task:view', tk.projectId));
    this.currentLang = store.customization.language;
    this.storeVersion += 1;

    const candidate = store.detailTaskId || this.detailTaskId;
    if (candidate && this.tasks.some((tk) => tk.id === candidate)) {
      this.detailTaskId = candidate;
    } else {
      this.detailTaskId = this.tasks[0]?.id || '';
    }

    if (!store.users.some((u) => u.id === this.commentAuthorId)) {
      this.commentAuthorId = store.users[0]?.id || '';
    }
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

    // 2. Discussions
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
    const canViewChat = store.canInProject('knowledge:chat:view', task.projectId);
    const canCreateChat = store.canInProject('knowledge:chat:create', task.projectId);

    const project = store.projects.find((p) => p.id === task.projectId) || null;
    const assignee = store.users.find((u) => u.id === task.assigneeId) || null;
    const canViewProject = project ? store.canInProject('workspace:project:view', project.id) : false;
    const canViewEmployee = store.can('crm:employee:view');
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

    const timeline = this.buildTimeline(task, discussions, activityItems);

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
          canCreateChat,
          canUseTaskAi,
          discussions,
          timeline,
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
      canCreateChat: boolean;
      canUseTaskAi: boolean;
      discussions: ProjectChatMessage[];
      timeline: HistoryEvent[];
      doneSubtasks: number;
      subtaskPct: number;
      t: ReturnType<typeof getTranslation>;
    }
  ) {
    const {
      task,
      canEditTask,
      canViewChat,
      canCreateChat,
      canUseTaskAi,
      discussions,
      timeline,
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
              ? this.renderAiTab(task, discussions, t)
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
    _canUseTaskAi: boolean,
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

  private renderAiTab(
    task: Task,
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
    const linkedKbIds = new Set(task.knowledgeArticleIds || []);
    const linkedKbs = store.knowledgeArticles.filter(
      (a) =>
        (linkedKbIds.has(a.id) || (a.linkedTaskIds || []).includes(task.id)) &&
        (a.projectId
          ? store.canInProject('knowledge:article:view', a.projectId)
          : store.can('knowledge:article:view'))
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