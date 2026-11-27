import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { Project, Sprint, Task, TaskStatus } from '../../../types';
import { getTranslation } from '../../../i18n';
import { analyzeSprintHealth, computeSprintCapacity } from '../../../domain/sprints';
import styles from './app-kanban.css';
import {
  iconArrowUpRight,
  iconChevronDown,
  iconChevronUp,
  iconClock,
  iconPlus,
  iconRepeat,
} from '../../common/icons';
import { mapUserOptions } from '../../common/entity-selector-options';
import { eventValue } from '../../common/event-value';
import '../../common/app-button/app-button';
import '../../common/app-empty-state/app-empty-state';
import '../../common/app-select/app-select';
import '../../common/app-entity-selector/app-entity-selector';
import '../../common/app-card-footer/app-card-footer';
import '../../common/app-segmented-switch/app-segmented-switch';
import '../../common/app-status-chip/app-status-chip';
import { effectivePresence } from '../../../domain/presence-tokens';
import '../../common/app-persona/app-persona';

type KanbanMode = 'kanban' | 'sprint' | 'backlog';

const COLUMNS: { id: TaskStatus; color: string }[] = [
  { id: 'backlog', color: '#64748b' },
  { id: 'todo', color: '#0284c7' },
  { id: 'in_progress', color: '#f59e0b' },
  { id: 'review', color: '#8b5cf6' },
  { id: 'done', color: '#10b981' },
];

@customElement('app-kanban')
export class AppKanban extends LitElement {
  @state() private tasks: Task[] = [];
  @state() private currentLang = store.customization.language;
  @state() private draggedTaskId: string | null = null;
  @state() private dragOverColumn: TaskStatus | null = null;
  @state() private mode: KanbanMode = 'kanban';
  @state() private selectedSprintId: string = '';
  @state() private targetSprintId: string = '';

  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.syncState();
    this.unsubscribe = store.subscribe(() => {
      this.syncState();
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  private syncState() {
    this.tasks = store.getFilteredTasks();
    this.currentLang = store.customization.language;

    const proj =
      store.selectedProjectId !== 'all'
        ? store.projects.find((p) => p.id === store.selectedProjectId)
        : undefined;
    if (proj?.sprintMode === 'sprints') {
      const sprints = store.getProjectSprints(proj.id);
      if (!sprints.some((s) => s.id === this.selectedSprintId)) {
        const preferred =
          sprints.find((s) => s.status === 'active') ||
          sprints.find((s) => s.status === 'planning') ||
          sprints[sprints.length - 1];
        this.selectedSprintId = preferred?.id || '';
      }
      const plannable = sprints.filter((s) => s.status !== 'closed');
      if (!plannable.some((s) => s.id === this.targetSprintId)) {
        const defTarget =
          plannable.find((s) => s.status === 'planning') ||
          plannable.find((s) => s.status === 'active');
        this.targetSprintId = defTarget?.id || '';
      }
    } else {
      this.mode = 'kanban';
      this.selectedSprintId = '';
      this.targetSprintId = '';
    }
  }

  private moveBacklogOrder(projId: string, orderedIds: string[], index: number, delta: -1 | 1) {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= orderedIds.length) return;
    const copy = [...orderedIds];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    store.reorderBacklogTasks(projId, copy);
  }

  render() {
    const t = getTranslation(this.currentLang);
    const selectedProject: Project | undefined =
      store.selectedProjectId !== 'all'
        ? store.projects.find((p) => p.id === store.selectedProjectId)
        : undefined;
    const sprintEnabled = Boolean(
      selectedProject?.sprintMode === 'sprints' &&
        store.canInProject('tasks:sprint:view', selectedProject.id)
    );
    const effectiveMode: KanbanMode = sprintEnabled ? this.mode : 'kanban';
    const projectSprints = selectedProject ? store.getProjectSprints(selectedProject.id) : [];
    const activeSprint =
      projectSprints.find((s) => s.id === this.selectedSprintId) || projectSprints[0] || null;

    const displayedTasks =
      effectiveMode === 'sprint'
        ? activeSprint
          ? this.tasks.filter((tk) => tk.sprintId === activeSprint.id)
          : []
        : effectiveMode === 'backlog'
        ? this.tasks
            .filter((tk) => !tk.sprintId)
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        : this.tasks;

    return html`
      <div class="toolbar">
        <div class="filter-group">
          ${sprintEnabled
            ? html`
                <app-segmented-switch
                  size="sm"
                  .value="${effectiveMode}"
                  .options="${[
                    { value: 'kanban', label: t.kanban.modeKanban },
                    { value: 'sprint', label: t.kanban.modeSprintBoard },
                    { value: 'backlog', label: t.kanban.modeBacklog },
                  ]}"
                  @change="${(e: CustomEvent) =>
                    (this.mode = (eventValue(e) as KanbanMode) || 'kanban')}"
                ></app-segmented-switch>
              `
            : ''}

          <app-select
            size="sm"
            .value="${store.filterPriority}"
            .options="${[
              { value: 'all', label: t.kanban.filterAllPriorities(t.common.all) },
              { value: 'low', label: t.priority.low, color: '#64748b' },
              { value: 'medium', label: t.priority.medium, color: '#0284c7' },
              { value: 'high', label: t.priority.high, color: '#f59e0b' },
              { value: 'urgent', label: t.priority.urgent, color: '#ef4444' },
            ]}"
            @change="${(e: CustomEvent) => store.setFilterPriority(e.detail.value)}"
          ></app-select>

          <app-entity-selector
            size="sm"
            .options="${[
              { value: 'all', label: t.kanban.filterAllAssignees(t.common.all) },
              ...mapUserOptions(store.users, t),
            ]}"
            .value="${store.filterAssignee}"
            @change="${(e: CustomEvent) => store.setFilterAssignee(e.detail.value)}"
          ></app-entity-selector>

          ${store.filterPriority !== 'all' || store.filterAssignee !== 'all' || store.searchQuery
            ? html`
                <app-button
                  size="sm"
                  variant="ghost"
                  @click="${() => store.resetFilters()}"
                >
                  ${t.common.reset}
                </app-button>
              `
            : ''}
        </div>

        <div>
          <span style="font-size: 0.8125rem; color: var(--text-muted, #64748b);">
            ${t.common.total}: <strong class="tabular-nums" style="color: var(--text-primary, #f8fafc);">${displayedTasks.length}</strong> ${t.kanban.itemsCount}
          </span>
        </div>
      </div>

      ${effectiveMode === 'sprint' && selectedProject
        ? this.renderSprintSwimlane(selectedProject, projectSprints, activeSprint, t)
        : ''}

      ${effectiveMode === 'backlog' && selectedProject
        ? this.renderBacklogView(selectedProject, projectSprints, displayedTasks, t)
        : effectiveMode === 'sprint' && !activeSprint && selectedProject
        ? html`
            <div class="backlog-empty-wrap">
              <app-empty-state caption="${t.kanban.noActiveSprint}">
                <app-button
                  slot="action"
                  variant="primary"
                  @click="${() => store.openProjectSprintsTab(selectedProject.id)}"
                >
                  <span slot="icon-start">${iconRepeat(15)}</span>
                  <span>${t.kanban.openSprintsTabBtn}</span>
                </app-button>
              </app-empty-state>
            </div>
          `
        : this.renderColumnsBoard(
            displayedTasks,
            effectiveMode === 'sprint' ? activeSprint?.id : undefined,
            t
          )}
    `;
  }

  private renderSprintSwimlane(
    proj: Project,
    sprints: Sprint[],
    activeSprint: Sprint | null,
    t: ReturnType<typeof getTranslation>
  ) {
    if (!activeSprint) return '';
    const allProjTasks = store.tasks.filter((tk) => tk.projectId === proj.id);
    const spTasks = allProjTasks.filter((tk) => tk.sprintId === activeSprint.id);
    const cap = computeSprintCapacity(
      proj,
      activeSprint.startDate,
      activeSprint.endDate,
      store.users,
      store.absences,
      store.productionCalendars,
      store.customization.productionCalendarId
    );
    const health = analyzeSprintHealth(
      { ...activeSprint, capacityHours: cap.totalHours || activeSprint.capacityHours || 0 },
      spTasks,
      allProjTasks
    );

    return html`
      <div class="sprint-swimlane-bar">
        <div class="sprint-swimlane-left">
          <div class="sprint-selector-wrap">
            <app-select
              size="sm"
              .value="${activeSprint.id}"
              .options="${sprints.map((sp) => ({
                value: sp.id,
                label: `#${sp.number} ${sp.name} (${sp.startDate.slice(5)}..${sp.endDate.slice(5)})`,
              }))}"
              @change="${(e: CustomEvent) => (this.selectedSprintId = eventValue(e))}"
            ></app-select>
          </div>
          <app-status-chip domain="sprint" status="${activeSprint.status}" size="sm"></app-status-chip>
          ${activeSprint.goal
            ? html`
                <span class="sprint-goal-inline">
                  <strong>${t.kanban.sprintGoalPrefix}</strong> ${activeSprint.goal}
                </span>
              `
            : ''}
        </div>

        <div class="sprint-swimlane-right">
          <span class="sprint-cap-pill ${health.isOvercommitted ? 'is-over' : ''}">
            ${t.kanban.sprintCapacityLine(health.committedHours, health.capacityHours)}
          </span>
          <app-button
            size="sm"
            variant="outline"
            @click="${() => store.openProjectSprintsTab(proj.id)}"
          >
            <span slot="icon-start">${iconRepeat(14)}</span>
            <span>${t.kanban.openSprintsTabBtn}</span>
          </app-button>
        </div>
      </div>
    `;
  }

  private renderBacklogView(
    proj: Project,
    sprints: Sprint[],
    backlogTasks: Task[],
    t: ReturnType<typeof getTranslation>
  ) {
    const plannableSprints = sprints.filter((s) => s.status !== 'closed');
    const canPlan = store.canInProject('tasks:sprint:plan', proj.id);
    const orderedIds = backlogTasks.map((tk) => tk.id);

    return html`
      <div class="backlog-shell">
        <div class="backlog-header-bar">
          <div class="backlog-title-group">
            <h2 class="backlog-heading">${t.kanban.backlogTitle}</h2>
            <span class="column-count">${backlogTasks.length}</span>
          </div>
          <div class="backlog-controls">
            ${plannableSprints.length > 0
              ? html`
                  <div class="backlog-target-select">
                    <app-select
                      size="sm"
                      .value="${this.targetSprintId}"
                      .options="${plannableSprints.map((sp) => ({
                        value: sp.id,
                        label: `${t.kanban.targetSprintLabel}: #${sp.number} ${sp.name}`,
                      }))}"
                      @change="${(e: CustomEvent) => (this.targetSprintId = eventValue(e))}"
                    ></app-select>
                  </div>
                `
              : html`<span class="backlog-hint">${t.kanban.noPlanningSprintHint}</span>`}
            <app-button
              size="sm"
              variant="outline"
              @click="${() => store.openProjectSprintsTab(proj.id)}"
            >
              <span slot="icon-start">${iconRepeat(14)}</span>
              <span>${t.kanban.openSprintsTabBtn}</span>
            </app-button>
          </div>
        </div>

        ${backlogTasks.length === 0
          ? html`<app-empty-state caption="${t.kanban.backlogEmpty}"></app-empty-state>`
          : html`
              <div class="backlog-list">
                ${backlogTasks.map((task, idx) => {
                  const assignee = store.users.find((u) => u.id === task.assigneeId);
                  return html`
                    <div class="backlog-row">
                      <div class="backlog-row-main">
                        <span class="card-key">${task.id}</span>
                        <app-status-chip domain="task" status="${task.status}" size="sm"></app-status-chip>
                        <app-status-chip domain="priority" status="${task.priority}" size="sm"></app-status-chip>
                        <button
                          type="button"
                          class="backlog-task-link"
                          @click="${() => store.openTaskDetail(task.id)}"
                        >
                          ${task.title}
                        </button>
                      </div>
                      <div class="backlog-row-right">
                        <span class="backlog-est mono">${task.estimatedHours}${t.viewTexts.sprints.hoursUnit}</span>
                        <span class="backlog-assignee">${assignee ? assignee.name : t.taskModal.unassigned}</span>
                        <app-button
                          size="sm"
                          variant="icon"
                          title="${t.taskDetail.openFullPage}"
                          @click="${() => store.openTaskDetail(task.id)}"
                        >
                          <span slot="start">${iconArrowUpRight(14)}</span>
                        </app-button>
                        ${canPlan
                          ? html`
                              <app-button
                                size="sm"
                                variant="icon"
                                ?disabled="${idx === 0}"
                                title="${t.viewTexts.sprints.moveUpTitle}"
                                @click="${() => this.moveBacklogOrder(proj.id, orderedIds, idx, -1)}"
                              >
                                <span slot="start">${iconChevronUp(14)}</span>
                              </app-button>
                              <app-button
                                size="sm"
                                variant="icon"
                                ?disabled="${idx === backlogTasks.length - 1}"
                                title="${t.viewTexts.sprints.moveDownTitle}"
                                @click="${() => this.moveBacklogOrder(proj.id, orderedIds, idx, 1)}"
                              >
                                <span slot="start">${iconChevronDown(14)}</span>
                              </app-button>
                              ${this.targetSprintId
                                ? html`
                                    <app-button
                                      size="sm"
                                      variant="primary"
                                      @click="${() => store.assignTaskToSprint(task.id, this.targetSprintId)}"
                                    >
                                      <span slot="icon-start">${iconPlus(14)}</span>
                                      <span>${t.kanban.moveToSprintBtn}</span>
                                    </app-button>
                                  `
                                : ''}
                            `
                          : ''}
                      </div>
                    </div>
                  `;
                })}
              </div>
            `}
      </div>
    `;
  }

  private renderColumnsBoard(
    tasks: Task[],
    sprintIdForCreate: string | undefined,
    t: ReturnType<typeof getTranslation>
  ) {
    return html`
      <div class="board-container">
        ${COLUMNS.map((col) => {
          const colTasks = tasks.filter((task) => task.status === col.id);
          const colName = (t.status as Record<string, string>)[col.id] || col.id;

          return html`
            <div
              class="column ${this.dragOverColumn === col.id ? 'drag-over' : ''}"
              @dragover="${(e: DragEvent) => this.handleDragOver(e, col.id)}"
              @dragleave="${this.handleDragLeave}"
              @drop="${(e: DragEvent) => this.handleDrop(e, col.id)}"
            >
              <div class="column-header">
                <div class="column-title-group">
                  <span class="status-indicator" style="background-color: ${col.color};"></span>
                  <span class="column-name">${colName}</span>
                  <span class="column-count">${colTasks.length}</span>
                </div>
                ${(store.selectedProjectId === 'all'
                  ? store.canInAnyProject('tasks:task:create')
                  : store.canInProject('tasks:task:create', store.selectedProjectId))
                  ? html`
                      <button
                        class="add-task-quick-btn"
                        @click="${() =>
                          store.openCreateTaskModal({
                            status: col.id,
                            sprintId: sprintIdForCreate,
                          })}"
                        title="${t.kanban.addTask}"
                      >
                        ${iconPlus(16)}
                      </button>
                    `
                  : ''}
              </div>

              <div class="card-list">
                ${colTasks.length === 0
                  ? html`<div class="empty-column-msg">${t.kanban.emptyColumn}</div>`
                  : colTasks.map((task) => {
                      const assignee = store.users.find((u) => u.id === task.assigneeId);
                      const completedSubtasks = task.subtasks.filter((s) => s.completed).length;
                      const progressPct =
                        task.subtasks.length > 0 ? (completedSubtasks / task.subtasks.length) * 100 : task.status === 'done' ? 100 : 0;
                      const canEditTask = store.canInProject('tasks:task:edit', task.projectId, {
                        isOwner: store.isTaskOwner(task),
                      });

                      return html`
                        <div
                          class="task-card ${this.draggedTaskId === task.id ? 'dragging' : ''}"
                          draggable="${canEditTask ? 'true' : 'false'}"
                          @dragstart="${(e: DragEvent) => canEditTask && this.handleDragStart(e, task.id)}"
                          @dragend="${this.handleDragEnd}"
                          @click="${() => store.openTaskDetail(task.id)}"
                        >
                          <div class="card-header">
                            <span class="card-key">${task.id}</span>
                            <span class="priority-indicator priority-${task.priority}">
                              ${(t.priority as Record<string, string>)[task.priority] || task.priority}
                            </span>
                          </div>

                          <div class="card-title">${task.title}</div>

                          ${task.description ? html`<div class="card-desc">${task.description}</div>` : ''}

                          ${task.tags.length > 0
                            ? html`
                                <div class="card-tags">
                                  ${task.tags.map((tag) => html`<span class="tag-badge">${tag}</span>`)}
                                </div>
                              `
                            : ''}

                          ${task.subtasks.length > 0
                            ? html`
                                <div class="progress-bar-container" title="${t.kanban.subtasksProgress(completedSubtasks, task.subtasks.length)}">
                                  <div class="progress-bar-fill" style="width: ${progressPct}%"></div>
                                </div>
                              `
                            : ''}

                          <app-card-footer>
                            <span slot="start" class="date-info">
                              ${iconClock(12)}
                              <span>${task.dueDate.slice(5)}</span>
                            </span>
                            ${assignee
                              ? html`
                                  <app-persona
                                    slot="end"
                                    size="24"
                                    .initials="${assignee.avatar}"
                                    .presence="${effectivePresence(assignee)}"
                                    .tooltip="${assignee.name}"
                                    @click="${(e: Event) => {
                                      e.stopPropagation();
                                      store.openEmployeeDetail(assignee.id);
                                    }}"
                                  ></app-persona>
                                `
                              : html`
                                  <app-persona
                                    slot="end"
                                    size="24"
                                    .initials="${'?'}"
                                    .tooltip="${t.kanban.unassignedTooltip}"
                                    .interactive="${false}"
                                    .personaDisabled="${true}"
                                  ></app-persona>
                                `}
                          </app-card-footer>
                        </div>
                      `;
                    })}
              </div>
            </div>
          `;
        })}
      </div>
    `;
  }

  private handleDragStart(e: DragEvent, taskId: string) {
    const task = store.tasks.find((tk) => tk.id === taskId);
    if (
      !task ||
      !store.canInProject('tasks:task:edit', task.projectId, { isOwner: store.isTaskOwner(task) })
    ) {
      e.preventDefault();
      return;
    }
    this.draggedTaskId = taskId;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', taskId);
    }
  }

  private handleDragEnd() {
    this.draggedTaskId = null;
    this.dragOverColumn = null;
  }

  private handleDragOver(e: DragEvent, colId: TaskStatus) {
    if (!this.draggedTaskId) return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    this.dragOverColumn = colId;
  }

  private handleDragLeave() {
    this.dragOverColumn = null;
  }

  private handleDrop(e: DragEvent, colId: TaskStatus) {
    e.preventDefault();
    this.dragOverColumn = null;
    const taskId = e.dataTransfer?.getData('text/plain') || this.draggedTaskId;
    if (taskId) {
      const task = store.tasks.find((tk) => tk.id === taskId);
      if (
        task &&
        store.canInProject('tasks:task:edit', task.projectId, { isOwner: store.isTaskOwner(task) })
      ) {
        store.moveTaskStatus(taskId, colId);
      }
    }
  }
}

