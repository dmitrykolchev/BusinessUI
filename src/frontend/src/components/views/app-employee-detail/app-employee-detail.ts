import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { effectivePresence } from '../../../domain/presence-tokens';
import {
  doesAbsenceReduceCapacity,
  getEmployeePeriodCapacity,
  resolveProductionCalendar,
} from '../../../domain/capacity';
import { EmployeeAbsence, User } from '../../../types';
import {
  iconCalendar,
  iconChevronLeft,
  iconChevronRight,
  iconDashboard,
  iconEdit,
  iconFolder,
  iconFolderOpen,
  iconKanban,
  iconMessageSquare,
  iconPlus,
  iconShieldCheck,
  iconTrash,
  iconUpload,
} from '../../common/icons';
import '../../common/app-badge/app-badge';
import '../../common/app-status-chip/app-status-chip';
import '../../common/app-button/app-button';
import '../../common/app-link/app-link';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-select/app-select';
import '../../common/app-segmented-switch/app-segmented-switch';
import '../../common/app-employee-form/app-employee-form';
import '../../common/app-absence-form/app-absence-form';
import '../../common/app-action-row/app-action-row';
import '../../common/app-empty-state/app-empty-state';
import '../../common/app-meta-grid/app-meta-grid';
import '../../common/app-persona/app-persona';
import '../../common/app-section-card/app-section-card';
import '../../common/app-entity-emblem/app-entity-emblem';
import '../../common/app-entity-reminders/app-entity-reminders';
import '../../common/app-doc-library/app-doc-library';
import '../../common/app-tabs/app-tabs';
import type { TabsChangeDetail } from '../../common/app-tabs/app-tabs';
import '../../common/app-tab-item/app-tab-item';
import styles from './app-employee-detail.css';
import { eventValue } from '../../common/event-value';

type EmployeeDetailTab = 'general' | 'tasks' | 'documents';

@customElement('app-employee-detail')
export class AppEmployeeDetail extends LitElement {
  @state() private employees: User[] = store.users;
  @state() private detailEmployeeId: string = store.detailEmployeeId || store.users[0]?.id || '';
  @state() private currentLang = store.customization.language;
  @state() private taskFilter: 'all' | 'active' | 'done' = 'active';
  @state() private activeTab: EmployeeDetailTab = 'general';

  // Edit profile modal
  @state() private editModalOpen = false;

  @state() private confirmDeleteOpen = false;

  // Quick Time modal

  // Absences management
  @state() private absences: EmployeeAbsence[] = store.absences;
  @state() private absenceModalOpen = false;
  @state() private editingAbsence: EmployeeAbsence | null = null;
  @state() private deletingAbsence: EmployeeAbsence | null = null;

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

  // the upload button lives in the section-card header, the modal lives in app-doc-library
  private openLibraryUpload() {
    const lib = this.shadowRoot?.querySelector('app-doc-library');
    if (lib) lib.openUpload();
  }

  private syncState() {
    this.employees = store.users;
    this.absences = store.absences;
    this.currentLang = store.customization.language;
    const candidate = store.detailEmployeeId || this.detailEmployeeId;
    if (candidate && this.employees.some((u) => u.id === candidate)) {
      this.detailEmployeeId = candidate;
    } else {
      this.detailEmployeeId = this.employees[0]?.id || '';
    }
  }

  render() {
    const t = getTranslation(this.currentLang);
    const emp = this.employees.find((u) => u.id === this.detailEmployeeId) || null;

    if (!emp) {
      return html`
        <div class="page-shell">
          <app-empty-state caption="${t.viewTexts.employeeDetail.emptyNotFound}">
            <app-button slot="action" variant="primary" @click="${() => store.setActiveView('employees')}">
              <span slot="icon-start">${iconChevronLeft(16)}</span>
              <span>${t.employeeDetail.backToEmployees}</span>
            </app-button>
          </app-empty-state>
        </div>
      `;
    }

    const canEdit = store.can('crm:employee:edit');
    const canDelete = store.can('crm:employee:delete');
    const canManageRbac = store.can('system:rbac:manage');
    const canViewCompanies = store.can('crm:company:view');
    const canViewProjects = store.can('workspace:project:view') || store.canInAnyProject('workspace:project:view');
    const canViewTasks = store.canInAnyProject('tasks:task:view');
    const canViewDocs =
      store.can('knowledge:document:view') || store.canInAnyProject('knowledge:document:view');
    const canCreateDoc =
      store.can('knowledge:document:create') || store.canInAnyProject('knowledge:document:create');

    const availableTabs: EmployeeDetailTab[] = ['general'];
    if (canViewTasks) availableTabs.push('tasks');
    if (canViewDocs) availableTabs.push('documents');
    const effectiveTab: EmployeeDetailTab = availableTabs.includes(this.activeTab)
      ? this.activeTab
      : 'general';





    const isEn = t.common.locale.startsWith('en');
    const appRoles = store.getUserAppRolesList(emp);
    const company = store.companies.find((c) => c.id === emp.companyId);

    const empProjects = store.projects
      .filter((p) => store.canAccessProject(p.id))
      .map((p) => {
        const roles = (p.members || []).filter((m) => m.userId === emp.id);
        return roles.length > 0 ? { project: p, roles } : null;
      })
      .filter((x): x is { project: (typeof store.projects)[number]; roles: NonNullable<(typeof store.projects)[number]['members']> } =>
        Boolean(x)
      );

    const totalAllocation = empProjects.reduce(
      (sum, entry) => sum + entry.roles.reduce((rs, r) => rs + r.allocation, 0),
      0
    );

    const empTasks = store.tasks.filter(
      (tk) => tk.assigneeId === emp.id && store.canInProject('tasks:task:view', tk.projectId)
    );
    const activeTasksCount = empTasks.filter((tk) => tk.status !== 'done').length;
    const filteredTasks = empTasks.filter((tk) => {
      if (this.taskFilter === 'active') return tk.status !== 'done';
      if (this.taskFilter === 'done') return tk.status === 'done';
      return true;
    });

    const empTaskIds = new Set(empTasks.map((tk) => tk.id));
    const empDocs = store.documents
      .filter((d) => d.uploadedById === emp.id || (d.taskId ? empTaskIds.has(d.taskId) : false))
      .filter((d) =>
        d.projectId ? store.canInProject('knowledge:document:view', d.projectId) : store.can('knowledge:document:view')
      );










    const empSwitchOptions = this.employees.map((u) => ({
      value: u.id,
      label: `${u.name} · ${u.role}`,
    }));





    const empCal = resolveProductionCalendar(
      emp,
      store.productionCalendars,
      store.getActiveProductionCalendar()?.id
    );


    const empAbsences = this.absences
      .filter((a) => a.userId === emp.id)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
    const isEmpOwner = emp.id === store.currentUserId;
    const canCreateAbsenceForEmp = store.can('time_expenses:absence:create', emp.id, isEmpOwner);
    const canManageAbsences = canCreateAbsenceForEmp;

    return html`
      <div class="page-shell">
        <div class="top-nav-bar">
          <div class="nav-left">
            <app-button
              variant="outline"
              size="sm"
              @click="${() => store.setActiveView('employees')}"
            >
              <span slot="icon-start">${iconChevronLeft(15)}</span>
              <span>${t.employeeDetail.backToEmployees}</span>
            </app-button>

            <div class="emp-switcher">
              <app-select
                size="sm"
                .value="${emp.id}"
                .options="${empSwitchOptions}"
                @change="${(e: CustomEvent<{ value: string }>) =>
                  store.openEmployeeDetail(eventValue(e))}"
              ></app-select>
            </div>
          </div>

          <div class="nav-actions">
            ${canManageRbac
              ? html`
                  <app-button
                    size="sm"
                    variant="outline"
                    @click="${() => store.setActiveView('access-control')}"
                  >
                    <span slot="icon-start">${iconShieldCheck(14)}</span>
                    <span>${t.navigation.accessControl}</span>
                  </app-button>
                `
              : ''}
            ${canEdit
              ? html`
                  <app-button
                    size="sm"
                    variant="secondary"
                    @click="${() => this.openEditModal(emp)}"
                  >
                    <span slot="icon-start">${iconEdit(14)}</span>
                    <span>${t.common.edit}</span>
                  </app-button>
                `
              : ''}
            ${canDelete && emp.id !== store.currentUserId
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

        <!-- Profile Hero Card -->
        <section class="overview-card">
          <div class="hero-top">
            <div class="hero-identity">
              <div class="avatar-emblem-wrap">
                <app-persona
                  size="72"
                  .initials="${emp.avatar}"
                  .presence="${effectivePresence(emp)}"
                  .interactive="${false}"
                ></app-persona>
                <app-entity-emblem class="avatar-entity-badge" entity="employee" size="sm"></app-entity-emblem>
              </div>
              <div class="title-block">
                <div class="title-row">
                  <app-entity-emblem entity="employee" variant="pill" size="sm"></app-entity-emblem>
                  <h1 class="emp-title">${emp.name}</h1>
                  <app-status-chip domain="employee" status="${emp.status || 'active'}" appearance="soft" size="sm"></app-status-chip>
                  ${appRoles.map(
                    (role) => html`
                      <app-badge variant="${role.isSystemAdmin ? 'danger' : 'info'}" appearance="soft" size="sm">
                        ${isEn ? role.nameEn || role.name : role.name}
                      </app-badge>
                    `
                  )}
                </div>
                <div class="emp-sub">
                  <span>${emp.role}</span>
                  ${emp.department ? html`<span aria-hidden="true">·</span><span>${emp.department}</span>` : ''}
                  ${company
                    ? html`
                        <span aria-hidden="true">·</span>
                        ${canViewCompanies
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
                          : html`<span>${company.name}</span>`}
                      `
                    : ''}
                  ${emp.location ? html`<span aria-hidden="true">·</span><span>${emp.location}</span>` : ''}
                </div>
              </div>
            </div>
          </div>

          <div class="kpi-strip">
            <div class="kpi-cell">
              <span class="kpi-label">${t.employeeDetail.totalAllocation}</span>
              <span class="kpi-val ${totalAllocation > 100 ? 'warn' : 'accent'}">${totalAllocation}%</span>
              <span class="kpi-hint">${empProjects.length} ${t.viewTexts.employeeDetail.projectsSuffix}</span>
            </div>
            <div class="kpi-cell">
              <span class="kpi-label">${t.employeeDetail.assignedTasks}</span>
              <span class="kpi-val">${activeTasksCount} / ${empTasks.length}</span>
              <span class="kpi-hint">${t.viewTexts.employeeDetail.activeTotalHint}</span>
            </div>
          </div>

          <app-meta-grid
            columns="3"
            .items="${[
              { label: 'Email', value: emp.email || '—' },
              { label: t.viewTexts.counterparties.labelPhone, value: emp.phone || '—', mono: true },
              { label: t.viewTexts.employees.labelDepartment, value: emp.department || '—' },
              { label: t.viewTexts.employees.labelCompany, value: company?.name || '—' },
              { label: t.viewTexts.employees.labelHireDate, value: emp.hireDate || '—', mono: true },
              {
                label: t.viewTexts.employeeDetail.calendarLabel,
                value: empCal?.name || t.viewTexts.employees.defaultCalendarOption,
              },
            ]}"
          ></app-meta-grid>
        </section>

        <!-- Section Navigation Tabs -->
        <div class="detail-tabs-bar">
          <app-tabs
            size="md"
            .active="${effectiveTab}"
            @tab-change="${(e: CustomEvent<TabsChangeDetail>) => {
              this.activeTab = e.detail.value as EmployeeDetailTab;
            }}"
          >
            <app-tab-item value="general">
              <span slot="start">${iconDashboard(15)}</span>
              <span>${t.viewTexts.employeeDetail.tabGeneral}</span>
            </app-tab-item>

            ${canViewTasks
              ? html`
                  <app-tab-item value="tasks">
                    <span slot="start">${iconKanban(15)}</span>
                    <span>${t.viewTexts.employeeDetail.tabTasks}</span>
                    <app-badge slot="end" variant="default" appearance="soft" size="sm">
                      ${empTasks.length}
                    </app-badge>
                  </app-tab-item>
                `
              : ''}

            ${canViewDocs
              ? html`
                  <app-tab-item value="documents">
                    <span slot="start">${iconFolderOpen(15)}</span>
                    <span>${t.viewTexts.employeeDetail.tabDocuments}</span>
                    <app-badge slot="end" variant="default" appearance="soft" size="sm">
                      ${empDocs.length}
                    </app-badge>
                  </app-tab-item>
                `
              : ''}
          </app-tabs>
        </div>

        <!-- Projects (General tab) -->
        ${effectiveTab === 'general' && canViewProjects
          ? html`
              <div class="tab-panel">
                <app-section-card caption="${t.employeeDetail.projectsTitle}" subtitle="(${empProjects.length})">
                  <span slot="icon">${iconFolder(18)}</span>
                        ${empProjects.length === 0
                          ? html`<app-empty-state compact caption="${t.employeeDetail.noProjects}"></app-empty-state>`
                          : html`
                              <div class="rows-list">
                                ${empProjects.map(({ project, roles }) => {
                                  const roleNames = roles.map((r) => store.getProjectRoleLabel(r.role, t)).join(', ');
                                  const allocSum = roles.reduce((s, r) => s + r.allocation, 0);
                                  const canChat = store.canInProject('knowledge:chat:view', project.id);
                                  return html`
                                    <div class="list-row clickable" @click="${() => store.openProjectDetail(project.id)}">
                                      <div class="row-main">
                                        <div class="row-title">
                                          <span class="color-dot" style="background: ${project.color};"></span>
                                          <span class="row-key">${project.key}</span>
                                          <span>${project.name}</span>
                                        </div>
                                        <div class="row-sub">
                                          <span>${roleNames}</span>
                                          <span>· ${t.viewTexts.projects.thProgress}: ${project.progress}%</span>
                                        </div>
                                      </div>
                                      <div class="row-right" @click="${(e: Event) => e.stopPropagation()}">
                                        <span class="alloc-chip">${allocSum}%</span>
                                        ${canChat
                                          ? html`
                                              <app-button
                                                size="xs"
                                                variant="icon"
                                                title="${t.projectChat.title}"
                                                @click="${() => store.openProjectChat(project.id)}"
                                              >
                                                <span slot="start">${iconMessageSquare(14)}</span>
                                              </app-button>
                                            `
                                          : ''}
                                        <app-button
                                          size="xs"
                                          variant="icon"
                                          title="${t.projectDetail.openProject}"
                                          @click="${() => store.openProjectDetail(project.id)}"
                                        >
                                          <span slot="start">${iconChevronRight(15)}</span>
                                        </app-button>
                                      </div>
                                    </div>
                                  `;
                                })}
                              </div>
                            `}
                </app-section-card>
              </div>
            `
          : ''}

        ${effectiveTab === 'tasks' && canViewTasks
          ? html`
              <div class="tab-panel">
                <app-section-card caption="${t.employeeDetail.tasksTitle}" subtitle="(${filteredTasks.length})">
                        <span slot="icon">${iconKanban()}</span>
                          <app-segmented-switch
                            slot="actions"
                            size="sm"
                            .value="${this.taskFilter}"
                            .options="${[
                              { value: 'active', label: t.viewTexts.employeeDetail.filterActive },
                              { value: 'done', label: t.viewTexts.employeeDetail.filterDone },
                              { value: 'all', label: t.common.all },
                            ]}"
                            @change="${(e: CustomEvent<{ value: string }>) =>
                              (this.taskFilter = eventValue(e) as 'all' | 'active' | 'done')}"
                          ></app-segmented-switch>

                        ${filteredTasks.length === 0
                          ? html`<app-empty-state compact caption="${t.employeeDetail.noTasks}"></app-empty-state>`
                          : html`
                              <div class="rows-list">
                                ${filteredTasks.slice(0, 12).map((task) => {
                                  return html`
                                    <div class="list-row clickable" @click="${() => store.openTaskDetail(task.id)}">
                                      <div class="row-main">
                                        <div class="row-title">
                                          <span class="row-key">${task.id}</span>
                                          <span>${task.title}</span>
                                        </div>
                                        <div class="row-sub">
                                          <span>${t.priority[task.priority]}</span>
                                          <span class="mono">· ${task.dueDate}</span>
                                        </div>
                                      </div>
                                      <div class="row-right">
                                        <app-badge
                                          variant="${task.status === 'done'
                                            ? 'success'
                                            : task.status === 'review'
                                            ? 'warning'
                                            : task.status === 'in_progress'
                                            ? 'primary'
                                            : 'default'}"
                                          appearance="soft"
                                          size="sm"
                                        >
                                          ${t.status[task.status]}
                                        </app-badge>
                                      </div>
                                    </div>
                                  `;
                                })}
                              </div>
                            `}
                </app-section-card>
              </div>
            `
          : ''}

        ${effectiveTab === 'general'
          ? html`
              <div class="tab-panel">
                <!-- Absences & Availability Schedule -->
        <app-section-card caption="${t.employeeDetail.absencesTitle}" subtitle="(${empAbsences.length})">
          <span slot="icon">${iconCalendar()}</span>
          ${canManageAbsences
            ? html`
                <app-button
                  slot="actions"
                  size="sm"
                  variant="primary"
                  @click="${() => {
                    this.editingAbsence = null;
                    this.absenceModalOpen = true;
                  }}"
                >
                  <span slot="icon-start">${iconPlus(14)}</span>
                  <span>${t.employeeDetail.addAbsence}</span>
                </app-button>
              `
            : ''}

          ${empAbsences.length === 0
            ? html`<app-empty-state compact caption="${t.employeeDetail.noAbsences}"></app-empty-state>`
            : html`
                <div class="table-scroll">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>${t.viewTexts.employeeDetail.thAbsenceType}</th>
                        <th>${t.viewTexts.employeeDetail.thAbsencePeriod}</th>
                        <th>${t.viewTexts.employeeDetail.thAbsenceDaysHours}</th>
                        <th>${t.viewTexts.employeeDetail.thAbsenceSubstitute}</th>
                        <th>${t.viewTexts.employeeDetail.thAbsenceStatus}</th>
                        ${canManageAbsences ? html`<th style="text-align: right;"></th>` : ''}
                      </tr>
                    </thead>
                    <tbody>
                      ${empAbsences.map((ab) => {
                        const abCap = getEmployeePeriodCapacity(
                          emp,
                          ab.startDate,
                          ab.endDate,
                          [ab],
                          empCal,
                          { statuses: [ab.status] }
                        );
                        const subUser = ab.substituteUserId
                          ? store.users.find((u) => u.id === ab.substituteUserId)
                          : null;
                        const reduces = doesAbsenceReduceCapacity(ab);
                        return html`
                          <tr>
                            <td>
                              <div class="absence-type-cell">
                                <app-status-chip
                                  domain="absenceType"
                                  status="${ab.type}"
                                  appearance="soft"
                                  size="sm"
                                ></app-status-chip>
                                ${reduces
                                  ? html`<span class="absence-reduce-tag">${t.viewTexts.employeeDetail.reducesCapacityTag}</span>`
                                  : ''}
                              </div>
                            </td>
                            <td>
                              <div class="mono" style="font-weight: 600;">${ab.startDate} → ${ab.endDate}</div>
                              ${ab.reason
                                ? html`<div class="absence-reason-sub">${ab.reason}</div>`
                                : ''}
                            </td>
                            <td class="mono">
                              ${abCap.workingDaysCount}${t.viewTexts.calendar.daysUnit} · ${abCap.absenceHours}${t.viewTexts.calendar.hoursUnit}
                            </td>
                            <td>${subUser?.name || '—'}</td>
                            <td>
                              <app-status-chip
                                domain="absenceStatus"
                                status="${ab.status}"
                                appearance="soft"
                                size="sm"
                              ></app-status-chip>
                            </td>
                            ${store.can('time_expenses:absence:edit', ab.userId, isEmpOwner) ||
                              store.can('time_expenses:absence:delete', ab.userId, isEmpOwner)
                              ? html`
                                  <td style="text-align: right;">
                                    <app-action-row size="sm">
                                      ${store.can('time_expenses:absence:edit', ab.userId, isEmpOwner)
                                        ? html`
                                          <app-button
                                            slot="end"
                                            size="xs"
                                            variant="icon"
                                            title="${t.common.edit}"
                                            @click="${() => {
                                              this.editingAbsence = ab;
                                              this.absenceModalOpen = true;
                                            }}"
                                          >
                                            <span slot="start">${iconEdit(14)}</span>
                                          </app-button>
                                        `
                                        : ''}
                                      ${store.can('time_expenses:absence:delete', ab.userId, isEmpOwner)
                                        ? html`
                                          <app-button
                                            slot="end"
                                            action="delete"
                                            size="xs"
                                            variant="icon"
                                            title="${t.common.delete}"
                                            @click="${() => (this.deletingAbsence = ab)}"
                                          >
                                            <span slot="start">${iconTrash(14)}</span>
                                          </app-button>
                                        `
                                        : ''}
                                    </app-action-row>
                                  </td>
                                `
                              : ''}
                          </tr>
                        `;
                      })}
                    </tbody>
                  </table>
                </div>
              `}
        </app-section-card>

                <app-entity-reminders entity-type="employee" .entityId="${emp.id}"></app-entity-reminders>
              </div>
            `
          : ''}

        ${effectiveTab === 'documents' && canViewDocs
          ? html`
              <div class="tab-panel">
                <app-section-card
                  caption="${t.viewTexts.employeeDetail.documentsSectionTitle}"
                  subtitle="(${empDocs.length})"
                >
                  <span slot="icon">${iconFolderOpen(18)}</span>
                  <div slot="actions" style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                    ${canCreateDoc
                      ? html`
                          <app-button
                            size="sm"
                            variant="primary"
                            @click="${() => this.openLibraryUpload()}"
                          >
                            <span slot="icon-start">${iconUpload(14)}</span>
                            <span>${t.viewTexts.employeeDetail.uploadDocumentButton}</span>
                          </app-button>
                        `
                      : ''}
                    <app-button
                      size="sm"
                      variant="outline"
                      @click="${() => store.openDocuments({ scope: 'all' })}"
                    >
                      <span>${t.viewTexts.employeeDetail.openDocsLibraryButton}</span>
                    </app-button>
                  </div>

                  <app-doc-library
                    scope="employee"
                    entity-id="${emp.id}"
                    upload-label="${t.viewTexts.employeeDetail.uploadDocumentButton}"
                    empty-label="${t.viewTexts.employeeDetail.emptyNoEmployeeDocs}"
                  ></app-doc-library>
                </app-section-card>
              </div>
            `
          : ''}
      </div>

      ${this.renderEditModal(t)}
      ${this.renderDeleteModal(emp, t)}
      ${this.renderQuickTimeModal(emp, empTasks, t)}
      <app-absence-form
        .open="${this.absenceModalOpen}"
        .absence="${this.editingAbsence}"
        .presetUserId="${emp.id}"
        @close="${() => (this.absenceModalOpen = false)}"
        @saved="${() => (this.absenceModalOpen = false)}"
      ></app-absence-form>
      <app-confirm-dialog
        .open="${Boolean(this.deletingAbsence)}"
        size="sm"
        caption="${t.viewTexts.confirmDialogs.absenceDelete.title}"
        action="${this.deletingAbsence
          ? t.viewTexts.confirmDialogs.absenceDelete.action(
              emp.name,
              this.deletingAbsence.startDate,
              this.deletingAbsence.endDate
            )
          : ''}"
        result="${t.viewTexts.confirmDialogs.absenceDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.deletingAbsence = null)}"
        @confirm="${() => {
          if (this.deletingAbsence) {
            store.deleteAbsence(this.deletingAbsence.id);
            this.deletingAbsence = null;
          }
        }}"
      ></app-confirm-dialog>
    `;
  }

  private renderEditModal(_t: ReturnType<typeof getTranslation>) {
    const emp = store.users.find((u) => u.id === this.detailEmployeeId) || null;

    return html`
      <app-employee-form
        .open="${this.editModalOpen}"
        .employee="${emp}"
        @close="${() => (this.editModalOpen = false)}"
        @saved="${() => (this.editModalOpen = false)}"
      ></app-employee-form>
    `;
  }

  private renderDeleteModal(emp: User, t: ReturnType<typeof getTranslation>) {
    return html`
      <app-confirm-dialog
        .open="${this.confirmDeleteOpen}"
        size="sm"
        caption="${t.viewTexts.confirmDialogs.employeeDelete.title}"
        action="${t.viewTexts.confirmDialogs.employeeDelete.action(emp.name)}"
        result="${t.viewTexts.confirmDialogs.employeeDelete.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.common.delete}"
        @cancel="${() => (this.confirmDeleteOpen = false)}"
        @confirm="${() => {
          this.confirmDeleteOpen = false;
          store.deleteEmployee(emp.id);
        }}"
      ></app-confirm-dialog>
    `;
  }

  private renderQuickTimeModal(
    _emp: User,
    _empTasks: typeof store.tasks,
    _t: ReturnType<typeof getTranslation>
  ) {


    return '';
  }

  private openEditModal(_emp: User) {
    this.editModalOpen = true;
  }


}