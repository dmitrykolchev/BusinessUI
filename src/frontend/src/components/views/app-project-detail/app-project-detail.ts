import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { formatTimeValue, resolveTimePolicy } from '../../../domain/time';
import {
  formatYmd,
  getAbsencesOnDate,
  getEmployeeProjectAllocations,
} from '../../../domain/capacity';
import { getTranslation } from '../../../i18n';
import { DocumentItem, Project, ProjectRole, ProjectStatus, Task, TaskStatus } from '../../../types';
import {
  iconBookOpen,
  iconCalendar,
  iconChevronLeft,
  iconClock,
  iconDashboard,
  iconDownload,
  iconEdit,
  iconEye,
  iconFileText,
  iconFolderOpen,
  iconKanban,
  iconLayers,
  iconMessageSquare,
  iconPaperclip,
  iconPlus,
  iconRepeat,
  iconSearch,
  iconTable,
  iconTrash,
  iconUpload,
  iconUsers,
  iconWallet,
  iconZap,
} from '../../common/icons';
import {
  downloadDocumentFile,
  formatFileSize,
  isImageMimeOrExt,
  isPdfMimeOrExt,
  isRequirementSourceDoc,
  isTextMimeOrExt,
} from '../../common/document-utils';
import '../../common/app-badge/app-badge';
import '../../common/app-status-chip/app-status-chip';
import '../../common/app-button/app-button';
import '../../common/app-link/app-link';
import { effectivePresence } from '../../../domain/presence-tokens';
import '../../common/app-persona/app-persona';
import '../../common/app-input/app-input';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-number-input/app-number-input';
import '../../common/app-select/app-select';
import '../../common/app-entity-selector/app-entity-selector';
import { mapUserOptions } from '../../common/entity-selector-options';
import '../../common/app-segmented-switch/app-segmented-switch';
import '../../common/app-project-form/app-project-form';
import '../../common/app-empty-state/app-empty-state';
import '../../common/app-progress-bar/app-progress-bar';
import '../../common/app-section-card/app-section-card';
import '../../common/app-entity-emblem/app-entity-emblem';
import '../../common/app-document-previewer/app-document-previewer';
import '../../common/app-document-form/app-document-form';
import type { DocumentFormSavedDetail } from '../../common/app-document-form/app-document-form';
import '../../common/app-modal/app-modal';
import '../../common/app-entity-reminders/app-entity-reminders';
import '../../common/app-tabs/app-tabs';
import type { TabsChangeDetail } from '../../common/app-tabs/app-tabs';
import '../../common/app-tab-item/app-tab-item';
import '../../common/app-filter-bar/app-filter-bar';
import '../../common/app-action-row/app-action-row';
import styles from './app-project-detail.css';
import { eventValue } from '../../common/event-value';

type ProjectDetailTab = 'overview' | 'tasks' | 'team' | 'documents';

const TASK_STATUS_COLORS: Record<TaskStatus, string> = {
  backlog: '#64748b',
  todo: '#3b82f6',
  in_progress: '#6366f1',
  review: '#f59e0b',
  done: '#10b981',
};

@customElement('app-project-detail')
export class AppProjectDetail extends LitElement {
  @state() private projects: Project[] = store.projects;
  @state() private detailProjectId: string = store.detailProjectId || store.projects[0]?.id || '';
  @state() private currentLang = store.customization.language;
  @state() private activeTab: ProjectDetailTab = 'overview';
  @state() private roleFilterMode: 'assigned' | 'all' = 'all';

  @state() private addMemberUserId: string = store.users[0]?.id || '';
  @state() private addMemberRole: ProjectRole = 'developer';
  @state() private addMemberAllocation: number = 50;

  // Edit modal
  @state() private modalOpen = false;

  @state() private confirmDeleteOpen = false;
  @state() private pendingRemoveMember: { userId: string; role: ProjectRole } | null = null;

  // Quick Project Expense Modal
  @state() private expenseModalOpen = false;
  @state() private presetExpProjectId: string | null = null;

  // Quick Project Time Modal
  @state() private timeModalOpen = false;
  @state() private presetQuickProjectId: string | null = null;
  @state() private presetQuickTaskId: string | null = null;

  @state() private timeEntriesVersion = store.timeEntries.length;
  @state() private expensesVersion = store.expenses.length;
  @state() private documentsVersion = store.documents.length;
  @state() private storeVersion = 0;

  // Project Tasks Tab state
  @state() private taskSearchQuery = '';
  @state() private taskStatusFilter = 'all';
  @state() private taskPriorityFilter = 'all';
  @state() private taskAssigneeFilter = 'all';
  @state() private pendingDeleteTask: Task | null = null;

  // Project Document Library state
  @state() private docSearchQuery = '';
  @state() private docTypeFilter: 'all' | 'sources' | 'pdf' | 'image' | 'text' = 'all';
  @state() private selectedDocId = '';
  @state() private docFormOpen = false;
  @state() private docFormAsReqSource = false;
  @state() private expandedPreviewDoc: DocumentItem | null = null;
  @state() private decomposeDocModalOpen = false;
  @state() private decomposeDocId = '';
  @state() private decomposeDocInitialMode: 'manual' | 'ai' = 'manual';

  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.syncState();
    this.unsubscribe = store.subscribe(() => {
      this.storeVersion += 1;
      this.syncState();
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  private syncState() {
    const prevProjectId = this.detailProjectId;
    this.projects = store.getAccessibleProjects();
    this.currentLang = store.customization.language;
    const candidateId = store.detailProjectId || this.detailProjectId;
    if (candidateId && this.projects.some((p) => p.id === candidateId)) {
      this.detailProjectId = candidateId;
    } else {
      this.detailProjectId = this.projects[0]?.id || '';
    }
    if (prevProjectId && this.detailProjectId !== prevProjectId) {
      this.selectedDocId = '';
      this.taskSearchQuery = '';
      this.taskStatusFilter = 'all';
      this.taskPriorityFilter = 'all';
      this.taskAssigneeFilter = 'all';
    }
    if (!store.users.some((u) => u.id === this.addMemberUserId)) {
      this.addMemberUserId = store.users[0]?.id || '';
    }
    this.timeEntriesVersion = store.timeEntries.length;
    this.expensesVersion = store.expenses.length;
    this.documentsVersion = store.documents.length;
    if (this.expandedPreviewDoc) {
      this.expandedPreviewDoc =
        store.documents.find((d) => d.id === this.expandedPreviewDoc!.id) || null;
    }
  }

  render() {
    const t = getTranslation(this.currentLang);
    const proj = this.projects.find((p) => p.id === this.detailProjectId) || null;

    if (!proj) {
      return html`
        <div class="page-shell">
          <app-empty-state caption="${t.viewTexts.projectDetail.emptyProjectNotFound}">
            <app-button slot="action" variant="primary" @click="${() => store.setActiveView('projects')}">
              <span slot="icon-start">${iconChevronLeft(16)}</span>
              <span>${t.projectDetail.backToProjects}</span>
            </app-button>
          </app-empty-state>
        </div>
      `;
    }

    const canEditProject = store.canInProject('workspace:project:edit', proj.id);
    const canDeleteProject = store.canInProject('workspace:project:delete', proj.id);
    const canManageTeam = store.canInProject('workspace:project_member:manage', proj.id);
    const canViewTasks = store.canInProject('tasks:task:view', proj.id);
    const canCreateTask = store.canInProject('tasks:task:create', proj.id);
    const canViewContracts = store.canInProject('finance:contract:view', proj.id);
    const canViewTime = store.canInProject('time_expenses:time_entry:view', proj.id);
    const canCreateTime = store.canInProject('time_expenses:time_entry:create', proj.id);
    const canViewExpenses = store.canInProject('time_expenses:expense:view', proj.id);
    const canCreateExpense = store.canInProject('time_expenses:expense:create', proj.id);
    const canViewDocs = store.canInProject('knowledge:document:view', proj.id);
    const canCreateDocs = store.canInProject('knowledge:document:create', proj.id);
    const canViewChat = store.canInProject('knowledge:chat:view', proj.id);
    const canViewKb = store.canInProject('knowledge:article:view', proj.id);

    const company = store.companies.find((c) => c.id === proj.companyId);
    const counterparty = store.counterparties.find((c) => c.id === proj.counterpartyId);
    const linkedContracts = canViewContracts
      ? store.contracts.filter(
          (c) =>
            c.projectId === proj.id &&
            store.canInProject('finance:contract:view', c.projectId, { ownerId: c.ownerId })
        )
      : [];
    const projectTasks = canViewTasks ? store.tasks.filter((task) => task.projectId === proj.id) : [];
    const projectTimeEntries = canViewTime
      ? store.timeEntries.filter(
          (te) =>
            te.projectId === proj.id &&
            store.canInProject('time_expenses:time_entry:view', te.projectId, { ownerId: te.userId })
        )
      : [];
    const projectExpenses = canViewExpenses
      ? store.expenses.filter(
          (ex) =>
            ex.projectId === proj.id &&
            store.canInProject('time_expenses:expense:view', ex.projectId, { ownerId: ex.userId })
        )
      : [];
    const projectHoursTotal = projectTimeEntries.reduce((s, e) => s + e.hours, 0);
    const projectDirectExpensesRub = Math.round(
      projectExpenses
        .filter((e) => e.status !== 'rejected')
        .reduce((s, e) => s + store.convertToRub(e.amount, e.currency, e.date), 0)
    );
    const members = proj.members || [];
    const uniqueUsersCount = new Set(members.map((m) => m.userId)).size;
    void (proj.status || ('active' as ProjectStatus));
    void this.timeEntriesVersion;
    void this.expensesVersion;
    void this.documentsVersion;
    void this.storeVersion;

    const canViewSprints =
      proj.sprintMode === 'sprints' && store.canInProject('tasks:sprint:view', proj.id);
    const projectSprintsCount = canViewSprints
      ? store.getProjectSprints(proj.id).length
      : 0;
    const projectDocsCount = canViewDocs
      ? store.documents.filter((d) => d.projectId === proj.id).length
      : 0;
    const canViewFinanceTab = canViewContracts || canViewTime || canViewExpenses;

    const availableTabs: ProjectDetailTab[] = [
      'overview',
      ...(canViewTasks ? (['tasks'] as const) : []),
      'team',
      ...(canViewDocs ? (['documents'] as const) : []),
    ];
    const effectiveTab: ProjectDetailTab = availableTabs.includes(this.activeTab)
      ? this.activeTab
      : 'overview';

    const projectSwitchOptions = this.projects.map((p) => ({
      value: p.id,
      label: `[${p.key}] ${p.name}`,
      color: p.color,
    }));

    const userOptions = mapUserOptions(store.users, t);

    const availableRoles = Array.from(
      new Set([...store.getProjectRolesForProject(proj), ...members.map((m) => m.role)])
    );
    const addRoleValue = availableRoles.includes(this.addMemberRole)
      ? this.addMemberRole
      : availableRoles[0] || 'pm';

    const roleOptions = availableRoles.map((role) => ({
      value: role,
      label: store.getProjectRoleLabel(role, t),
      color: store.getProjectRoleColor(role),
    }));

    const visibleRoles =
      this.roleFilterMode === 'assigned'
        ? availableRoles.filter((role) => members.some((m) => m.role === role))
        : availableRoles;

    const todayStr = formatYmd(new Date());

    return html`
      <div class="page-shell">
        <!-- Top Navigation & Project Switcher -->
        <div class="top-nav-bar">
          <div class="nav-left">
            <app-button
              variant="outline"
              size="sm"
              @click="${() => store.setActiveView('projects')}"
            >
              <span slot="icon-start">${iconChevronLeft(15)}</span>
              <span>${t.projectDetail.backToProjects}</span>
            </app-button>

            <div class="project-switcher">
              <app-select
                size="sm"
                .value="${proj.id}"
                .options="${projectSwitchOptions}"
                @change="${(e: CustomEvent<{ value: string }>) =>
                  store.openProjectDetail(eventValue(e))}"
              ></app-select>
            </div>
          </div>

          <div class="nav-actions">
            ${canViewChat
              ? html`
                  <app-button
                    size="sm"
                    variant="outline"
                    @click="${() => store.openProjectChat(proj.id)}"
                  >
                    <span slot="icon-start">${iconMessageSquare(15)}</span>
                    <span>${t.viewTexts.projectDetail.chatButton}</span>
                  </app-button>
                `
              : ''}

            ${canViewKb
              ? html`
                  <app-button
                    size="sm"
                    variant="outline"
                    @click="${() => store.openKnowledgeBase({ scope: 'project', projectId: proj.id })}"
                  >
                    <span slot="icon-start">${iconBookOpen(15)}</span>
                    <span>
                      ${t.navigation.knowledgeBase} (${store.knowledgeArticles.filter((a) => a.projectId === proj.id).length})
                    </span>
                  </app-button>
                `
              : ''}

            ${canViewTasks
              ? html`
                  <app-button
                    size="sm"
                    variant="outline"
                    @click="${() => {
                      store.selectProject(proj.id);
                      store.setActiveView('kanban');
                    }}"
                  >
                    <span slot="icon-start">${iconKanban()}</span>
                    <span>${t.viewTexts.projectDetail.kanbanButton}</span>
                  </app-button>
                `
              : ''}

            ${canEditProject
              ? html`
                  <app-button
                    size="sm"
                    variant="secondary"
                    @click="${() => this.openEditModal(proj)}"
                  >
                    <span slot="icon-start">${iconEdit(14)}</span>
                    <span>${t.common.edit}</span>
                  </app-button>
                `
              : ''}

            ${canDeleteProject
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

        <!-- Project Hero Overview -->
        <section class="overview-card">
          <div class="overview-head">
            <div class="hero-identity">
              <app-entity-emblem entity="project" size="lg" .color="${proj.color}"></app-entity-emblem>
              <div class="title-block">
                <div class="title-row">
                  <app-entity-emblem entity="project" variant="pill" size="sm" .color="${proj.color}"></app-entity-emblem>
                  <span class="color-dot-lg" style="background: ${proj.color};"></span>
                  <span class="proj-key">${proj.key}</span>
                  <h1 class="proj-title">${proj.name}</h1>
                  <app-status-chip domain="project" status="${proj.status || 'active'}" appearance="soft"></app-status-chip>
                </div>
                <p class="proj-desc">${proj.description || '—'}</p>
              </div>
            </div>
          </div>

          <div class="progress-section">
            <div class="progress-header">
              <span>${t.viewTexts.projectDetail.progressLabel}</span>
              <span>${projectTasks.filter((tk) => tk.status === 'done').length} / ${projectTasks.length} ${t.viewTexts.projectDetail.tasksDoneSuffix}</span>
            </div>
            <app-progress-bar show-label color="${proj.color}" value="${proj.progress}"></app-progress-bar>
          </div>

          <div class="meta-strip">
            <div class="meta-box">
              <span class="meta-label">${t.viewTexts.projectDetail.metaCompany}</span>
              ${company
                ? html`
                    <app-link
                      class="link-btn"
                      size="md"
                      variant="primary"
                      @click="${() => store.openCompanyDetail(company.id)}"
                    >
                      ${company.name}
                    </app-link>
                  `
                : html`<span class="meta-val">—</span>`}
            </div>
            <div class="meta-box">
              <span class="meta-label">${t.viewTexts.projectDetail.metaCounterparty}</span>
              ${counterparty
                ? html`
                    <app-link
                      class="link-btn"
                      size="md"
                      variant="primary"
                      @click="${() => store.openCounterpartyDetail(counterparty.id)}"
                    >
                      ${counterparty.name}
                    </app-link>
                  `
                : html`<span class="meta-val">${t.viewTexts.projectDetail.internalProject}</span>`}
            </div>
            <div class="meta-box">
              <span class="meta-label">${t.viewTexts.projectDetail.metaDueDate}</span>
              <span class="meta-val mono">${proj.dueDate}</span>
            </div>
            <div class="meta-box">
              <span class="meta-label">${t.viewTexts.projectDetail.metaContracts}</span>
              <span class="meta-val mono">${linkedContracts.length}</span>
            </div>
            <div class="meta-box">
              <span class="meta-label">${t.viewTexts.projectDetail.metaTeam}</span>
              <span class="meta-val mono">
                ${uniqueUsersCount} ${t.viewTexts.projectDetail.peopleSuffix} · ${members.length} ${t.viewTexts.projectDetail.rolesSuffix}
              </span>
            </div>
            ${proj.specDocumentId
              ? (() => {
                  const specDoc = store.documents.find((d) => d.id === proj.specDocumentId);
                  if (!specDoc) return '';
                  return html`
                    <div class="meta-box">
                      <span class="meta-label">${t.viewTexts.projectDetail.specDocumentLabel}</span>
                      <app-link
                        class="link-btn"
                        size="md"
                        variant="primary"
                        @click="${() => {
                          if (specDoc.projectId === proj.id && canViewDocs) {
                            this.activeTab = 'documents';
                            this.selectedDocId = specDoc.id;
                          } else {
                            store.openDocuments({ scope: specDoc.scope, projectId: proj.id });
                          }
                        }}"
                      >
                        ${specDoc.title}
                      </app-link>
                    </div>
                  `;
                })()
              : ''}
          </div>
        </section>

        <!-- Section Navigation Tabs -->
        <div class="detail-tabs-bar">
          <app-tabs
            size="md"
            .active="${effectiveTab}"
            @tab-change="${(e: CustomEvent<TabsChangeDetail>) => {
              this.activeTab = e.detail.value as ProjectDetailTab;
            }}"
          >
            <app-tab-item value="overview">
              <span slot="start">${iconDashboard(15)}</span>
              <span>${t.viewTexts.projectDetail.tabOverview}</span>
            </app-tab-item>

            ${canViewTasks
              ? html`
                  <app-tab-item value="tasks">
                    <span slot="start">${iconKanban(15)}</span>
                    <span>${t.viewTexts.projectDetail.tabTasks}</span>
                    <app-badge slot="end" variant="default" appearance="soft" size="sm">
                      ${projectTasks.length}
                    </app-badge>
                  </app-tab-item>
                `
              : ''}




            <app-tab-item value="team">
              <span slot="start">${iconUsers(15)}</span>
              <span>${t.viewTexts.projectDetail.tabTeam}</span>
              <app-badge slot="end" variant="default" appearance="soft" size="sm">
                ${members.length}
              </app-badge>
            </app-tab-item>


            ${canViewDocs
              ? html`
                  <app-tab-item value="documents">
                    <span slot="start">${iconFolderOpen(15)}</span>
                    <span>${t.viewTexts.projectDetail.tabDocuments}</span>
                    <app-badge slot="end" variant="default" appearance="soft" size="sm">
                      ${projectDocsCount}
                    </app-badge>
                  </app-tab-item>
                `
              : ''}
          </app-tabs>
        </div>

        ${this.renderActiveTab(effectiveTab, {
          proj,
          projectTasks,
          members,
          availableRoles,
          visibleRoles,
          addRoleValue,
          roleOptions,
          userOptions,
          linkedContracts,
          projectTimeEntries,
          projectExpenses,
          projectHoursTotal,
          projectDirectExpensesRub,
          todayStr,
          canManageTeam,
          canViewTasks,
          canCreateTask,
          canViewContracts,
          canViewTime,
          canCreateTime,
          canViewExpenses,
          canCreateExpense,
          canCreateDocs,
          t,
        })}
      </div>

      ${this.renderEditModal(t)}
      ${this.renderDeleteModal(proj, t)}
      ${this.renderMemberRemoveDialog(proj, t)}
      ${this.renderTaskDeleteDialog(t)}
      ${this.renderProjectDocFormModal(proj, t)}
      ${this.renderExpandedDocPreviewModal()}
    `;
  }

  private renderActiveTab(
    tab: ProjectDetailTab,
    ctx: {
      proj: Project;
      projectTasks: typeof store.tasks;
      members: NonNullable<Project['members']>;
      availableRoles: ProjectRole[];
      visibleRoles: ProjectRole[];
      addRoleValue: ProjectRole;
      roleOptions: Array<{ value: string; label: string; color?: string }>;
      userOptions: ReturnType<typeof mapUserOptions>;
      linkedContracts: typeof store.contracts;
      projectTimeEntries: typeof store.timeEntries;
      projectExpenses: typeof store.expenses;
      projectHoursTotal: number;
      projectDirectExpensesRub: number;
      todayStr: string;
      canManageTeam: boolean;
      canViewTasks: boolean;
      canCreateTask: boolean;
      canViewContracts: boolean;
      canViewTime: boolean;
      canCreateTime: boolean;
      canViewExpenses: boolean;
      canCreateExpense: boolean;
      canCreateDocs: boolean;
      t: ReturnType<typeof getTranslation>;
    }
  ) {
    switch (tab) {
      case 'overview':
        return this.renderOverviewTab(ctx.proj, ctx.projectTasks, ctx.canViewTasks, ctx.t);
      case 'tasks':
        return this.renderTasksTab(
          ctx.proj,
          ctx.projectTasks,
          ctx.userOptions,
          ctx.canCreateTask,
          ctx.todayStr,
          ctx.t
        );
      case 'team':
        return this.renderTeamTab(
          ctx.proj,
          ctx.members,
          ctx.visibleRoles,
          ctx.addRoleValue,
          ctx.roleOptions,
          ctx.userOptions,
          ctx.canManageTeam,
          ctx.todayStr,
          ctx.t
        );
      case 'documents':
        return this.renderProjectDocumentsSection(ctx.proj, ctx.t, ctx.canCreateDocs);
    }
  }

  private renderOverviewTab(
    proj: Project,
    projectTasks: typeof store.tasks,
    canViewTasks: boolean,
    t: ReturnType<typeof getTranslation>
  ) {
    const taskStatuses: TaskStatus[] = ['backlog', 'todo', 'in_progress', 'review', 'done'];

    return html`
      <div class="tab-panel">
        <div class="secondary-grid">
          ${canViewTasks
            ? html`
                <app-section-card caption="${t.projectDetail.tasksSummary}" subtitle="(${projectTasks.length})">
                  <span slot="icon">${iconKanban()}</span>
                  <div slot="actions" class="section-actions-inline">
                    <app-button
                      size="sm"
                      variant="secondary"
                      @click="${() => (this.activeTab = 'tasks')}"
                    >
                      ${t.viewTexts.projectDetail.openTaskTabButton}
                    </app-button>
                    <app-button
                      size="sm"
                      variant="ghost"
                      @click="${() => {
                        store.selectProject(proj.id);
                        store.setActiveView('grid');
                      }}"
                    >
                      ${t.viewTexts.projectDetail.taskGridButton}
                    </app-button>
                  </div>

                  <div class="status-bars">
                    ${taskStatuses.map((st) => {
                      const count = projectTasks.filter((tk) => tk.status === st).length;
                      const pct = projectTasks.length ? Math.round((count / projectTasks.length) * 100) : 0;
                      return html`
                        <div class="status-bar-row">
                          <span class="status-name">${t.status[st]}</span>
                          <div class="status-track">
                            <div
                              class="status-fill"
                              style="width: ${pct}%; background: ${TASK_STATUS_COLORS[st]};"
                            ></div>
                          </div>
                          <span class="status-count">${count}</span>
                        </div>
                      `;
                    })}
                  </div>
                </app-section-card>
              `
            : ''}

          <app-entity-reminders entity-type="project" .entityId="${proj.id}"></app-entity-reminders>
        </div>
      </div>
    `;
  }

  private renderTasksTab(
    proj: Project,
    projectTasks: Task[],
    userOptions: ReturnType<typeof mapUserOptions>,
    canCreateTask: boolean,
    todayStr: string,
    t: ReturnType<typeof getTranslation>
  ) {
    const taskStatuses: TaskStatus[] = ['backlog', 'todo', 'in_progress', 'review', 'done'];
    const query = this.taskSearchQuery.trim().toLowerCase();

    const filteredTasks = projectTasks.filter((tk) => {
      if (this.taskStatusFilter !== 'all' && tk.status !== this.taskStatusFilter) return false;
      if (this.taskPriorityFilter !== 'all' && tk.priority !== this.taskPriorityFilter) return false;
      if (this.taskAssigneeFilter !== 'all' && tk.assigneeId !== this.taskAssigneeFilter) return false;
      if (!query) return true;
      return (
        tk.title.toLowerCase().includes(query) ||
        tk.id.toLowerCase().includes(query) ||
        tk.tags.some((tg) => tg.toLowerCase().includes(query))
      );
    });

    const statusOptions = [
      { value: 'all', label: t.viewTexts.taskGrid.filterAllStatuses },
      ...taskStatuses.map((st) => ({ value: st, label: t.status[st] })),
    ];

    const priorityOptions = [
      { value: 'all', label: t.viewTexts.taskGrid.filterAllPriorities },
      { value: 'urgent', label: t.priority.urgent },
      { value: 'high', label: t.priority.high },
      { value: 'medium', label: t.priority.medium },
      { value: 'low', label: t.priority.low },
    ];

    const assigneeFilterOptions = [
      { value: 'all', label: t.viewTexts.taskGrid.filterAllAssignees },
      ...userOptions,
    ];

    const usersMap = new Map(store.users.map((u) => [u.id, u]));

    return html`
      <div class="tab-panel">
        <app-section-card
          caption="${t.viewTexts.projectDetail.tasksSectionTitle}"
          subtitle="(${filteredTasks.length}${filteredTasks.length !== projectTasks.length ? ` / ${projectTasks.length}` : ''})"
        >
          <span slot="icon">${iconKanban(18)}</span>
          <div slot="actions" class="section-actions-inline">
            ${canCreateTask
              ? html`
                  <app-button
                    size="sm"
                    variant="primary"
                    @click="${() => {
                      store.selectProject(proj.id);
                      store.openCreateTaskModal({ projectId: proj.id });
                    }}"
                  >
                    <span slot="icon-start">${iconPlus(14)}</span>
                    <span>${t.viewTexts.projectDetail.newTaskButton}</span>
                  </app-button>
                `
              : ''}
            <app-button
              size="sm"
              variant="outline"
              @click="${() => {
                store.selectProject(proj.id);
                store.setActiveView('kanban');
              }}"
            >
              <span slot="icon-start">${iconKanban(14)}</span>
              <span>${t.viewTexts.projectDetail.kanbanButton}</span>
            </app-button>
            <app-button
              size="sm"
              variant="ghost"
              @click="${() => {
                store.selectProject(proj.id);
                store.setActiveView('grid');
              }}"
            >
              <span slot="icon-start">${iconTable(14)}</span>
              <span>${t.viewTexts.projectDetail.taskGridButton}</span>
            </app-button>
          </div>

          <div class="tasks-toolbar">
            <div class="tasks-status-pills">
              <button
                type="button"
                class="doc-filter-pill ${this.taskStatusFilter === 'all' ? 'is-active' : ''}"
                @click="${() => (this.taskStatusFilter = 'all')}"
              >
                <span>${t.common.all} (${projectTasks.length})</span>
              </button>
              ${taskStatuses.map((st) => {
                const count = projectTasks.filter((tk) => tk.status === st).length;
                return html`
                  <button
                    type="button"
                    class="doc-filter-pill ${this.taskStatusFilter === st ? 'is-active' : ''}"
                    @click="${() =>
                      (this.taskStatusFilter = this.taskStatusFilter === st ? 'all' : st)}"
                  >
                    <span
                      class="task-stage-dot"
                      style="background: ${TASK_STATUS_COLORS[st]};"
                    ></span>
                    <span>${t.status[st]} (${count})</span>
                  </button>
                `;
              })}
            </div>

            <app-filter-bar
              variant="bare"
              style="--filter-search-min: 240px; --filter-search-max: 280px;"
              placeholder="${t.viewTexts.projectDetail.taskSearchPlaceholder}"
              .searchValue="${this.taskSearchQuery}"
              show-reset
              .filters="${[
                { key: 'status', options: statusOptions },
                { key: 'priority', options: priorityOptions },
                { key: 'assignee', type: 'entity', options: assigneeFilterOptions },
              ]}"
              .values="${{
                status: this.taskStatusFilter,
                priority: this.taskPriorityFilter,
                assignee: this.taskAssigneeFilter,
              }}"
              @search-change="${(e: CustomEvent<{ value: string }>) =>
                (this.taskSearchQuery = eventValue(e))}"
              @filter-change="${(e: CustomEvent<{ key: string; value: string }>) => {
                const val = eventValue(e);
                if (e.detail.key === 'status') this.taskStatusFilter = val;
                else if (e.detail.key === 'priority') this.taskPriorityFilter = val;
                else if (e.detail.key === 'assignee') this.taskAssigneeFilter = val;
              }}"
              @reset="${() => {
                this.taskSearchQuery = '';
                this.taskStatusFilter = 'all';
                this.taskPriorityFilter = 'all';
                this.taskAssigneeFilter = 'all';
              }}"
            ></app-filter-bar>
          </div>

          ${projectTasks.length === 0
            ? html`<app-empty-state compact caption="${t.viewTexts.projectDetail.emptyNoTasks}"></app-empty-state>`
            : filteredTasks.length === 0
            ? html`<app-empty-state compact caption="${t.viewTexts.projectDetail.emptyNoTasksMatch}"></app-empty-state>`
            : html`
                <div class="table-scroll">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>${t.viewTexts.projectDetail.thTask}</th>
                        <th>${t.viewTexts.projectDetail.thStatus}</th>
                        <th>${t.viewTexts.projectDetail.thPriority}</th>
                        <th>${t.viewTexts.projectDetail.thAssignee}</th>
                        <th>${t.viewTexts.projectDetail.thDueDate}</th>
                        <th>${t.viewTexts.projectDetail.thHours}</th>
                        <th class="th-actions">${t.common.actions}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filteredTasks.map((task) => {
                        const assignee = usersMap.get(task.assigneeId);
                        const isOverdue = Boolean(task.dueDate && task.dueDate < todayStr && task.status !== 'done');
                        const doneSub = task.subtasks.filter((s) => s.completed).length;
                        const isOwner = store.isTaskOwner(task);
                        const canEditTask = store.canInProject('tasks:task:edit', proj.id, { isOwner });
                        const canDeleteTask = store.canInProject('tasks:task:delete', proj.id, { isOwner });

                        return html`
                          <tr>
                            <td>
                              <div class="task-cell-main">
                                <div class="task-title-line">
                                  <span class="task-id-chip">${task.id}</span>
                                  <app-link
                                    class="task-link"
                                    size="md"
                                    variant="primary"
                                    @click="${() => store.openTaskDetail(task.id)}"
                                  >
                                    ${task.title}
                                  </app-link>
                                </div>
                                ${task.isMilestone || task.subtasks.length > 0 || task.tags.length > 0
                                  ? html`
                                      <div class="task-meta-badges">
                                        ${task.isMilestone
                                          ? html`
                                              <app-badge variant="accent" appearance="soft" size="sm">
                                                ${t.viewTexts.projectDetail.milestoneTag}
                                              </app-badge>
                                            `
                                          : ''}
                                        ${task.subtasks.length > 0
                                          ? html`
                                              <app-badge variant="default" appearance="soft" size="sm">
                                                ${t.viewTexts.projectDetail.subtasksDoneLabel(doneSub, task.subtasks.length)}
                                              </app-badge>
                                            `
                                          : ''}
                                        ${task.tags.slice(0, 2).map(
                                          (tag) => html`
                                            <app-badge variant="neutral" appearance="outline" size="sm">
                                              ${tag}
                                            </app-badge>
                                          `
                                        )}
                                      </div>
                                    `
                                  : ''}
                              </div>
                            </td>
                            <td>
                              <app-status-chip
                                domain="task"
                                status="${task.status}"
                                appearance="soft"
                                size="sm"
                              ></app-status-chip>
                            </td>
                            <td>
                              <app-status-chip
                                domain="priority"
                                status="${task.priority}"
                                appearance="outline"
                                size="sm"
                              ></app-status-chip>
                            </td>
                            <td>
                              ${assignee
                                ? html`
                                    <div class="assignee-cell">
                                      <app-persona
                                        size="24"
                                        .initials="${assignee.avatar}"
                                        .presence="${effectivePresence(assignee)}"
                                        .tooltip="${assignee.name}"
                                        @click="${() => store.openEmployeeDetail(assignee.id)}"
                                      ></app-persona>
                                      <app-link
                                        class="link-btn member-link"
                                        size="md"
                                        variant="primary"
                                        @click="${() => store.openEmployeeDetail(assignee.id)}"
                                      >
                                        ${assignee.name}
                                      </app-link>
                                    </div>
                                  `
                                : html`<span style="color: var(--text-muted);">${t.viewTexts.projectDetail.unassignedLabel}</span>`}
                            </td>
                            <td>
                              <div class="assignee-cell">
                                <span class="mono ${isOverdue ? 'due-overdue' : ''}">${task.dueDate || '—'}</span>
                                ${isOverdue
                                  ? html`
                                      <app-badge variant="danger" appearance="soft" size="sm">
                                        ${t.viewTexts.projectDetail.overdueTag}
                                      </app-badge>
                                    `
                                  : ''}
                              </div>
                            </td>
                            <td>
                              <span class="mono">
                                ${task.loggedHours} / ${task.estimatedHours} ${t.common.hours}
                              </span>
                            </td>
                            <td class="td-actions">
                              <app-action-row size="sm">
                                <app-button
                                  slot="end"
                                  size="sm"
                                  variant="icon"
                                  title="${t.viewTexts.projectDetail.openTaskDetailTitle}"
                                  @click="${() => store.openTaskDetail(task.id)}"
                                >
                                  <span slot="start">${iconEye(14)}</span>
                                </app-button>
                                ${canEditTask
                                  ? html`
                                      <app-button
                                        slot="end"
                                        size="sm"
                                        variant="icon"
                                        title="${t.common.edit}"
                                        @click="${() => store.openEditTaskModal(task)}"
                                      >
                                        <span slot="start">${iconEdit(14)}</span>
                                      </app-button>
                                    `
                                  : ''}
                                ${canDeleteTask
                                  ? html`
                                      <app-button
                                        slot="end"
                                        action="delete"
                                        size="sm"
                                        variant="icon"
                                        title="${t.common.delete}"
                                        @click="${() => (this.pendingDeleteTask = task)}"
                                      >
                                        <span slot="start">${iconTrash(14)}</span>
                                      </app-button>
                                    `
                                  : ''}
                              </app-action-row>
                            </td>
                          </tr>
                        `;
                      })}
                    </tbody>
                  </table>
                </div>
              `}
        </app-section-card>
      </div>
    `;
  }

  private renderTeamTab(
    proj: Project,
    members: NonNullable<Project['members']>,
    visibleRoles: ProjectRole[],
    addRoleValue: ProjectRole,
    roleOptions: Array<{ value: string; label: string; color?: string }>,
    userOptions: ReturnType<typeof mapUserOptions>,
    canManageTeam: boolean,
    todayStr: string,
    t: ReturnType<typeof getTranslation>
  ) {
    return html`
      <div class="tab-panel">
        <app-section-card caption="${t.projectDetail.teamByRoles}" subtitle="(${members.length})">
          <span slot="icon">${iconUsers(19)}</span>
          <div slot="actions">
            <app-segmented-switch
              size="sm"
              .value="${this.roleFilterMode}"
              .options="${[
                { value: 'all', label: t.viewTexts.projectDetail.filterAllRoles },
                { value: 'assigned', label: t.viewTexts.projectDetail.filterAssigned },
              ]}"
              @change="${(e: CustomEvent<{ value: string }>) =>
                (this.roleFilterMode = eventValue(e) as 'assigned' | 'all')}"
            ></app-segmented-switch>
          </div>

          ${canManageTeam
            ? html`
                <div class="add-member-bar">
                  <div>
                    <app-entity-selector
                      label="${t.viewTexts.projectDetail.labelEmployee}"
                      size="sm"
                      .value="${this.addMemberUserId}"
                      .options="${userOptions}"
                      @change="${(e: CustomEvent<{ value: string }>) => (this.addMemberUserId = eventValue(e))}"
                    ></app-entity-selector>
                  </div>
                  <div>
                    <app-select
                      label="${t.viewTexts.projectDetail.labelProjectRole}"
                      size="sm"
                      .value="${addRoleValue}"
                      .options="${roleOptions}"
                      @change="${(e: CustomEvent<{ value: string }>) =>
                        (this.addMemberRole = eventValue(e) as ProjectRole)}"
                    ></app-select>
                  </div>
                  <div>
                    <app-number-input
                      label="${t.viewTexts.projectDetail.labelAllocation}"
                      size="sm"
                      .value="${this.addMemberAllocation}"
                      min="5"
                      max="100"
                      step="5"
                      unit="%"
                      @change="${(e: CustomEvent<{ value: number }>) => (this.addMemberAllocation = eventValue(e))}"
                    ></app-number-input>
                  </div>
                  <app-button
                    variant="primary"
                    size="sm"
                    @click="${() => this.handleAddMember(proj.id)}"
                  >
                    <span slot="icon-start">${iconPlus(14)}</span>
                    <span>${t.viewTexts.projectDetail.assignButton}</span>
                  </app-button>
                </div>
              `
            : ''}

          <div class="roles-groups">
            ${visibleRoles.length === 0
              ? html`<app-empty-state compact caption="${t.viewTexts.projectDetail.emptyNoMembers}"></app-empty-state>`
              : visibleRoles.map((role) => {
                  const roleMembers = members.filter((m) => m.role === role);
                  const totalRoleAlloc = roleMembers.reduce((s, m) => s + m.allocation, 0);

                  return html`
                    <div class="role-group ${roleMembers.length === 0 ? 'is-empty' : ''}">
                      <div class="role-group-head">
                        <div class="role-group-title">
                          <span class="role-dot" style="background: ${store.getProjectRoleColor(role)};"></span>
                          <span>${store.getProjectRoleLabel(role, t)}</span>
                          <app-badge
                            variant="${roleMembers.length > 0 ? 'primary' : 'default'}"
                            appearance="soft"
                            size="sm"
                          >
                            ${roleMembers.length}
                          </app-badge>
                        </div>
                        <div class="role-group-meta">
                          ${roleMembers.length > 0
                            ? html`<span class="mono">${t.viewTexts.projectDetail.totalLabel}: ${totalRoleAlloc}%</span>`
                            : html`
                                <app-button
                                  size="sm"
                                  variant="ghost"
                                  @click="${() => (this.addMemberRole = role)}"
                                >
                                  ${t.viewTexts.projectDetail.selectRoleButton}
                                </app-button>
                              `}
                        </div>
                      </div>

                      ${roleMembers.length > 0
                        ? html`
                            <div class="members-list">
                              ${roleMembers.map((member) => {
                                const user = store.users.find((u) => u.id === member.userId);
                                if (!user) return '';
                                const portfolio = getEmployeeProjectAllocations(member.userId, store.projects);
                                const isOverloaded = portfolio.totalPct > 100;
                                const activeAbs = getAbsencesOnDate(
                                  member.userId,
                                  todayStr,
                                  store.absences,
                                  ['approved', 'planned']
                                )[0];
                                return html`
                                  <div class="member-row">
                                    <div class="member-person">
                                      <app-persona
                                        size="32"
                                        .initials="${user.avatar}"
                                        .presence="${effectivePresence(user)}"
                                        .tooltip="${user.name}"
                                        @click="${() => store.openEmployeeDetail(user.id)}"
                                      ></app-persona>
                                      <div class="member-info">
                                        <div class="member-name">
                                          <app-link
                                            class="link-btn member-link"
                                            size="md"
                                            variant="primary"
                                            @click="${() => store.openEmployeeDetail(user.id)}"
                                          >
                                            ${user.name}
                                          </app-link>
                                        </div>
                                        <div class="member-sub">
                                          ${user.role}${user.department ? ` · ${user.department}` : ''} · ${t.viewTexts.projectDetail.sinceWord} ${member.joinedAt}
                                        </div>
                                        <div class="member-capacity-badges">
                                          <app-badge
                                            variant="${isOverloaded ? 'danger' : 'default'}"
                                            appearance="soft"
                                            size="sm"
                                          >
                                            ${t.viewTexts.projectDetail.portfolioAllocLabel(portfolio.totalPct)}
                                          </app-badge>
                                          ${isOverloaded
                                            ? html`
                                                <app-badge variant="danger" appearance="outline" size="sm">
                                                  ${t.viewTexts.projectDetail.portfolioOverloadWarning}
                                                </app-badge>
                                              `
                                            : ''}
                                          ${activeAbs
                                            ? html`
                                                <app-badge variant="warning" appearance="soft" size="sm">
                                                  ${t.viewTexts.projectDetail.memberAbsenceChip(
                                                    t.absences.types[activeAbs.type],
                                                    activeAbs.endDate
                                                  )}
                                                </app-badge>
                                              `
                                            : ''}
                                        </div>
                                      </div>
                                    </div>

                                    <div>
                                      <app-select
                                        size="sm"
                                        ?disabled="${!canManageTeam}"
                                        .value="${member.role}"
                                        .options="${roleOptions}"
                                        @change="${(e: CustomEvent<{ value: string }>) => {
                                          const nextRole = eventValue(e) as ProjectRole;
                                          if (nextRole !== member.role) {
                                            store.updateProjectMemberRole(
                                              proj.id,
                                              member.userId,
                                              member.role,
                                              nextRole,
                                              member.allocation
                                            );
                                          }
                                        }}"
                                      ></app-select>
                                    </div>

                                    <div>
                                      <app-number-input
                                        size="sm"
                                        ?disabled="${!canManageTeam}"
                                        .value="${member.allocation}"
                                        min="5"
                                        max="100"
                                        step="5"
                                        unit="%"
                                        @change="${(e: CustomEvent<{ value: number }>) => {
                                          store.updateProjectMemberRole(
                                            proj.id,
                                            member.userId,
                                            member.role,
                                            member.role,
                                            eventValue(e)
                                          );
                                        }}"
                                      ></app-number-input>
                                    </div>

                                    ${canManageTeam
                                      ? html`
                                          <app-button
                                            action="delete"
                                            size="xs"
                                            variant="icon"
                                            title="${t.viewTexts.projectDetail.removeFromRoleTitle}"
                                            @click="${() =>
                                              (this.pendingRemoveMember = { userId: member.userId, role: member.role })}"
                                          >
                                            <span slot="start">${iconTrash(14)}</span>
                                          </app-button>
                                        `
                                      : html`<span></span>`}
                                  </div>
                                `;
                              })}
                            </div>
                          `
                        : ''}
                    </div>
                  `;
                })}
          </div>
        </app-section-card>
      </div>
    `;
  }

  private renderFinanceTab(
    proj: Project,
    linkedContracts: typeof store.contracts,
    projectTimeEntries: typeof store.timeEntries,
    projectExpenses: typeof store.expenses,
    projectHoursTotal: number,
    projectDirectExpensesRub: number,
    canViewContracts: boolean,
    canViewTime: boolean,
    canCreateTime: boolean,
    canViewExpenses: boolean,
    canCreateExpense: boolean,
    t: ReturnType<typeof getTranslation>
  ) {
    return html`
      <div class="tab-panel">
        ${canViewContracts
          ? html`
              <app-section-card caption="${t.projectDetail.linkedContracts}" subtitle="(${linkedContracts.length})">
                <span slot="icon">${iconFileText(18)}</span>
                <div slot="actions">
                  <app-button
                    size="sm"
                    variant="ghost"
                    @click="${() => store.setActiveView('contracts')}"
                  >
                    ${t.viewTexts.projectDetail.allContractsLabel}
                  </app-button>
                </div>

                ${linkedContracts.length === 0
                  ? html`<app-empty-state compact caption="${t.projectDetail.noContracts}"></app-empty-state>`
                  : html`
                      <div class="contracts-list">
                        ${linkedContracts.map((ctr) => {
                          const cp = store.counterparties.find((c) => c.id === ctr.counterpartyId);
                          const symbol = store.getCurrencySymbol(ctr.currency);
                          return html`
                            <div
                              class="contract-row"
                              style="cursor: pointer;"
                              @click="${() => store.openContractDetail(ctr.id)}"
                            >
                              <div class="contract-main">
                                <div class="contract-num-title">${ctr.number} — ${ctr.title}</div>
                                <div class="contract-sub">
                                  ${cp?.name || '—'} · ${ctr.startDate} → ${ctr.endDate}
                                </div>
                              </div>
                              <div class="contract-right">
                                <span class="mono" style="font-weight: 700; font-size: 0.85rem;">
                                  ${ctr.amount.toLocaleString(t.common.locale)} ${symbol}
                                </span>
                                <app-badge
                                  variant="${ctr.status === 'active' ? 'success' : ctr.status === 'on_approval' ? 'warning' : 'default'}"
                                  appearance="soft"
                                  size="sm"
                                >
                                  ${ctr.status}
                                </app-badge>
                              </div>
                            </div>
                          `;
                        })}
                      </div>
                    `}
              </app-section-card>
            `
          : ''}

      </div>
    `;
  }

  private renderEditModal(t: ReturnType<typeof getTranslation>) {
    const proj = store.projects.find((p) => p.id === this.detailProjectId) || null;

    return html`
      <app-project-form
        .open="${this.modalOpen}"
        .project="${proj}"
        @close="${() => (this.modalOpen = false)}"
        @saved="${() => (this.modalOpen = false)}"
      ></app-project-form>
    `;
  }

  private renderDeleteModal(proj: Project, t: ReturnType<typeof getTranslation>) {
    return html`
      <app-confirm-dialog
        .open="${this.confirmDeleteOpen}"
        size="sm"
        caption="${t.viewTexts.confirmDialogs.projectDelete.title}"
        action="${t.viewTexts.confirmDialogs.projectDelete.action(proj.name)}"
        result="${t.viewTexts.confirmDialogs.projectDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.confirmDeleteOpen = false)}"
        @confirm="${() => {
          this.confirmDeleteOpen = false;
          store.deleteProject(proj.id);
        }}"
      ></app-confirm-dialog>
    `;
  }

  private renderMemberRemoveDialog(proj: Project, t: ReturnType<typeof getTranslation>) {
    const pending = this.pendingRemoveMember;
    const user = pending ? store.users.find((u) => u.id === pending.userId) : undefined;
    return html`
      <app-confirm-dialog
        .open="${pending !== null}"
        size="sm"
        variant="danger"
        caption="${t.viewTexts.confirmDialogs.memberRemove.title}"
        action="${pending && user ? t.viewTexts.confirmDialogs.memberRemove.action(user.name, store.getProjectRoleLabel(pending.role, t)) : ''}"
        result="${t.viewTexts.confirmDialogs.memberRemove.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.pendingRemoveMember = null)}"
        @confirm="${() => {
          if (pending) store.removeProjectMember(proj.id, pending.userId, pending.role);
          this.pendingRemoveMember = null;
        }}"
      ></app-confirm-dialog>
    `;
  }

  private renderTaskDeleteDialog(t: ReturnType<typeof getTranslation>) {
    const pending = this.pendingDeleteTask;
    return html`
      <app-confirm-dialog
        .open="${pending !== null}"
        size="sm"
        variant="danger"
        caption="${t.viewTexts.confirmDialogs.taskDelete.title}"
        action="${pending ? t.viewTexts.confirmDialogs.taskDelete.action(pending.title) : ''}"
        result="${t.viewTexts.confirmDialogs.taskDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.pendingDeleteTask = null)}"
        @confirm="${() => {
          if (pending) store.deleteTask(pending.id);
          this.pendingDeleteTask = null;
        }}"
      ></app-confirm-dialog>
    `;
  }

  private handleAddMember(projectId: string) {
    if (!this.addMemberUserId) return;
    const proj = store.projects.find((p) => p.id === projectId);
    const availableRoles = proj ? store.getProjectRolesForProject(proj) : [];
    const role =
      availableRoles.length === 0 || availableRoles.includes(this.addMemberRole)
        ? this.addMemberRole
        : availableRoles[0];
    store.addProjectMember(projectId, {
      userId: this.addMemberUserId,
      role,
      allocation: Math.max(5, Math.min(100, Number(this.addMemberAllocation) || 50)),
      joinedAt: new Date().toISOString().slice(0, 10),
    });
  }

  private openEditModal(proj: Project) {
    this.modalOpen = true;
  }

  /** logged time under the user display setting: decimal hours (0.25) or hh:mm (0:15); the unit caption is a decimal-hours label, so hh:mm drops it */
  private fmtH(hours: number, unit: string): string {
    const d = store.customization.timeDisplay;
    return formatTimeValue(hours, d) + (d === 'decimal' ? unit : '');
  }

  private openQuickTimeModal(projectId: string) {
    const firstTask = store.tasks.find((tk) => tk.projectId === projectId);
    this.presetQuickProjectId = projectId;
    this.presetQuickTaskId = firstTask?.id || null;
    this.timeModalOpen = true;
  }

  private openQuickExpenseModal(projectId: string) {
    this.presetExpProjectId = projectId;
    this.expenseModalOpen = true;
  }

  private getExtBadgeVariant(doc: DocumentItem): string {
    if (isPdfMimeOrExt(doc.mimeType, doc.extension)) return 'is-pdf';
    if (isImageMimeOrExt(doc.mimeType, doc.extension)) return 'is-image';
    if (isTextMimeOrExt(doc.mimeType, doc.extension)) return 'is-code';
    return '';
  }

  private renderProjectDocumentsSection(
    proj: Project,
    t: ReturnType<typeof getTranslation>,
    canCreateDocs: boolean
  ) {
    const projectDocs = store.documents.filter((d) => d.projectId === proj.id);
    const pdfCount = projectDocs.filter((d) => isPdfMimeOrExt(d.mimeType, d.extension)).length;
    const imageCount = projectDocs.filter((d) => isImageMimeOrExt(d.mimeType, d.extension)).length;
    const textCount = projectDocs.filter((d) => isTextMimeOrExt(d.mimeType, d.extension)).length;

    const query = this.docSearchQuery.trim().toLowerCase();
    const filteredDocs = projectDocs.filter((d) => {
      if (this.docTypeFilter === 'pdf' && !isPdfMimeOrExt(d.mimeType, d.extension)) return false;
      if (this.docTypeFilter === 'image' && !isImageMimeOrExt(d.mimeType, d.extension)) return false;
      if (this.docTypeFilter === 'text' && !isTextMimeOrExt(d.mimeType, d.extension)) return false;
      if (!query) return true;
      return (
        d.title.toLowerCase().includes(query) ||
        d.fileName.toLowerCase().includes(query) ||
        (d.source || '').toLowerCase().includes(query) ||
        d.tags.some((tg) => tg.toLowerCase().includes(query))
      );
    });

    const activeDoc =
      filteredDocs.find((d) => d.id === this.selectedDocId) ||
      filteredDocs[0] ||
      projectDocs[0] ||
      null;

    return html`
      <app-section-card
        caption="${t.viewTexts.projectDetail.documentsSectionTitle}"
        subtitle="(${projectDocs.length})"
      >
        <span slot="icon">${iconFolderOpen(18)}</span>
        <div slot="actions" class="section-actions-inline">
          ${canCreateDocs
            ? html`
                <app-button
                  size="sm"
                  variant="primary"
                  @click="${() => {
                    this.docFormAsReqSource = false;
                    this.docFormOpen = true;
                  }}"
                >
                  <span slot="icon-start">${iconUpload(14)}</span>
                  <span>${t.viewTexts.projectDetail.uploadDocumentButton}</span>
                </app-button>
              `
            : ''}
          <app-button
            size="sm"
            variant="outline"
            @click="${() => store.openDocuments({ scope: 'project', projectId: proj.id })}"
          >
            <span>${t.viewTexts.projectDetail.openDocsLibraryButton}</span>
          </app-button>
        </div>

        ${projectDocs.length === 0
          ? html`<app-empty-state compact caption="${t.viewTexts.projectDetail.emptyNoProjectDocs}"></app-empty-state>`
          : html`
              <div class="project-docs-workspace">
                <div class="docs-list-pane">
                  <app-input
                    size="sm"
                    placeholder="${t.documents.searchInLibrary}"
                    .value="${this.docSearchQuery}"
                    @input="${(e: CustomEvent<{ value: string }>) =>
                      (this.docSearchQuery = eventValue(e))}"
                  >
                    <span slot="prefix">${iconSearch(14)}</span>
                  </app-input>

                  <div class="docs-filter-pills">
                    <button
                      type="button"
                      class="doc-filter-pill ${this.docTypeFilter === 'all' ? 'is-active' : ''}"
                      @click="${() => (this.docTypeFilter = 'all')}"
                    >
                      ${t.documents.filterAllTypes} (${projectDocs.length})
                    </button>
                    <button
                      type="button"
                      class="doc-filter-pill ${this.docTypeFilter === 'pdf' ? 'is-active' : ''}"
                      @click="${() => (this.docTypeFilter = 'pdf')}"
                    >
                      ${t.documents.filterPdf} (${pdfCount})
                    </button>
                    <button
                      type="button"
                      class="doc-filter-pill ${this.docTypeFilter === 'image' ? 'is-active' : ''}"
                      @click="${() => (this.docTypeFilter = 'image')}"
                    >
                      ${t.documents.filterImages} (${imageCount})
                    </button>
                    <button
                      type="button"
                      class="doc-filter-pill ${this.docTypeFilter === 'text' ? 'is-active' : ''}"
                      @click="${() => (this.docTypeFilter = 'text')}"
                    >
                      ${t.documents.filterText} (${textCount})
                    </button>
                  </div>

                  ${filteredDocs.length === 0
                    ? html`<app-empty-state compact caption="${t.documents.noCompanyDocsMatch}"></app-empty-state>`
                    : html`
                        <div class="docs-pane-items">
                          ${filteredDocs.map((doc) => {
                            const isActive = activeDoc?.id === doc.id;
                            const extLabel = (doc.extension || 'file').toUpperCase();
                            const docDate = doc.documentDate || doc.createdAt.slice(0, 10);
                            return html`
                              <button
                                type="button"
                                class="doc-select-card ${isActive ? 'is-active' : ''}"
                                @click="${() => (this.selectedDocId = doc.id)}"
                              >
                                <span class="ext-badge ${this.getExtBadgeVariant(doc)}">${extLabel}</span>
                                <div class="doc-select-main">
                                  <span class="doc-select-title">${doc.title}</span>
                                  <div class="doc-select-sub">
                                    <span>${t.documents.categories[doc.category]}</span>
                                    <span>·</span>
                                    <span class="mono">${docDate}</span>
                                    <span>·</span>
                                    <span class="mono">${formatFileSize(doc.sizeBytes, t)}</span>
                                  </div>
                                  ${doc.source
                                    ? html`<div class="doc-select-source">${t.documents.sourceLabel}: ${doc.source}</div>`
                                    : ''}
                                </div>
                                <app-status-chip
                                  domain="document"
                                  status="${doc.status}"
                                  appearance="soft"
                                  size="sm"
                                ></app-status-chip>
                              </button>
                            `;
                          })}
                        </div>
                      `}
                </div>

                <div class="docs-preview-pane">
                  ${activeDoc
                    ? html`
                        <div class="doc-req-source-bar">
                          <div class="doc-req-source-head">
                            <div class="doc-req-source-meta">
                              <app-badge variant="neutral" appearance="outline" size="sm">
                                ${t.documents.categories[activeDoc.category]}
                              </app-badge>
                              <span class="doc-meta-inline mono">
                                ${iconCalendar()}
                                <span>${activeDoc.documentDate || activeDoc.createdAt.slice(0, 10)}</span>
                              </span>
                              ${activeDoc.source
                                ? html`
                                    <span class="doc-meta-inline">
                                      <strong>${t.documents.sourceLabel}:</strong> ${activeDoc.source}
                                    </span>
                                  `
                                : ''}
                            </div>
                            <div class="doc-req-source-actions">
                  
                            </div>
                          </div>

               
                        </div>
                      `
                    : ''}

                  <app-document-previewer
                    .document="${activeDoc}"
                    .documents="${filteredDocs}"
                    show-expand
                    height="auto"
                    @select-document="${(e: CustomEvent<{ document: DocumentItem }>) =>
                      (this.selectedDocId = e.detail.document.id)}"
                    @expand="${(e: CustomEvent<{ document: DocumentItem }>) =>
                      (this.expandedPreviewDoc = e.detail.document)}"
                  ></app-document-previewer>
                </div>
              </div>
            `}
      </app-section-card>
    `;
  }

  private renderProjectDocFormModal(proj: Project, t: ReturnType<typeof getTranslation>) {
    return html`
      <app-document-form
        .open="${this.docFormOpen}"
        .presetProjectId="${proj.id}"
        .presetCompanyId="${proj.companyId || null}"
        .presetCategory="${null}"
        @close="${() => {
          this.docFormOpen = false;
          this.docFormAsReqSource = false;
        }}"
        @saved="${(e: CustomEvent<DocumentFormSavedDetail>) => {
          this.docFormOpen = false;
          this.docFormAsReqSource = false;
          if (e.detail?.document?.id) {
            this.selectedDocId = e.detail.document.id;
          }
        }}"
      ></app-document-form>
    `;
  }

  private renderExpandedDocPreviewModal() {
    return html`
      <app-modal
        ?open="${Boolean(this.expandedPreviewDoc)}"
        size="xl"
        caption="${this.expandedPreviewDoc?.title || ''}"
        @close="${() => (this.expandedPreviewDoc = null)}"
      >
        ${this.expandedPreviewDoc
          ? html`
              <app-document-previewer
                .document="${this.expandedPreviewDoc}"
                .showHeader="${false}"
                height="auto"
                style="height: min(75vh, 640px);"
              ></app-document-previewer>
            `
          : ''}
        <div slot="footer">
          ${this.expandedPreviewDoc
            ? html`
                <app-button
                  variant="secondary"
                  @click="${() => this.expandedPreviewDoc && downloadDocumentFile(this.expandedPreviewDoc)}"
                >
                  <span slot="icon-start">${iconDownload(14)}</span>
                  <span>${getTranslation(this.currentLang).documents.downloadFile}</span>
                </app-button>
              `
            : ''}
          <app-button variant="ghost" @click="${() => (this.expandedPreviewDoc = null)}">
            ${getTranslation(this.currentLang).common.close}
          </app-button>
        </div>
      </app-modal>
    `;
  }
}