import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { DocumentItem, Task, TaskDependency, TaskPriority, TaskStatus } from '../../../types';
import { getTranslation } from '../../../i18n';
import { iconArrowUpRight, iconBookOpen, iconDownload, iconX } from '../icons';
import styles from './app-task-modal.css';
import '../app-modal/app-modal';
import '../app-confirm-dialog/app-confirm-dialog';
import '../app-badge/app-badge';
import '../app-button/app-button';
import '../app-document-previewer/app-document-previewer';
import '../app-input/app-input';
import '../app-textarea/app-textarea';
import '../app-select/app-select';
import '../app-switch/app-switch';
import '../app-entity-selector/app-entity-selector';
import '../app-project-attachments/app-project-attachments';
import { mapKnowledgeOptions, mapProjectOptions, mapUserOptions } from '../entity-selector-options';
import { eventValue } from '../event-value';
import { downloadDocumentFile } from '../document-utils';
import {
} from '../app-project-attachments/app-project-attachments';
import '../app-date-input/app-date-input';
import '../app-number-input/app-number-input';
import '../app-combobox/app-combobox';
import '../app-draggable-list/app-draggable-list';

@customElement('app-task-modal')
export class AppTaskModal extends LitElement {
  @state() private isOpen: boolean = false;
  @state() private editingTask: Task | null = null;
  @state() private confirmDeleteOpen = false;
  @state() private confirmRemoveSubtaskId: string | null = null;
  @state() private currentLang = store.customization.language;

  // Form fields
  @state() private taskTitle: string = '';
  @state() private description: string = '';
  @state() private projectId: string = '';
  @state() private sprintId: string = '';
  @state() private status: TaskStatus = 'todo';
  @state() private priority: TaskPriority = 'medium';
  @state() private assigneeId: string = '';
  @state() private startDate: string = '';
  @state() private dueDate: string = '';
  @state() private estimatedHours: number = 8;
  @state() private loggedHours: number = 0;
  @state() private tags: string[] = [];
  @state() private subtasks: { id: string; title: string; completed: boolean }[] = [];
  @state() private newSubtaskText: string = '';
  @state() private errors: Record<string, string> = {};
  @state() private requirementIds: string[] = [];
  @state() private knowledgeArticleIds: string[] = [];
  @state() private isMilestone: boolean = false;
  @state() private dependencies: TaskDependency[] = [];

  // Quick Time Entry & Task Expense inline state
  @state() private previewDoc: DocumentItem | null = null;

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
    this.currentLang = store.customization.language;
    const wasOpen = this.isOpen;
    this.isOpen = store.isTaskModalOpen;

    if (this.isOpen && !wasOpen) {
      if (store.editingTask) {
        this.editingTask = store.editingTask;
        this.taskTitle = this.editingTask.title;
        this.description = this.editingTask.description;
        this.projectId = this.editingTask.projectId;
        this.sprintId = this.editingTask.sprintId || '';
        this.status = this.editingTask.status;
        this.priority = this.editingTask.priority;
        this.assigneeId = this.editingTask.assigneeId;
        this.startDate = this.editingTask.startDate;
        this.dueDate = this.editingTask.dueDate;
        this.estimatedHours = this.editingTask.estimatedHours;
        this.loggedHours = this.editingTask.loggedHours;
        this.tags = [...this.editingTask.tags];
        this.subtasks = [...this.editingTask.subtasks];
        const taskId = this.editingTask.id;
        const reqsFromLinks = store.requirements
          .filter((r) => (r.linkedTaskIds || []).includes(taskId))
          .map((r) => r.id);
        const kbsFromLinks = store.knowledgeArticles
          .filter((k) => (k.linkedTaskIds || []).includes(taskId))
          .map((k) => k.id);
        this.requirementIds = Array.from(
          new Set([...(this.editingTask.requirementIds || []), ...reqsFromLinks])
        );
        this.knowledgeArticleIds = Array.from(
          new Set([...(this.editingTask.knowledgeArticleIds || []), ...kbsFromLinks])
        );
        this.isMilestone = Boolean(this.editingTask.isMilestone);
        this.dependencies = (this.editingTask.dependencies || []).map((d) => ({ ...d }));
      } else {
        this.editingTask = null;
        this.taskTitle = '';
        this.description = '';
        this.projectId = store.selectedProjectId !== 'all' ? store.selectedProjectId : (store.projects[0]?.id || '');
        const initProj = store.projects.find((p) => p.id === this.projectId);
        this.sprintId = initProj?.sprintMode === 'sprints' ? (store.newTaskDefaultSprintId || '') : '';
        this.status = store.newTaskDefaultStatus;
        this.priority = 'medium';
        this.assigneeId = store.users[0]?.id || '';
        this.startDate = store.newTaskDefaultDate || new Date().toISOString().slice(0, 10);
        const due = new Date();
        due.setDate(due.getDate() + 5);
        this.dueDate = due.toISOString().slice(0, 10);
        this.estimatedHours = 16;
        this.loggedHours = 0;
        this.tags = ['Dev'];
        this.subtasks = [];
        this.requirementIds = [];
        this.knowledgeArticleIds = [];
        this.isMilestone = false;
        this.dependencies = [];
      }
      this.errors = {};
    }
  }

  render() {
    const t = getTranslation(this.currentLang);

    const accessibleProjects = store.getAccessibleProjects().filter((p) =>
      this.editingTask
        ? store.canInProject('tasks:task:view', p.id)
        : store.canInProject('tasks:task:create', p.id)
    );
    const projectOptions = mapProjectOptions(
      accessibleProjects.length > 0 ? accessibleProjects : store.getAccessibleProjects(),
      t
    );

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

    const assigneeOptions = mapUserOptions(store.users, t);

    const availableTags = ['Dev', 'Frontend', 'Backend', 'Design', 'Architecture', 'Security', 'Performance', 'QA', 'API'];

    const canEditTask = this.editingTask
      ? store.canInProject('tasks:task:edit', this.editingTask.projectId, {
          isOwner: store.isTaskOwner(this.editingTask),
        })
      : store.canInProject('tasks:task:create', this.projectId);
    const canDeleteTask = this.editingTask
      ? store.canInProject('tasks:task:delete', this.editingTask.projectId, {
          isOwner: store.isTaskOwner(this.editingTask),
        })
      : false;




    const availableKbOptions = mapKnowledgeOptions(
      store.knowledgeArticles.filter(
        (k) =>
          !this.knowledgeArticleIds.includes(k.id) &&
          (k.projectId
            ? store.canInProject('knowledge:article:view', k.projectId)
            : store.can('knowledge:article:view'))
      ),
      t
    );
    const selectedKbs = store.knowledgeArticles.filter(
      (k) =>
        this.knowledgeArticleIds.includes(k.id) &&
        (k.projectId
          ? store.canInProject('knowledge:article:view', k.projectId)
          : store.can('knowledge:article:view'))
    );






    return html`
      <app-modal
        ?open="${this.isOpen}"
        size="lg"
        @close="${() => store.closeTaskModal()}"
      >
        <span slot="title">
          ${this.editingTask ? t.taskModal.editTitle : t.taskModal.createTitle}
        </span>

        <div class="form-grid">
          <div class="col-span-2">
            <app-input
              label="${t.taskModal.titleLabel}"
              placeholder="${t.taskModal.titlePlaceholder}"
              .value="${this.taskTitle}"
              required
              error="${this.errors.title || ''}"
              @input="${(e: Event) => { const v = this.readVal(e); if (v !== undefined) this.taskTitle = String(v); }}"
            ></app-input>
          </div>

          <div class="col-span-2">
            <app-textarea
              label="${t.taskModal.descLabel}"
              placeholder="${t.taskModal.descPlaceholder}"
              .value="${this.description}"
              rows="3"
              @input="${(e: Event) => { const v = this.readVal(e); if (v !== undefined) this.description = String(v); }}"
            ></app-textarea>
          </div>

          <div>
            <app-entity-selector
              label="${t.taskModal.projectLabel}"
              .value="${this.projectId}"
              .options="${projectOptions}"
              @change="${(e: Event) => {
                const v = this.readVal(e);
                if (v !== undefined) {
                  this.projectId = String(v);
                  const nextProj = store.projects.find((p) => p.id === this.projectId);
                  if (nextProj?.sprintMode !== 'sprints') {
                    this.sprintId = '';
                  } else if (
                    this.sprintId &&
                    !store.sprints.some((s) => s.id === this.sprintId && s.projectId === this.projectId)
                  ) {
                    this.sprintId = '';
                  }
                }
              }}"
            ></app-entity-selector>
          </div>

          <div>
            <app-entity-selector
              label="${t.taskModal.assigneeLabel}"
              placeholder="${t.taskModal.unassigned}"
              clearable
              .value="${this.assigneeId}"
              .options="${assigneeOptions}"
              @change="${(e: Event) => { const v = this.readVal(e); if (v !== undefined) this.assigneeId = String(v); }}"
            ></app-entity-selector>
          </div>

          <div>
            <app-select
              label="${t.taskModal.statusLabel}"
              .value="${this.status}"
              .options="${statusOptions}"
              @change="${(e: Event) => { const v = this.readVal(e); if (v !== undefined) this.status = String(v) as TaskStatus; }}"
            ></app-select>
          </div>

          <div>
            <app-select
              label="${t.taskModal.priorityLabel}"
              .value="${this.priority}"
              .options="${priorityOptions}"
              @change="${(e: Event) => { const v = this.readVal(e); if (v !== undefined) this.priority = String(v) as TaskPriority; }}"
            ></app-select>
          </div>

          <div>
            <app-date-input
              label="${t.taskModal.startDate}"
              .value="${this.startDate}"
              @change="${(e: Event) => { const v = this.readVal(e); if (v !== undefined) this.startDate = String(v); }}"
            ></app-date-input>
          </div>

          <div>
            <app-date-input
              label="${t.taskModal.dueDate}"
              .value="${this.dueDate}"
              @change="${(e: Event) => { const v = this.readVal(e); if (v !== undefined) this.dueDate = String(v); }}"
            ></app-date-input>
          </div>

          <div>
            <app-number-input
              label="${t.taskModal.estimatedHours}"
              .value="${this.estimatedHours}"
              min="1"
              max="200"
              unit="${t.viewTexts.timeTracking.hoursUnit}"
              @change="${(e: Event) => { const v = this.readVal(e); if (v !== undefined) this.estimatedHours = Number(v); }}"
            ></app-number-input>
          </div>

          <div class="col-span-2 milestone-switch-wrap">
            <app-switch
              size="md"
              frame="transparent"
              .checked="${this.isMilestone}"
              label="${t.viewTexts.taskModal.isMilestoneLabel}"
              @change="${(e: CustomEvent<{ checked: boolean }>) => {
                this.isMilestone = Boolean(e.detail?.checked);
                if (this.isMilestone && this.startDate) {
                  this.dueDate = this.startDate;
                }
              }}"
            ></app-switch>
            <div class="milestone-hint">${t.viewTexts.taskModal.isMilestoneHint}</div>
          </div>

          <div class="col-span-2">
            <app-combobox
              label="${t.taskModal.tagsLabel}"
              .items="${availableTags}"
              .selected="${this.tags}"
              @change="${(e: CustomEvent) => (this.tags = e.detail.selected)}"
            ></app-combobox>
          </div>

          <div>
            <app-entity-selector
              label="${t.viewTexts.taskModal.linkedKnowledgeLabel}"
              placeholder="${t.viewTexts.taskModal.attachKnowledgePlaceholder}"
              .options="${availableKbOptions}"
              value=""
              @change="${(e: CustomEvent<{ value: string }>) => {
                const kbId = eventValue(e);
                if (kbId && !this.knowledgeArticleIds.includes(kbId)) {
                  this.knowledgeArticleIds = [...this.knowledgeArticleIds, kbId];
                }
              }}"
            ></app-entity-selector>
            ${selectedKbs.length > 0
              ? html`
                  <div class="modal-links-chips">
                    ${selectedKbs.map(
                      (kb) => html`
                        <span class="modal-link-chip">
                          ${iconBookOpen(11)}
                          <span>${kb.title}</span>
                          <button
                            type="button"
                            class="modal-chip-remove"
                            title="${t.common.delete}"
                            @click="${() => {
                              this.knowledgeArticleIds = this.knowledgeArticleIds.filter(
                                (id) => id !== kb.id
                              );
                            }}"
                          >
                            ${iconX(11)}
                          </button>
                        </span>
                      `
                    )}
                  </div>
                `
              : ''}
          </div>

          <div class="col-span-2 subtasks-section">
            <div class="section-title">${t.taskModal.subtasksLabel} (${this.subtasks.filter((s) => s.completed).length}/${this.subtasks.length})</div>
            <app-draggable-list
              .items="${this.subtasks.map((s) => ({ value: s.id, label: s.title, checked: s.completed }))}"
              @item-toggle="${(e: CustomEvent<{ value: string }>) => this.toggleSubtask(e.detail.value)}"
              @item-remove="${(e: CustomEvent<{ value: string }>) => this.requestRemoveSubtask(e.detail.value)}"
              @list-reorder="${(e: CustomEvent<{ items: { value: string; label: string; checked?: boolean }[] }>) => {
                const byId = new Map(this.subtasks.map((s) => [s.id, s]));
                this.subtasks = e.detail.items.map((it) => byId.get(it.value)!).filter(Boolean);
              }}"
            ></app-draggable-list>
            <div class="add-subtask-row">
              <app-input
                class="add-subtask-input-field"
                placeholder="${t.taskModal.subtaskPlaceholder}"
                .value="${this.newSubtaskText}"
                @input="${(e: Event) => { const v = this.readVal(e); if (v !== undefined) this.newSubtaskText = String(v); }}"
                @keydown="${(e: KeyboardEvent) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    this.addSubtask();
                  }
                }}"
              ></app-input>
              <app-button size="md" variant="secondary" @click="${this.addSubtask}">
                ${t.taskModal.addSubtask}
              </app-button>
            </div>
          </div>

        </div>

        <div slot="footer">
          ${this.editingTask
            ? html`
                ${canDeleteTask
                  ? html`
                      <app-button
                        variant="danger"
                        @click="${this.handleDelete}"
                      >
                        ${t.common.delete}
                      </app-button>
                    `
                  : ''}
                <app-button
                  variant="outline"
                  style="margin-right: auto;"
                  @click="${() => {
                    const id = this.editingTask?.id;
                    if (!id) return;
                    store.closeTaskModal();
                    store.openTaskDetail(id);
                  }}"
                >
                  <span slot="icon-start">${iconArrowUpRight(14)}</span>
                  <span>${t.taskDetail.openFullPage}</span>
                </app-button>
              `
            : ''}
          <app-button variant="ghost" @click="${() => store.closeTaskModal()}">
            ${t.common.cancel}
          </app-button>
          ${this.editingTask
            ? canEditTask
              ? html`
                  <app-button variant="primary" @click="${this.handleSave}">
                    ${t.common.save}
                  </app-button>
                `
              : ''
            : canEditTask
            ? html`
                <app-button variant="primary" @click="${this.handleSave}">
                  ${t.common.create}
                </app-button>
              `
            : ''}
        </div>
      </app-modal>
      <app-confirm-dialog
        .open="${this.confirmDeleteOpen}"
        size="sm"
        caption="${t.viewTexts.confirmDialogs.taskDelete.title}"
        action="${t.viewTexts.confirmDialogs.taskDelete.action(this.editingTask?.title || '')}"
        result="${t.viewTexts.confirmDialogs.taskDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.confirmDeleteOpen = false)}"
        @confirm="${() => this.doDelete()}"
      ></app-confirm-dialog>
      <app-confirm-dialog
        .open="${Boolean(this.confirmRemoveSubtaskId)}"
        size="sm"
        caption="${t.viewTexts.confirmDialogs.subtaskDelete.title}"
        action="${t.viewTexts.confirmDialogs.subtaskDelete.action(
          (this.subtasks.find((s) => s.id === this.confirmRemoveSubtaskId) || { title: '' }).title
        )}"
        result="${t.viewTexts.confirmDialogs.subtaskDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.confirmRemoveSubtaskId = null)}"
        @confirm="${() => this.doRemoveSubtask()}"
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

  private addSubtask() {
    if (!this.newSubtaskText.trim()) return;
    this.subtasks = [
      ...this.subtasks,
      {
        id: `sub-${Date.now()}`,
        title: this.newSubtaskText.trim(),
        completed: false,
      },
    ];
    this.newSubtaskText = '';
  }

  private toggleSubtask(id: string) {
    this.subtasks = this.subtasks.map((s) => (s.id === id ? { ...s, completed: !s.completed } : s));
  }

  private requestRemoveSubtask(id: string) {
    this.confirmRemoveSubtaskId = id;
  }

  private doRemoveSubtask() {
    const id = this.confirmRemoveSubtaskId;
    if (id) {
      this.subtasks = this.subtasks.filter((s) => s.id !== id);
    }
    this.confirmRemoveSubtaskId = null;
  }



  private handleSave() {
    if (!this.taskTitle.trim()) {
      this.errors = { title: getTranslation(this.currentLang).common.required };
      return;
    }

    const effectiveStart = this.startDate || new Date().toISOString().slice(0, 10);
    const effectiveDue = this.isMilestone
      ? effectiveStart
      : this.dueDate && this.dueDate >= effectiveStart
      ? this.dueDate
      : effectiveStart;

    let savedTaskId = this.editingTask?.id || '';

    const targetProj = store.projects.find((p) => p.id === this.projectId);
    const effectiveSprintId =
      targetProj?.sprintMode === 'sprints' ? this.sprintId || undefined : undefined;
    const canPlanSprint = store.canInProject('tasks:sprint:plan', this.projectId);

    if (this.editingTask) {
      const sameProject = this.editingTask.projectId === this.projectId;
      const prevSprintId = this.editingTask.sprintId || undefined;
      store.updateTask({
        ...this.editingTask,
        title: this.taskTitle.trim(),
        description: this.description.trim(),
        projectId: this.projectId,
        sprintId: sameProject ? prevSprintId : effectiveSprintId,
        status: this.status,
        priority: this.priority,
        assigneeId: this.assigneeId,
        startDate: effectiveStart,
        dueDate: effectiveDue,
        estimatedHours: this.estimatedHours,
        loggedHours: this.loggedHours,
        tags: this.tags,
        subtasks: this.subtasks,
        isMilestone: this.isMilestone,
        dependencies: this.dependencies.map((d) => ({ ...d })),
        requirementIds: [...this.requirementIds],
        knowledgeArticleIds: [...this.knowledgeArticleIds],
      });
      if (sameProject && canPlanSprint && prevSprintId !== effectiveSprintId) {
        store.assignTaskToSprint(this.editingTask.id, effectiveSprintId);
      }
    } else {
      const created = store.addTask({
        title: this.taskTitle.trim(),
        description: this.description.trim(),
        projectId: this.projectId,
        sprintId: effectiveSprintId,
        status: this.status,
        priority: this.priority,
        assigneeId: this.assigneeId,
        startDate: effectiveStart,
        dueDate: effectiveDue,
        estimatedHours: this.estimatedHours,
        loggedHours: this.loggedHours,
        tags: this.tags,
        subtasks: this.subtasks,
        isMilestone: this.isMilestone,
        dependencies: this.dependencies.map((d) => ({ ...d })),
        requirementIds: [...this.requirementIds],
        knowledgeArticleIds: [...this.knowledgeArticleIds],
      });
      if (!created) return;
      savedTaskId = created.id;
    }

    if (savedTaskId) {
      const reqSet = new Set(this.requirementIds);
      for (const req of store.requirements) {
        const hasLink = (req.linkedTaskIds || []).includes(savedTaskId);
        const shouldHave = reqSet.has(req.id);
        if (shouldHave && !hasLink) {
          store.updateRequirement({
            ...req,
            linkedTaskIds: [...(req.linkedTaskIds || []), savedTaskId],
          });
        } else if (!shouldHave && hasLink) {
          store.updateRequirement({
            ...req,
            linkedTaskIds: (req.linkedTaskIds || []).filter((id) => id !== savedTaskId),
          });
        }
      }
    }

    store.closeTaskModal();
  }

  private readVal(e: Event): string | number | undefined {
    const detail = (e as CustomEvent).detail;
    if (detail && typeof detail.value === 'string' || (detail && typeof detail.value === 'number')) {
      return detail.value;
    }
    const target = e.composedPath()[0] as HTMLInputElement | null;
    return target && typeof target.value === 'string' ? target.value : undefined;
  }

  private handleDelete() {
    if (!this.editingTask) return;
    this.confirmDeleteOpen = true;
  }

  private doDelete() {
    if (!this.editingTask) return;
    store.deleteTask(this.editingTask.id);
    this.confirmDeleteOpen = false;
    store.closeTaskModal();
  }






}
