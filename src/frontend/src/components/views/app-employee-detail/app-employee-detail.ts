import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { effectivePresence } from '../../../domain/presence-tokens';
import {
  doesAbsenceReduceCapacity,
  getEmployeePeriodCapacity,
  getEmployeeSchedule,
  getMonthEndYmd,
  getMonthStartYmd,
  resolveProductionCalendar,
} from '../../../domain/capacity';
import { EmployeeAbsence, User } from '../../../types';
import {
  iconCalendar,
  iconChevronLeft,
  iconChevronRight,
  iconClock,
  iconEdit,
  iconFolder,
  iconKanban,
  iconMessageSquare,
  iconPlus,
  iconShieldCheck,
  iconTrash,
  iconWallet,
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
import styles from './app-employee-detail.css';
import { eventValue } from '../../common/event-value';

@customElement('app-employee-detail')
export class AppEmployeeDetail extends LitElement {
  @state() private employees: User[] = store.users;
  @state() private detailEmployeeId: string = store.detailEmployeeId || store.users[0]?.id || '';
  @state() private currentLang = store.customization.language;
  @state() private taskFilter: 'all' | 'active' | 'done' = 'active';
  @state() private activityTab: 'time' | 'expenses' = 'time';

  // Edit profile modal
  @state() private editModalOpen = false;

  @state() private confirmDeleteOpen = false;

  // Quick Time modal
  @state() private timeModalOpen = false;
  @state() private presetQuickUserId: string | null = null;
  @state() private presetQuickProjectId: string | null = null;
  @state() private presetQuickTaskId: string | null = null;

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
    const canViewTime = store.canInAnyProject('time_expenses:time_entry:view');
    const canLogTime = store.canInAnyProject('time_expenses:time_entry:create');
    const canViewExpenses = store.canInAnyProject('time_expenses:expense:view');
    const canViewRates =
      canEdit ||
      emp.id === store.currentUserId ||
      store.canInAnyProject('finance:contract:view') ||
      store.canInAnyProject('finance:calculation:view') ||
      store.canInAnyProject('finance:invoice:view');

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

    const empTimeEntries = store.timeEntries
      .filter(
        (te) =>
          te.userId === emp.id &&
          store.canInProject('time_expenses:time_entry:view', te.projectId, { ownerId: te.userId })
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    const totalHours = empTimeEntries.reduce((sum, te) => sum + te.hours, 0);
    const billableHours = empTimeEntries
      .filter((te) => te.billable)
      .reduce((sum, te) => sum + te.hours, 0);

    const empExpenses = store.expenses
      .filter(
        (ex) =>
          ex.userId === emp.id &&
          store.canInProject('time_expenses:expense:view', ex.projectId, { ownerId: ex.userId })
      )
      .sort((a, b) => b.date.localeCompare(a.date));

    const hourlyRate = store.getUserHourlyRateRub(emp);
    const estimatedValue = Math.round(billableHours * hourlyRate);

    const empSwitchOptions = this.employees.map((u) => ({
      value: u.id,
      label: `${u.name} · ${u.role}`,
    }));

    const now = new Date();
    const monthStart = getMonthStartYmd(now.getFullYear(), now.getMonth());
    const monthEnd = getMonthEndYmd(now.getFullYear(), now.getMonth());
    const empSchedule = getEmployeeSchedule(emp);
    const empCal = resolveProductionCalendar(
      emp,
      store.productionCalendars,
      store.getActiveProductionCalendar()?.id
    );
    const monthCap = store.getEmployeePeriodCapacity(emp, monthStart, monthEnd, {
      statuses: ['approved'],
    });
    const workDaysNames = empSchedule.workDays
      .map((d) => t.calendar.weekdaysShort[d - 1] || '')
      .filter(Boolean)
      .join(', ');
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

        <!-- Projects & Assigned Tasks -->
        ${canViewProjects || canViewTasks
          ? html`
              <div class="two-col-grid">
                ${canViewProjects
                  ? html`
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
                    `
                  : ''}

                ${canViewTasks
                  ? html`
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
                    `
                  : ''}
              </div>
            `
          : ''}

        <!-- Time Entries & Expenses -->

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

  private renderEditModal(t: ReturnType<typeof getTranslation>) {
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
    emp: User,
    empTasks: typeof store.tasks,
    t: ReturnType<typeof getTranslation>
  ) {
    const firstTask = empTasks.find((tk) => tk.status !== 'done') || empTasks[0] || store.tasks[0];

    return '';
  }

  private openEditModal(emp: User) {
    this.editModalOpen = true;
  }

  private openQuickTimeModal(emp: User) {
    const firstTask =
      store.tasks.find((tk) => tk.assigneeId === emp.id && tk.status !== 'done') ||
      store.tasks.find((tk) => tk.assigneeId === emp.id) ||
      store.tasks[0];
    this.presetQuickUserId = emp.id;
    this.presetQuickProjectId = firstTask?.projectId || null;
    this.presetQuickTaskId = firstTask?.id || null;
    this.timeModalOpen = true;
  }
}