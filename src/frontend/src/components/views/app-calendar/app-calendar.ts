import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import {
  AbsenceStatus,
  AbsenceType,
  Contract,
  EmployeeAbsence,
  ProductionCalendarEntry,
  ProductionDayKind,
  Reminder,
  Task,
} from '../../../types';
import { getTranslation } from '../../../i18n';
import { getRRuleOccurrencesInRange } from '../../../domain/rfc5545';
import { formatMoney } from '../../common/app-money/app-money';
import {
  ABSENCE_TYPE_COLORS,
  computeHeatmapCell,
  eachDateInRange,
  formatYmd,
  getAbsencesOnDate,
  getDayNormHours,
  getEmployeePeriodCapacity,
  getEmployeeProjectAllocations,
  getEmployeeSchedule,
  getIsoWeekNumber,
  getIsoWeekday,
  getMondayYmd,
  getMonthEndYmd,
  getMonthStartYmd,
  getProductionDayEntry,
  parseYmd,
  resolveProductionCalendar,
} from '../../../domain/capacity';
import { effectivePresence } from '../../../domain/presence-tokens';
import { eventValue } from '../../common/event-value';
import {
  iconAlertTriangle,
  iconBell,
  iconCalendar,
  iconCheck,
  iconChevronLeft,
  iconChevronRight,
  iconClock,
  iconDiamond,
  iconEdit,
  iconFileText,
  iconFilter,
  iconPlus,
  iconRepeat,
  iconTrash,
  iconUsers,
  iconX,
} from '../../common/icons';
import '../../common/app-page-header/app-page-header';
import '../../common/app-filter-bar/app-filter-bar';
import '../../common/app-toggle-button/app-toggle-button';
import '../../common/app-kpi-strip/app-kpi-strip';
import '../../dashboard/app-metric-card/app-metric-card';
import '../../common/app-segmented-switch/app-segmented-switch';
import '../../common/app-section-card/app-section-card';
import '../../common/app-button/app-button';
import '../../common/app-select/app-select';
import '../../common/app-input/app-input';
import '../../common/app-date-input/app-date-input';
import '../../common/app-number-input/app-number-input';
import '../../common/app-persona/app-persona';
import '../../common/app-status-chip/app-status-chip';
import '../../common/app-action-row/app-action-row';
import '../../common/app-empty-state/app-empty-state';
import '../../common/app-drawer/app-drawer';
import '../../common/app-modal/app-modal';
import '../../common/app-form-grid/app-form-grid';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-absence-form/app-absence-form';
import styles from './app-calendar.css';

type CalendarSectionMode = 'schedule' | 'absences' | 'production';
type CalendarEventKind = 'task' | 'reminder' | 'contract' | 'absence';

interface CalendarEvent {
  id: string;
  kind: CalendarEventKind;
  dateStr: string;
  title: string;
  tag?: string;
  code?: string;
  meta?: string;
  color: string;
  isMilestone?: boolean;
  isRecurring?: boolean;
  targetId: string;
  taskRef?: Task;
  absenceRef?: EmployeeAbsence;
}

@customElement('app-calendar')
export class AppCalendar extends LitElement {
  @state() private tasks: Task[] = [];
  @state() private reminders: Reminder[] = [];
  @state() private contracts: Contract[] = [];
  @state() private currentLang = store.customization.language;
  @state() private sectionMode: CalendarSectionMode = 'schedule';
  @state() private viewMode: 'month' | 'week' | 'day' = 'month';
  @state() private weekDaysCount: 5 | 7 = 7;

  @state() private showTasks: boolean = true;
  @state() private showReminders: boolean = true;
  @state() private showContracts: boolean = true;
  @state() private showAbsences: boolean = true;
  @state() private employeeFilter: string = 'all';

  private readonly initNow = new Date();
  @state() private currentYear: number = this.initNow.getFullYear();
  @state() private currentMonth: number = this.initNow.getMonth();
  @state() private currentDay: number = this.initNow.getDate();

  // Day Inspector Drawer (Schedule mode)
  @state() private inspectorDateStr: string | null = null;

  // Absences mode filters & form modal
  @state() private absSearch = '';
  @state() private absTypeFilter: 'all' | AbsenceType = 'all';
  @state() private absStatusFilter: 'all' | AbsenceStatus = 'all';
  @state() private absCompanyFilter = 'all';
  @state() private absenceModalOpen = false;
  @state() private editingAbsence: EmployeeAbsence | null = null;
  @state() private presetAbsenceUserId = '';
  @state() private presetAbsenceStart = '';
  @state() private presetAbsenceEnd = '';
  @state() private confirmDeleteAbsence: EmployeeAbsence | null = null;

  // Панель фильтров (отдельна от навигации календаря, §2 канона)
  @state() private filterVisible = false;

  // Production calendar mode
  @state() private prodYear: number = this.initNow.getFullYear();
  @state() private prodDayModalOpen = false;
  @state() private prodDayDate = '';
  @state() private prodDayKind: ProductionDayKind = 'holiday';
  @state() private prodDayTitle = '';
  @state() private prodDayHoursDelta = -1;
  @state() private prodDayHasExisting = false;
  @state() private confirmDeleteProdDay: ProductionCalendarEntry | null = null;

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
    this.reminders = store.reminders.filter((rem) =>
      store.can('workspace:reminder:view', rem.ownerId)
    );
    this.contracts = store.contracts.filter((ctr) =>
      ctr.projectId
        ? store.canInProject('finance:contract:view', ctr.projectId, { ownerId: ctr.ownerId })
        : store.can('finance:contract:view', ctr.ownerId)
    );
    this.currentLang = store.customization.language;

    const storedMode = store.viewModeFor('calendar');
    if (
      storedMode === 'schedule' ||
      storedMode === 'absences' ||
      storedMode === 'production'
    ) {
      this.sectionMode = storedMode;
    }
  }

  private setSectionMode(mode: CalendarSectionMode) {
    this.sectionMode = mode;
    store.setViewMode('calendar', mode);
  }

  private canCreateTaskInSelectedScope(): boolean {
    const selProjectId = store.selectedProjectId;
    return selProjectId !== 'all'
      ? store.canInProject('tasks:task:create', selProjectId)
      : store.canInAnyProject('tasks:task:create');
  }

  private canManageProductionCalendar(): boolean {
    return store.can('workspace:production_calendar:manage');
  }

  private canCreateAbsence(): boolean {
    return store.can('time_expenses:absence:create', store.currentUserId, true);
  }

  private canEditAbsence(ab: EmployeeAbsence): boolean {
    return store.can('time_expenses:absence:edit', ab.userId, ab.userId === store.currentUserId);
  }

  private canDeleteAbsence(ab: EmployeeAbsence): boolean {
    return store.can('time_expenses:absence:delete', ab.userId, ab.userId === store.currentUserId);
  }

  private canApproveAbsence(): boolean {
    return store.can('time_expenses:absence:approve');
  }

  private getPriorityColor(priority: Task['priority']): string {
    switch (priority) {
      case 'urgent':
        return '#ef4444';
      case 'high':
        return '#f59e0b';
      case 'medium':
        return '#0284c7';
      default:
        return '#64748b';
    }
  }

  private openAbsenceCreate(userId = '', startDate = '', endDate = '') {
    this.editingAbsence = null;
    this.presetAbsenceUserId = userId;
    this.presetAbsenceStart = startDate || formatYmd(new Date());
    this.presetAbsenceEnd = endDate || this.presetAbsenceStart;
    this.absenceModalOpen = true;
  }

  private openAbsenceEdit(absence: EmployeeAbsence) {
    this.editingAbsence = absence;
    this.presetAbsenceUserId = absence.userId;
    this.presetAbsenceStart = absence.startDate;
    this.presetAbsenceEnd = absence.endDate;
    this.absenceModalOpen = true;
  }

  private openProdDayEditor(dateStr: string) {
    if (!this.canManageProductionCalendar()) return;
    const cal = store.getActiveProductionCalendar();
    const existing = getProductionDayEntry(dateStr, cal);
    this.prodDayDate = dateStr;
    this.prodDayHasExisting = Boolean(existing);
    if (existing) {
      this.prodDayKind = existing.kind;
      this.prodDayTitle = existing.title;
      this.prodDayHoursDelta = typeof existing.hoursDelta === 'number' ? existing.hoursDelta : -1;
    } else {
      const iso = getIsoWeekday(dateStr);
      this.prodDayKind = iso >= 6 ? 'working_weekend' : 'holiday';
      this.prodDayTitle = '';
      this.prodDayHoursDelta = -1;
    }
    this.prodDayModalOpen = true;
  }

  private saveProdDay() {
    const cal = store.getActiveProductionCalendar();
    const t = getTranslation(this.currentLang);
    if (!cal || !this.prodDayDate) return;
    const title = this.prodDayTitle.trim() || t.productionCalendar.kinds[this.prodDayKind];
    store.upsertProductionDay(cal.id, {
      date: this.prodDayDate,
      kind: this.prodDayKind,
      title,
      hoursDelta: this.prodDayKind === 'shortened' ? this.prodDayHoursDelta : undefined,
    });
    this.prodDayModalOpen = false;
  }

  private collectEventsInRange(
    rangeStartStr: string,
    rangeEndStr: string,
    t: ReturnType<typeof getTranslation>
  ): Map<string, CalendarEvent[]> {
    const byDate = new Map<string, CalendarEvent[]>();
    const selProjectId = store.selectedProjectId;
    const query = store.searchQuery.trim().toLowerCase();

    const pushEvent = (ev: CalendarEvent) => {
      if (query) {
        const hay = `${ev.title} ${ev.tag || ''} ${ev.code || ''} ${ev.meta || ''}`.toLowerCase();
        if (!hay.includes(query)) return;
      }
      const list = byDate.get(ev.dateStr);
      if (list) list.push(ev);
      else byDate.set(ev.dateStr, [ev]);
    };

    if (this.showAbsences) {
      for (const ab of store.absences) {
        if (ab.status === 'rejected' || ab.status === 'cancelled') continue;
        if (this.employeeFilter !== 'all' && ab.userId !== this.employeeFilter) continue;
        if (ab.endDate < rangeStartStr || ab.startDate > rangeEndStr) continue;

        const user = store.users.find((u) => u.id === ab.userId);
        if (!user) continue;
        const spanStart = ab.startDate > rangeStartStr ? ab.startDate : rangeStartStr;
        const spanEnd = ab.endDate < rangeEndStr ? ab.endDate : rangeEndStr;
        const dates = eachDateInRange(spanStart, spanEnd, 62);
        const typeLabel = t.absences.types[ab.type];
        const color = ABSENCE_TYPE_COLORS[ab.type];
        for (const dateStr of dates) {
          pushEvent({
            id: `abs-${ab.id}-${dateStr}`,
            kind: 'absence',
            dateStr,
            title: user.name,
            tag: typeLabel,
            meta: t.absences.statuses[ab.status],
            color,
            targetId: ab.id,
            absenceRef: ab,
          });
        }
      }
    }

    if (this.showTasks) {
      for (const task of this.tasks) {
        if (selProjectId !== 'all' && task.projectId !== selProjectId) continue;
        if (this.employeeFilter !== 'all' && task.assigneeId !== this.employeeFilter) continue;
        if (!task.startDate || !task.dueDate) continue;
        if (task.dueDate < rangeStartStr || task.startDate > rangeEndStr) continue;

        const spanStartStr = task.startDate > rangeStartStr ? task.startDate : rangeStartStr;
        const spanEndStr = task.dueDate < rangeEndStr ? task.dueDate : rangeEndStr;
        const dates = eachDateInRange(spanStartStr, spanEndStr, 62);
        const color = this.getPriorityColor(task.priority);

        for (const dateStr of dates) {
          pushEvent({
            id: `task-${task.id}-${dateStr}`,
            kind: 'task',
            dateStr,
            title: task.title,
            code: task.id,
            meta: `${task.estimatedHours} ${t.common.hours}`,
            color,
            isMilestone: Boolean(task.isMilestone),
            targetId: task.id,
            taskRef: task,
          });
        }
      }
    }

    if (this.showReminders) {
      for (const rem of this.reminders) {
        if (rem.status === 'cancelled') continue;
        if (
          this.employeeFilter !== 'all' &&
          rem.ownerId !== this.employeeFilter &&
          !(rem.assigneeIds || []).includes(this.employeeFilter)
        ) {
          continue;
        }
        if (
          selProjectId !== 'all' &&
          rem.entityType === 'project' &&
          rem.entityId &&
          rem.entityId !== selProjectId
        ) {
          continue;
        }
        const occs = getRRuleOccurrencesInRange(
          rem.dueAt,
          rem.recurrence,
          rangeStartStr,
          rangeEndStr,
          120
        );
        const color =
          rem.priority === 'urgent'
            ? '#ef4444'
            : rem.priority === 'high'
            ? '#f59e0b'
            : '#a855f7';

        for (const dtStr of occs) {
          const dateStr = dtStr.slice(0, 10);
          const timePart = dtStr.slice(11, 16);
          pushEvent({
            id: `rem-${rem.id}-${dtStr}`,
            kind: 'reminder',
            dateStr,
            title: rem.title,
            tag: rem.recurrence?.enabled ? t.viewTexts.calendar.recurrenceTag : undefined,
            meta: timePart || undefined,
            color,
            isRecurring: Boolean(rem.recurrence?.enabled),
            targetId: rem.id,
          });
        }
      }
    }

    if (this.showContracts && this.employeeFilter === 'all') {
      for (const ctr of this.contracts) {
        if (ctr.status === 'terminated') continue;
        if (selProjectId !== 'all' && ctr.projectId && ctr.projectId !== selProjectId) continue;

        const title = `${ctr.number} · ${ctr.title}`;
        const amountStr = formatMoney(ctr.amount, ctr.currency);

        if (ctr.startDate >= rangeStartStr && ctr.startDate <= rangeEndStr) {
          pushEvent({
            id: `ctr-start-${ctr.id}`,
            kind: 'contract',
            dateStr: ctr.startDate,
            title,
            code: ctr.number,
            tag: t.viewTexts.calendar.contractStartTag,
            meta: amountStr,
            color: '#10b981',
            targetId: ctr.id,
          });
        }

        if (ctr.endDate >= rangeStartStr && ctr.endDate <= rangeEndStr) {
          pushEvent({
            id: `ctr-end-${ctr.id}`,
            kind: 'contract',
            dateStr: ctr.endDate,
            title,
            code: ctr.number,
            tag: t.viewTexts.calendar.contractEndTag,
            meta: amountStr,
            color: '#f97316',
            targetId: ctr.id,
          });
        }
      }
    }

    return byDate;
  }

  private openCalendarEvent(ev: CalendarEvent) {
    if (ev.kind === 'absence' && ev.absenceRef) {
      this.openAbsenceEdit(ev.absenceRef);
      return;
    }
    if (ev.kind === 'task') {
      if (ev.taskRef && store.canInProject('tasks:task:edit', ev.taskRef.projectId)) {
        store.openEditTaskModal(ev.taskRef);
      } else {
        store.openTaskDetail(ev.targetId);
      }
      return;
    }
    if (ev.kind === 'reminder') {
      store.openReminderDetail(ev.targetId);
      return;
    }
    if (ev.kind === 'contract') {
      store.openContractDetail(ev.targetId);
    }
  }

  private focusDayView(dateStr: string) {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return;
    this.currentYear = y;
    this.currentMonth = m - 1;
    this.currentDay = d;
    this.viewMode = 'day';
  }

  private getWeekDays(): {
    date: Date;
    dateStr: string;
    weekdayIdx: number;
    dayNum: number;
    isWeekend: boolean;
    isToday: boolean;
  }[] {
    const todayStr = formatYmd(new Date());
    const anchor = new Date(this.currentYear, this.currentMonth, this.currentDay);
    const monOffset = (anchor.getDay() + 6) % 7;
    const monday = new Date(anchor);
    monday.setDate(anchor.getDate() - monOffset);

    const days = [];
    for (let i = 0; i < this.weekDaysCount; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const dateStr = formatYmd(d);
      const dayOfWeek = d.getDay();
      days.push({
        date: d,
        dateStr,
        weekdayIdx: i,
        dayNum: d.getDate(),
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
        isToday: dateStr === todayStr,
      });
    }
    return days;
  }

  private getPeriodLabel(t: ReturnType<typeof getTranslation>): string {
    const monthName = t.calendar.months[this.currentMonth] || '';
    if (this.sectionMode === 'absences' || this.viewMode === 'month') {
      return `${monthName} ${this.currentYear}`;
    }

    if (this.viewMode === 'week') {
      const days = this.getWeekDays();
      const first = days[0].date;
      const last = days[days.length - 1].date;
      const mFirst = t.calendar.monthsShort[first.getMonth()] || '';
      const mLast = t.calendar.monthsShort[last.getMonth()] || '';
      if (first.getMonth() === last.getMonth()) {
        return `${first.getDate()}–${last.getDate()} ${mLast} ${last.getFullYear()}`;
      }
      return `${first.getDate()} ${mFirst} – ${last.getDate()} ${mLast} ${last.getFullYear()}`;
    }

    const d = new Date(this.currentYear, this.currentMonth, this.currentDay);
    const weekdayIdx = (d.getDay() + 6) % 7;
    const weekdayFull = t.calendar.weekdaysFull[weekdayIdx] || '';
    return `${weekdayFull}, ${this.currentDay} ${monthName} ${this.currentYear}`;
  }

  private renderEventIcon(ev: CalendarEvent) {
    if (ev.kind === 'reminder') return ev.isRecurring ? iconRepeat(11) : iconBell(11);
    if (ev.kind === 'contract') return iconFileText(11);
    if (ev.isMilestone) return iconDiamond(11);
    return html`<span class="pill-dot"></span>`;
  }

  private goToday() {
    const now = new Date();
    this.currentYear = now.getFullYear();
    this.currentMonth = now.getMonth();
    this.currentDay = now.getDate();
  }

  private prevPeriod() {
    if (this.sectionMode === 'absences' || this.viewMode === 'month') {
      if (this.currentMonth === 0) {
        this.currentMonth = 11;
        this.currentYear -= 1;
      } else {
        this.currentMonth -= 1;
      }
      this.currentDay = 1;
      return;
    }

    const d = new Date(this.currentYear, this.currentMonth, this.currentDay);
    d.setDate(d.getDate() - (this.viewMode === 'week' ? 7 : 1));
    this.currentYear = d.getFullYear();
    this.currentMonth = d.getMonth();
    this.currentDay = d.getDate();
  }

  private nextPeriod() {
    if (this.sectionMode === 'absences' || this.viewMode === 'month') {
      if (this.currentMonth === 11) {
        this.currentMonth = 0;
        this.currentYear += 1;
      } else {
        this.currentMonth += 1;
      }
      this.currentDay = 1;
      return;
    }

    const d = new Date(this.currentYear, this.currentMonth, this.currentDay);
    d.setDate(d.getDate() + (this.viewMode === 'week' ? 7 : 1));
    this.currentYear = d.getFullYear();
    this.currentMonth = d.getMonth();
    this.currentDay = d.getDate();
  }

  private renderKpiStrip(t: ReturnType<typeof getTranslation>) {
    const vc = t.viewTexts.calendar;
    const todayStr = formatYmd(new Date());
    const cal = store.getActiveProductionCalendar();
    const mStart = getMonthStartYmd(this.currentYear, this.currentMonth);
    const mEnd = getMonthEndYmd(this.currentYear, this.currentMonth);
    const monthCap = getEmployeePeriodCapacity(undefined, mStart, mEnd, [], cal);

    const absentTodayIds = new Set(
      store.absences
        .filter((a) => a.status === 'approved' && a.startDate <= todayStr && a.endDate >= todayStr)
        .map((a) => a.userId)
    );

    const wStart = getMondayYmd(todayStr);
    const wEnd = formatYmd(new Date(parseYmd(wStart).getTime() + 6 * 86400000));
    const weekBucket = {
      key: wStart,
      label: `W${getIsoWeekNumber(wStart)}`,
      subLabel: '',
      startDate: wStart,
      endDate: wEnd,
    };
    const pendingCount = store.absences.filter((a) => a.status === 'planned').length;

    return html`
      <app-kpi-strip columns="3">
        <app-metric-card
          size="compact"
          label="${vc.kpiWorkDaysMonth}"
          value="${monthCap.workingDaysCount}"
          subtitle="${vc.kpiSubShortened(monthCap.shortenedDaysCount)}"
          .icon="${iconCalendar()}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${vc.kpiNorm40Month}"
          value="${monthCap.calendarNormHours}${vc.hoursUnit}"
          subtitle="${cal?.name || t.productionCalendar.defaultScheduleName}"
          .icon="${iconClock(18)}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${vc.kpiAbsentToday}"
          value="${absentTodayIds.size}"
          subtitle="${vc.kpiSubEmployeesTotal(store.users.length)}"
          valueColor="${absentTodayIds.size > 0 ? '#fbbf24' : '#34d399'}"
          .icon="${iconUsers(18)}"
        ></app-metric-card>
      </app-kpi-strip>
    `;
  }

  private renderScheduleMode(t: ReturnType<typeof getTranslation>) {
    const vc = t.viewTexts.calendar;

    return html`
      <div class="calendar-shell">
        <div class="calendar-toolbar">
          <div class="nav-controls">
            <app-button size="sm" variant="outline" @click="${this.goToday}">
              ${t.calendar.today}
            </app-button>
            <app-button
              size="sm"
              variant="secondary"
              icon-only
              aria-label="${t.pagination.prev}"
              @click="${this.prevPeriod}"
            >
              ${iconChevronLeft(14)}
            </app-button>
            <app-button
              size="sm"
              variant="secondary"
              icon-only
              aria-label="${t.pagination.next}"
              @click="${this.nextPeriod}"
            >
              ${iconChevronRight(14)}
            </app-button>
            <span class="period-title">${this.getPeriodLabel(t)}</span>
          </div>

          <div class="toolbar-right">
            ${this.viewMode === 'week'
              ? html`
                  <app-segmented-switch
                    size="sm"
                    .options="${[
                      { value: '7', label: vc.sevenDays },
                      { value: '5', label: vc.fiveDays },
                    ]}"
                    .value="${String(this.weekDaysCount)}"
                    @change="${(e: CustomEvent) => (this.weekDaysCount = Number(eventValue(e)) as 5 | 7)}"
                  ></app-segmented-switch>
                `
              : ''}

            <app-segmented-switch
              size="sm"
              .options="${[
                { value: 'month', label: t.calendar.month },
                { value: 'week', label: t.calendar.week },
                { value: 'day', label: t.calendar.day },
              ]}"
              .value="${this.viewMode}"
              @change="${(e: CustomEvent) => (this.viewMode = eventValue(e) as 'month' | 'week' | 'day')}"
            ></app-segmented-switch>
          </div>
        </div>

        <div class="calendar-viewport">
          ${this.viewMode === 'month'
            ? this.renderMonthView(t)
            : this.viewMode === 'week'
            ? this.renderWeekView(t)
            : this.renderDayView(t)}
        </div>
      </div>
    `;
  }

  private renderMonthView(t: ReturnType<typeof getTranslation>) {
    const todayStr = formatYmd(new Date());
    const cal = store.getActiveProductionCalendar();
    const firstDayOfMonth = new Date(this.currentYear, this.currentMonth, 1);
    const lastDayOfMonth = new Date(this.currentYear, this.currentMonth + 1, 0);

    const startDayOfWeek = (firstDayOfMonth.getDay() + 6) % 7;
    const daysInMonth = lastDayOfMonth.getDate();

    const cells: { dateStr: string; dayNum: number; otherMonth: boolean; isToday: boolean }[] = [];

    const prevMonthLastDay = new Date(this.currentYear, this.currentMonth, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i;
      const m = this.currentMonth === 0 ? 12 : this.currentMonth;
      const y = this.currentMonth === 0 ? this.currentYear - 1 : this.currentYear;
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      cells.push({ dateStr, dayNum, otherMonth: true, isToday: dateStr === todayStr });
    }

    for (let i = 1; i <= daysInMonth; i++) {
      const dateStr = `${this.currentYear}-${String(this.currentMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      cells.push({ dateStr, dayNum: i, otherMonth: false, isToday: dateStr === todayStr });
    }

    const totalCells = cells.length <= 35 ? 35 : 42;
    const remaining = totalCells - cells.length;
    for (let i = 1; i <= remaining; i++) {
      const m = this.currentMonth === 11 ? 1 : this.currentMonth + 2;
      const y = this.currentMonth === 11 ? this.currentYear + 1 : this.currentYear;
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      cells.push({ dateStr, dayNum: i, otherMonth: true, isToday: dateStr === todayStr });
    }

    const rangeStartStr = cells[0].dateStr;
    const rangeEndStr = cells[cells.length - 1].dateStr;
    const eventsByDate = this.collectEventsInRange(rangeStartStr, rangeEndStr, t);
    const maxVisibleEvents = totalCells === 42 ? 2 : 3;

    return html`
      <div class="month-grid">
        <div class="weekdays-header">
          ${t.calendar.weekdaysShort.map((w) => html`<div class="weekday-cell">${w}</div>`)}
        </div>
        <div class="days-matrix">
          ${cells.map((cell) => {
            const dayEvents = eventsByDate.get(cell.dateStr) || [];
            const extraCount = dayEvents.length - maxVisibleEvents;
            const dayNorm = getDayNormHours(undefined, cell.dateStr, cal);
            const entry = dayNorm.entry;

            return html`
              <div
                class="day-cell ${cell.otherMonth ? 'other-month' : ''} ${cell.isToday ? 'is-today' : ''} ${dayNorm.isWeekend ? 'is-weekend' : ''} ${dayNorm.isHoliday ? 'is-holiday' : ''} ${dayNorm.isShortened ? 'is-shortened' : ''}"
                @click="${() => (this.inspectorDateStr = cell.dateStr)}"
              >
                <div class="cell-top">
                  <div class="cell-top-left">
                    <span class="cell-number">${cell.dayNum}</span>
                    ${entry
                      ? html`
                          <span class="day-prod-badge kind-${entry.kind}" title="${entry.title}">
                            ${t.productionCalendar.kindsShort[entry.kind]}
                          </span>
                        `
                      : ''}
                  </div>
                  ${extraCount > 0
                    ? html`
                        <button
                          type="button"
                          class="cell-more"
                          @click="${(e: MouseEvent) => {
                            e.stopPropagation();
                            this.focusDayView(cell.dateStr);
                          }}"
                        >
                          ${t.viewTexts.calendar.moreEventsLabel(extraCount)}
                        </button>
                      `
                    : ''}
                </div>
                <div class="tasks-in-cell">
                  ${dayEvents.slice(0, maxVisibleEvents).map((ev) => {
                    const tip = [ev.tag, ev.title, ev.meta].filter(Boolean).join(' · ');
                    return html`
                      <div
                        class="calendar-task-pill kind-${ev.kind}"
                        style="--ev-color: ${ev.color};"
                        @click="${(e: MouseEvent) => {
                          e.stopPropagation();
                          this.openCalendarEvent(ev);
                        }}"
                        title="${tip}"
                      >
                        <span class="pill-marker">${this.renderEventIcon(ev)}</span>
                        <span class="pill-title">${ev.tag ? `${ev.tag}: ${ev.title}` : ev.title}</span>
                      </div>
                    `;
                  })}
                </div>
              </div>
            `;
          })}
        </div>
      </div>
    `;
  }

  private renderWeekView(t: ReturnType<typeof getTranslation>) {
    const days = this.getWeekDays();
    const cal = store.getActiveProductionCalendar();
    const rangeStartStr = days[0].dateStr;
    const rangeEndStr = days[days.length - 1].dateStr;
    const eventsByDate = this.collectEventsInRange(rangeStartStr, rangeEndStr, t);

    return html`
      <div class="week-columns-grid cols-${this.weekDaysCount}">
        ${days.map((d) => {
          const dayEvents = eventsByDate.get(d.dateStr) || [];
          const weekdayLabel = t.calendar.weekdaysShort[d.weekdayIdx] || '';
          const dayNorm = getDayNormHours(undefined, d.dateStr, cal);
          const canCreateTask = this.canCreateTaskInSelectedScope();

          return html`
            <div
              class="week-day-col ${d.isWeekend ? 'is-weekend' : ''} ${dayNorm.isHoliday ? 'is-holiday' : ''} ${d.isToday ? 'is-today' : ''}"
            >
              <div class="week-col-header">
                <div class="week-col-date">
                  <span class="week-day-name">${weekdayLabel}</span>
                  <span class="week-day-num">${d.dayNum}</span>
                  ${dayNorm.entry
                    ? html`
                        <span class="day-prod-badge kind-${dayNorm.entry.kind}" title="${dayNorm.entry.title}">
                          ${t.productionCalendar.kindsShort[dayNorm.entry.kind]}
                        </span>
                      `
                    : ''}
                </div>
                <div class="week-col-actions">
                  ${dayEvents.length > 0 ? html`<span class="week-count">${dayEvents.length}</span>` : ''}
                  ${canCreateTask
                    ? html`
                        <button
                          type="button"
                          class="week-add-btn"
                          title="${t.common.add}"
                          @click="${() => store.openCreateTaskModal({ date: d.dateStr })}"
                        >
                          ${iconPlus(13)}
                        </button>
                      `
                    : ''}
                </div>
              </div>

              <div class="week-col-body" @click="${() => (this.inspectorDateStr = d.dateStr)}">
                ${dayEvents.length === 0
                  ? html`<div class="week-empty-hint">${t.viewTexts.calendar.emptyDayEvents}</div>`
                  : dayEvents.map((ev) => {
                      const assignee = ev.taskRef
                        ? store.users.find((u) => u.id === ev.taskRef!.assigneeId)
                        : ev.absenceRef
                        ? store.users.find((u) => u.id === ev.absenceRef!.userId)
                        : undefined;
                      const badgeText = ev.tag || ev.code || '';

                      return html`
                        <div
                          class="week-task-card kind-${ev.kind}"
                          style="--ev-color: ${ev.color};"
                          @click="${(e: MouseEvent) => {
                            e.stopPropagation();
                            this.openCalendarEvent(ev);
                          }}"
                          title="${ev.title}"
                        >
                          <div class="week-task-top">
                            <span class="week-task-id">${badgeText}</span>
                            <span class="week-ev-icon">${this.renderEventIcon(ev)}</span>
                          </div>
                          <div class="week-task-title">${ev.title}</div>
                          <div class="week-task-footer">
                            ${assignee
                              ? html`
                                  <app-persona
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
                              : html`<span>${ev.code || ''}</span>`}
                            <span class="mono">${ev.meta || ''}</span>
                          </div>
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

  private renderDayView(t: ReturnType<typeof getTranslation>) {
    const activeDate = new Date(this.currentYear, this.currentMonth, this.currentDay);
    const activeDateStr = formatYmd(activeDate);
    const eventsByDate = this.collectEventsInRange(activeDateStr, activeDateStr, t);
    const dayEvents = eventsByDate.get(activeDateStr) || [];

    return html`
      <div class="linear-view-container">
        <div class="linear-card">
          <div class="linear-list">
            ${dayEvents.length === 0
              ? html`<div class="linear-empty-state">${t.viewTexts.calendar.emptyDayEvents}</div>`
              : dayEvents.map(
                  (ev) => html`
                    <div
                      class="linear-task-item kind-${ev.kind}"
                      style="--ev-color: ${ev.color};"
                      @click="${() => this.openCalendarEvent(ev)}"
                    >
                      <div class="linear-task-main">
                        <span class="linear-ev-marker">${this.renderEventIcon(ev)}</span>
                        ${ev.tag
                          ? html`<span class="linear-ev-tag">${ev.tag}</span>`
                          : ev.code
                          ? html`<span class="linear-task-code">${ev.code}</span>`
                          : ''}
                        <span class="linear-task-title">${ev.title}</span>
                      </div>
                      ${ev.meta ? html`<span class="linear-task-meta">${ev.meta}</span>` : ''}
                    </div>
                  `
                )}
          </div>
        </div>
      </div>
    `;
  }

  private renderDayInspectorDrawer(t: ReturnType<typeof getTranslation>) {
    const dateStr = this.inspectorDateStr;
    const vc = t.viewTexts.calendar;
    if (!dateStr) {
      return html`
        <app-drawer
          ?open="${false}"
          placement="end"
          caption=""
          @close="${() => (this.inspectorDateStr = null)}"
        ></app-drawer>
      `;
    }

    const cal = store.getActiveProductionCalendar();
    const dayNorm = getDayNormHours(undefined, dateStr, cal);
    const dayAbsences = store.absences.filter(
      (a) =>
        (a.status === 'approved' || a.status === 'planned') &&
        a.startDate <= dateStr &&
        a.endDate >= dateStr
    );
    const dayEvents = (this.collectEventsInRange(dateStr, dateStr, t).get(dateStr) || []).filter(
      (ev) => ev.kind !== 'absence'
    );

    return html`
      <app-drawer
        ?open="${true}"
        placement="end"
        caption="${vc.dayInspectorTitle(dateStr)}"
        style="--drawer-size: 430px;"
        @close="${() => (this.inspectorDateStr = null)}"
      >
        <div class="drawer-body">
          <div class="drawer-section">
            <div class="drawer-section-title">${vc.dayNormTitle}</div>
            ${dayNorm.entry
              ? html`
                  <div class="drawer-item" @click="${() => this.canManageProductionCalendar() && this.openProdDayEditor(dateStr)}">
                    <span>${dayNorm.entry.title}</span>
                    <app-status-chip domain="productionDay" status="${dayNorm.entry.kind}" size="sm"></app-status-chip>
                  </div>
                `
              : html`
                  <div class="drawer-item" @click="${() => this.canManageProductionCalendar() && this.openProdDayEditor(dateStr)}">
                    <span>${dayNorm.isWeekend ? vc.dayStandardWeekend : vc.dayStandardWorkday}</span>
                    <span class="mono">${dayNorm.normHours}${vc.hoursUnit}</span>
                  </div>
                `}
          </div>

          <div class="drawer-section">
            <div class="drawer-section-title">${vc.dayAbsencesTitle}</div>
            ${dayAbsences.length === 0
              ? html`<div class="reason-cell">${vc.noAbsencesFound}</div>`
              : dayAbsences.map((ab) => {
                  const user = store.users.find((u) => u.id === ab.userId);
                  return html`
                    <div
                      class="drawer-item"
                      @click="${() => {
                        this.inspectorDateStr = null;
                        this.openAbsenceEdit(ab);
                      }}"
                    >
                      <span>${user?.name || ab.userId} · ${t.absences.types[ab.type]}</span>
                      <app-status-chip domain="absenceStatus" status="${ab.status}" size="sm"></app-status-chip>
                    </div>
                  `;
                })}
          </div>

          <div class="drawer-section">
            <div class="drawer-section-title">${vc.dayEventsTitle}</div>
            ${dayEvents.length === 0
              ? html`<div class="reason-cell">${vc.emptyDayEvents}</div>`
              : dayEvents.map(
                  (ev) => html`
                    <div
                      class="drawer-item"
                      @click="${() => {
                        this.inspectorDateStr = null;
                        this.openCalendarEvent(ev);
                      }}"
                    >
                      <span>${ev.tag ? `${ev.tag}: ` : ''}${ev.title}</span>
                      <span class="mono">${ev.meta || ev.code || ''}</span>
                    </div>
                  `
                )}
          </div>

          <div class="drawer-actions">
            ${this.canCreateTaskInSelectedScope()
              ? html`
                  <app-button
                    variant="secondary"
                    size="sm"
                    @click="${() => {
                      this.inspectorDateStr = null;
                      store.openCreateTaskModal({ date: dateStr });
                    }}"
                  >
                    <span>${vc.dayQuickTask}</span>
                  </app-button>
                `
              : ''}
            <app-button
              variant="primary"
              size="sm"
              @click="${() => {
                this.inspectorDateStr = null;
                this.openAbsenceCreate(this.employeeFilter !== 'all' ? this.employeeFilter : '', dateStr, dateStr);
              }}"
            >
              <span>${vc.dayQuickAbsence}</span>
            </app-button>
          </div>
        </div>
      </app-drawer>
    `;
  }

  private renderAbsencesMode(t: ReturnType<typeof getTranslation>) {
    const vc = t.viewTexts.calendar;
    const mStart = getMonthStartYmd(this.currentYear, this.currentMonth);
    const mEnd = getMonthEndYmd(this.currentYear, this.currentMonth);
    const monthDates = eachDateInRange(mStart, mEnd, 32);
    const todayStr = formatYmd(new Date());
    const search = this.absSearch.trim().toLowerCase();

    const filteredUsers = store.users.filter((u) => {
      if (this.absCompanyFilter !== 'all' && u.companyId !== this.absCompanyFilter) return false;
      if (search) {
        const hay = `${u.name} ${u.role} ${u.department}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const filteredAbsences = store.absences
      .filter((ab) => {
        if (this.absTypeFilter !== 'all' && ab.type !== this.absTypeFilter) return false;
        if (this.absStatusFilter !== 'all' && ab.status !== this.absStatusFilter) return false;
        const user = store.users.find((u) => u.id === ab.userId);
        if (this.absCompanyFilter !== 'all' && user?.companyId !== this.absCompanyFilter) return false;
        if (search) {
          const hay = `${user?.name || ''} ${ab.reason || ''} ${t.absences.types[ab.type]}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate));

    return html`
      <div class="timeline-controls">
        <div class="nav-controls">
          <app-button size="sm" variant="outline" @click="${this.goToday}">
            ${t.calendar.today}
          </app-button>
          <app-button
            size="sm"
            variant="secondary"
            icon-only
            aria-label="${t.pagination.prev}"
            @click="${this.prevPeriod}"
          >
            ${iconChevronLeft(14)}
          </app-button>
          <app-button
            size="sm"
            variant="secondary"
            icon-only
            aria-label="${t.pagination.next}"
            @click="${this.nextPeriod}"
          >
            ${iconChevronRight(14)}
          </app-button>
          <span class="period-title">${this.getPeriodLabel(t)}</span>
        </div>
      </div>

      <app-section-card caption="${vc.timelineTitle}" subtitle="${vc.timelineSubtitle}">
        <div class="timeline-scroll">
          <table class="timeline-table">
            <thead>
              <tr>
                <th class="tl-sticky-emp">${vc.thEmployee}</th>
                ${monthDates.map((dateStr) => {
                  const d = parseYmd(dateStr);
                  const wdIdx = (d.getDay() + 6) % 7;
                  const cal = store.getActiveProductionCalendar();
                  const info = getDayNormHours(undefined, dateStr, cal);
                  return html`
                    <th
                      class="tl-day-th ${info.isWeekend ? 'is-weekend' : ''} ${info.isHoliday ? 'is-holiday' : ''} ${info.isShortened ? 'is-shortened' : ''} ${dateStr === todayStr ? 'is-today' : ''}"
                      title="${info.entry?.title || dateStr}"
                    >
                      <div class="tl-day-num">${d.getDate()}</div>
                      <div class="tl-day-wd">${t.calendar.weekdaysShort[wdIdx]}</div>
                    </th>
                  `;
                })}
                <th class="tl-sticky-sum">${vc.colSummaryAvail}</th>
              </tr>
            </thead>
            <tbody>
              ${filteredUsers.map((user) => {
                const cap = store.getEmployeePeriodCapacity(user, mStart, mEnd, {
                  statuses: ['approved', 'planned'],
                });
                const alloc = getEmployeeProjectAllocations(user.id, store.projects);
                const cal = store.getActiveProductionCalendar(user);
                const sch = getEmployeeSchedule(user);

                return html`
                  <tr>
                    <td class="tl-sticky-emp">
                      <app-persona
                        size="24"
                        .initials="${user.avatar}"
                        .presence="${effectivePresence(user)}"
                        .primaryText="${user.name}"
                        .secondaryText="${sch.weeklyNormHours}${vc.hoursUnit} · ${alloc.totalPct}%"
                        .tooltip="${user.name} — ${user.role}"
                        interactive
                        @click="${() => store.openEmployeeDetail(user.id)}"
                      ></app-persona>
                    </td>
                    ${monthDates.map((dateStr) => {
                      const info = getDayNormHours(user, dateStr, cal);
                      const absList = getAbsencesOnDate(user.id, dateStr, store.absences, [
                        'approved',
                        'planned',
                      ]).filter((a) => this.absTypeFilter === 'all' || a.type === this.absTypeFilter);
                      const primaryAbs = absList[0];
                      const absColor = primaryAbs ? ABSENCE_TYPE_COLORS[primaryAbs.type] : '';
                      const shortCode = primaryAbs
                        ? t.absences.types[primaryAbs.type].slice(0, 2).toUpperCase()
                        : '';

                      return html`
                        <td
                          class="tl-cell ${info.isWeekend ? 'is-weekend' : ''} ${info.isHoliday ? 'is-holiday' : ''} ${info.isShortened ? 'is-shortened' : ''}"
                          title="${primaryAbs ? `${t.absences.types[primaryAbs.type]} (${primaryAbs.startDate}—${primaryAbs.endDate})` : dateStr}"
                          @click="${() => {
                            if (primaryAbs) this.openAbsenceEdit(primaryAbs);
                            else this.openAbsenceCreate(user.id, dateStr, dateStr);
                          }}"
                        >
                          ${primaryAbs
                            ? html`
                                <div
                                  class="tl-abs-bar status-${primaryAbs.status}"
                                  style="--abs-color: ${absColor};"
                                >
                                  ${shortCode}
                                </div>
                              `
                            : ''}
                        </td>
                      `;
                    })}
                    <td class="tl-sticky-sum">
                      <div class="tl-sum-wrap">
                        <span class="tl-sum-avail">${cap.availableHours}${vc.hoursUnit}</span>
                        <span class="tl-sum-sub">
                          ${cap.absenceDaysCount > 0 ? `−${cap.absenceDaysCount}${vc.daysUnit}` : `${cap.calendarNormHours}${vc.hoursUnit}`}
                        </span>
                      </div>
                    </td>
                  </tr>
                `;
              })}
            </tbody>
          </table>
        </div>
      </app-section-card>

      <app-section-card caption="${vc.requestsTableTitle}">
        ${this.canCreateAbsence()
          ? html`
              <app-button
                slot="actions"
                variant="primary"
                size="sm"
                @click="${() => this.openAbsenceCreate()}"
              >
                <span slot="icon-start">${iconPlus(14)}</span>
                <span>${t.absences.addButton}</span>
              </app-button>
            `
          : ''}

        ${filteredAbsences.length === 0
          ? html`<app-empty-state caption="${vc.noAbsencesFound}"></app-empty-state>`
          : html`
              <div class="requests-table-wrap">
                <table class="requests-table">
                  <thead>
                    <tr>
                      <th>${vc.thEmployee}</th>
                      <th>${vc.thType}</th>
                      <th>${vc.thPeriod}</th>
                      <th>${vc.thImpact}</th>
                      <th>${vc.thSubstitute}</th>
                      <th>${vc.thReason}</th>
                      <th>${vc.thStatus}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filteredAbsences.map((ab) => {
                      const emp = store.users.find((u) => u.id === ab.userId);
                      const sub = ab.substituteUserId
                        ? store.users.find((u) => u.id === ab.substituteUserId)
                        : undefined;
                      const impact = emp
                        ? store.getEmployeePeriodCapacity(emp, ab.startDate, ab.endDate, {
                            statuses: [ab.status],
                          })
                        : null;
                      return html`
                        <tr>
                          <td>
                            ${emp
                              ? html`
                                  <app-persona
                                    size="24"
                                    .initials="${emp.avatar}"
                                    .presence="${effectivePresence(emp)}"
                                    .primaryText="${emp.name}"
                                    .secondaryText="${emp.role}"
                                    .tooltip="${emp.name} — ${emp.role}"
                                    interactive
                                    @click="${() => store.openEmployeeDetail(emp.id)}"
                                  ></app-persona>
                                `
                              : ab.userId}
                          </td>
                          <td>
                            <app-status-chip domain="absenceType" status="${ab.type}" size="sm"></app-status-chip>
                          </td>
                          <td class="mono">${ab.startDate} — ${ab.endDate}</td>
                          <td class="mono">
                            ${ab.reducesCapacity && impact
                              ? `${impact.absenceDaysCount}${vc.daysUnit} · −${impact.absenceHours}${vc.hoursUnit}`
                              : '0'}
                          </td>
                          <td>
                            ${sub ? sub.name : '—'}
                          </td>
                          <td class="reason-cell" title="${ab.reason || ''}">${ab.reason || '—'}</td>
                          <td>
                            <app-status-chip domain="absenceStatus" status="${ab.status}" size="sm"></app-status-chip>
                          </td>
                          <td>
                            <app-action-row size="sm">
                              ${ab.status === 'planned' && this.canApproveAbsence()
                                ? html`
                                    <app-button
                                      slot="end"
                                      action="accept"
                                      size="sm"
                                      variant="icon"
                                      title="${t.absences.approveAction}"
                                      @click="${() => store.setAbsenceStatus(ab.id, 'approved')}"
                                    >
                                      <span slot="start">${iconCheck(14)}</span>
                                    </app-button>
                                    <app-button
                                      slot="end"
                                      action="reject"
                                      size="sm"
                                      variant="icon"
                                      title="${t.absences.rejectAction}"
                                      @click="${() => store.setAbsenceStatus(ab.id, 'rejected')}"
                                    >
                                      <span slot="start">${iconX(14)}</span>
                                    </app-button>
                                  `
                                : ''}
                              ${this.canEditAbsence(ab)
                                ? html`
                                    <app-button
                                      slot="end"
                                      action="edit"
                                      size="sm"
                                      variant="icon"
                                      title="${t.common.edit}"
                                      @click="${() => this.openAbsenceEdit(ab)}"
                                    >
                                      <span slot="start">${iconEdit(14)}</span>
                                    </app-button>
                                  `
                                : ''}
                              ${this.canDeleteAbsence(ab)
                                ? html`
                                    <app-button
                                      slot="end"
                                      action="delete"
                                      size="sm"
                                      variant="icon"
                                      title="${t.common.delete}"
                                      @click="${() => (this.confirmDeleteAbsence = ab)}"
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
    `;
  }

  private renderProductionMode(t: ReturnType<typeof getTranslation>) {
    const pc = t.productionCalendar;
    const cal = store.getActiveProductionCalendar();
    const yStart = `${this.prodYear}-01-01`;
    const yEnd = `${this.prodYear}-12-31`;
    const yearDates = eachDateInRange(yStart, yEnd, 370);
    const todayStr = formatYmd(new Date());

    let workDaysYear = 0;
    let weekendsAndHolidaysYear = 0;
    let shortenedYear = 0;
    let annualNorm = 0;

    for (const dateStr of yearDates) {
      const info = getDayNormHours(undefined, dateStr, cal);
      if (info.isWorkDay) {
        workDaysYear += 1;
        annualNorm += info.normHours;
        if (info.isShortened) shortenedYear += 1;
      } else {
        weekendsAndHolidaysYear += 1;
      }
    }
    annualNorm = Math.round(annualNorm * 10) / 10;

    const calOptions = store.productionCalendars.map((c) => ({
      value: c.id,
      label: c.name,
    }));
    const yearOptions = [2025, 2026, 2027].map((y) => ({ value: String(y), label: String(y) }));

    const entriesInYear = (cal?.entries || [])
      .filter((e) => e.date.startsWith(`${this.prodYear}-`))
      .sort((a, b) => a.date.localeCompare(b.date));

    return html`
      <div class="prod-controls">
        <div class="nav-controls">
          <div class="inline-select">
            <app-select
              label="${pc.activeCalendarLabel}"
              .value="${cal?.id || ''}"
              .options="${calOptions}"
              ?disabled="${!this.canManageProductionCalendar()}"
              @change="${(e: CustomEvent) => {
                if (this.canManageProductionCalendar()) store.setActiveProductionCalendar(eventValue(e));
              }}"
            ></app-select>
          </div>
          <div class="inline-select-sm">
            <app-select
              label="${pc.yearLabel}"
              .value="${String(this.prodYear)}"
              .options="${yearOptions}"
              @change="${(e: CustomEvent) => (this.prodYear = Number(eventValue(e)))}"
            ></app-select>
          </div>
        </div>
        <div class="prod-hint">${pc.clickDayHint}</div>
      </div>

      <app-kpi-strip columns="3">
        <app-metric-card
          size="compact"
          label="${pc.kpiWorkingDays}"
          value="${workDaysYear}"
          .icon="${iconCalendar()}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${pc.kpiWeekendsHolidays}"
          value="${weekendsAndHolidaysYear}"
          .icon="${iconUsers(18)}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${pc.kpiShortenedDays}"
          value="${shortenedYear}"
          valueColor="#fbbf24"
          .icon="${iconClock(18)}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${pc.kpiAnnualNorm40}"
          value="${annualNorm}${t.viewTexts.calendar.hoursUnit}"
          valueColor="#34d399"
          .icon="${iconClock(18)}"
        ></app-metric-card>
      </app-kpi-strip>

      <div class="prod-year-grid">
        ${Array.from({ length: 12 }, (_, mIdx) => {
          const mStart = getMonthStartYmd(this.prodYear, mIdx);
          const mEnd = getMonthEndYmd(this.prodYear, mIdx);
          const mCap = getEmployeePeriodCapacity(undefined, mStart, mEnd, [], cal);
          const firstDay = new Date(this.prodYear, mIdx, 1);
          const offset = (firstDay.getDay() + 6) % 7;
          const daysInM = new Date(this.prodYear, mIdx + 1, 0).getDate();

          return html`
            <div class="mini-month-card">
              <div class="mini-month-title">
                <span>${t.calendar.months[mIdx]}</span>
                <span class="mini-month-meta">
                  ${mCap.workingDaysCount}${t.viewTexts.calendar.daysUnit} · ${mCap.calendarNormHours}${t.viewTexts.calendar.hoursUnit}
                </span>
              </div>
              <div class="mini-wd-row">
                ${t.calendar.weekdaysShort.map((wd) => html`<div class="mini-wd">${wd}</div>`)}
              </div>
              <div class="mini-days-grid">
                ${Array.from({ length: offset }, () => html`<div class="mini-day-empty"></div>`)}
                ${Array.from({ length: daysInM }, (_, dIdx) => {
                  const dayNum = dIdx + 1;
                  const dateStr = `${this.prodYear}-${String(mIdx + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                  const info = getDayNormHours(undefined, dateStr, cal);
                  const entry = info.entry;
                  return html`
                    <app-button
                      variant="icon"
                      size="xs"
                      .disabled="${!this.canManageProductionCalendar()}"
                      class="mini-day-btn ${info.isWeekend ? 'is-weekend' : ''} ${entry ? `kind-${entry.kind}` : ''} ${dateStr === todayStr ? 'is-today' : ''}"
                      title="${entry ? `${entry.title} (${pc.kinds[entry.kind]})` : dateStr}"
                      @click="${() => this.canManageProductionCalendar() && this.openProdDayEditor(dateStr)}"
                    >
                      ${dayNum}
                    </app-button>
                  `;
                })}
              </div>
            </div>
          `;
        })}
      </div>

      <app-section-card caption="${pc.specialDaysTitle}">
        ${this.canManageProductionCalendar()
          ? html`
              <app-button
                slot="actions"
                variant="secondary"
                size="sm"
                @click="${() => this.openProdDayEditor(formatYmd(new Date()))}"
              >
                <span slot="icon-start">${iconPlus(14)}</span>
                <span>${pc.modalAddDayTitle}</span>
              </app-button>
            `
          : ''}

        ${entriesInYear.length === 0
          ? html`<app-empty-state caption="${pc.noSpecialDays}"></app-empty-state>`
          : html`
              <div class="requests-table-wrap">
                <table class="requests-table">
                  <thead>
                    <tr>
                      <th>${pc.labelDate}</th>
                      <th>${pc.labelKind}</th>
                      <th>${pc.labelTitle}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${entriesInYear.map(
                      (entry) => html`
                        <tr>
                          <td class="mono">${entry.date}</td>
                          <td>
                            <app-status-chip domain="productionDay" status="${entry.kind}" size="sm"></app-status-chip>
                          </td>
                          <td>${entry.title}</td>
                          <td>
                            <app-action-row size="sm">
                              ${this.canManageProductionCalendar()
                                ? html`
                                    <app-button
                                      slot="end"
                                      action="edit"
                                      size="sm"
                                      variant="icon"
                                      title="${t.common.edit}"
                                      @click="${() => this.openProdDayEditor(entry.date)}"
                                    >
                                      <span slot="start">${iconEdit(14)}</span>
                                    </app-button>
                                    <app-button
                                      slot="end"
                                      action="delete"
                                      size="sm"
                                      variant="icon"
                                      title="${t.common.delete}"
                                      @click="${() => (this.confirmDeleteProdDay = entry)}"
                                    >
                                      <span slot="start">${iconTrash(14)}</span>
                                    </app-button>
                                  `
                                : ''}
                            </app-action-row>
                          </td>
                        </tr>
                      `
                    )}
                  </tbody>
                </table>
              </div>
            `}
      </app-section-card>
    `;
  }

  private renderProdDayModal(t: ReturnType<typeof getTranslation>) {
    const pc = t.productionCalendar;
    const cal = store.getActiveProductionCalendar();
    const kindOptions: Array<{ value: ProductionDayKind; label: string }> = [
      { value: 'holiday', label: pc.kinds.holiday },
      { value: 'shortened', label: pc.kinds.shortened },
      { value: 'working_weekend', label: pc.kinds.working_weekend },
    ];

    return html`
      <app-modal
        ?open="${this.prodDayModalOpen}"
        size="md"
        caption="${this.prodDayHasExisting ? pc.modalEditDayTitle : pc.modalAddDayTitle}"
        @close="${() => (this.prodDayModalOpen = false)}"
      >
        <app-form-grid columns="2">
          <div>
            <app-date-input
              label="${pc.labelDate}"
              .value="${this.prodDayDate}"
              @change="${(e: CustomEvent) => (this.prodDayDate = eventValue(e))}"
            ></app-date-input>
          </div>
          <div>
            <app-select
              label="${pc.labelKind}"
              .value="${this.prodDayKind}"
              .options="${kindOptions}"
              @change="${(e: CustomEvent) => (this.prodDayKind = eventValue(e) as ProductionDayKind)}"
            ></app-select>
          </div>
          <div class="col-span-2">
            <app-input
              label="${pc.labelTitle}"
              .value="${this.prodDayTitle}"
              placeholder="${pc.titlePlaceholder}"
              @input="${(e: CustomEvent) => (this.prodDayTitle = eventValue(e))}"
            ></app-input>
          </div>
          ${this.prodDayKind === 'shortened'
            ? html`
                <div class="col-span-2">
                  <app-number-input
                    label="${pc.labelHoursDelta}"
                    .value="${this.prodDayHoursDelta}"
                    min="-6"
                    max="-1"
                    step="1"
                    @change="${(e: CustomEvent) => (this.prodDayHoursDelta = Number(eventValue(e)) || -1)}"
                  ></app-number-input>
                </div>
              `
            : ''}
        </app-form-grid>

        <div slot="footer" class="modal-footer-split">
          <div>
            ${this.prodDayHasExisting && cal
              ? html`
                  <app-button
                    variant="ghost"
                    action="delete"
                    @click="${() => {
                      const entry = getProductionDayEntry(this.prodDayDate, cal);
                      this.prodDayModalOpen = false;
                      if (entry) this.confirmDeleteProdDay = entry;
                    }}"
                  >
                    ${pc.removeCustomDay}
                  </app-button>
                `
              : ''}
          </div>
          <div class="modal-footer-right">
            <app-button variant="ghost" @click="${() => (this.prodDayModalOpen = false)}">
              ${t.common.cancel}
            </app-button>
            <app-button variant="primary" @click="${() => this.saveProdDay()}">
              ${pc.saveDayButton}
            </app-button>
          </div>
        </div>
      </app-modal>
    `;
  }

  private renderFilterBar(t: ReturnType<typeof getTranslation>) {
    const vc = t.viewTexts.calendar;

    if (this.sectionMode === 'schedule') {
      const empOptions = [
        { value: 'all', label: vc.filterAllEmployees },
        ...store.users.map((u) => ({ value: u.id, label: u.name })),
      ];
      const projectOptions = [
        { value: 'all', label: vc.filterAllProjects },
        ...store.getAccessibleProjects().map((p) => ({ value: p.id, label: `[${p.key}] ${p.name}` })),
      ];

      return html`
        <app-filter-bar
          .searchEnabled="${false}"
          show-reset
          .filters="${[
            { key: 'project', options: projectOptions },
            { key: 'employee', options: empOptions },
          ]}"
          .values="${{ project: store.selectedProjectId, employee: this.employeeFilter }}"
          @filter-change="${(e: CustomEvent<{ key: string; value: string }>) => {
            if (e.detail.key === 'project') store.selectProject(e.detail.value);
            if (e.detail.key === 'employee') this.employeeFilter = e.detail.value;
          }}"
          @reset="${() => {
            store.selectProject('all');
            this.employeeFilter = 'all';
          }}"
        >
          <div class="toolbar-filters">
            <button
              type="button"
              class="source-chip kind-task ${this.showTasks ? 'is-active' : ''}"
              @click="${() => (this.showTasks = !this.showTasks)}"
            >
              <span class="source-dot"></span>
              <span>${vc.typeTasks}</span>
            </button>
            <button
              type="button"
              class="source-chip kind-absence ${this.showAbsences ? 'is-active' : ''}"
              @click="${() => (this.showAbsences = !this.showAbsences)}"
            >
              <span class="source-dot"></span>
              <span>${vc.typeAbsences}</span>
            </button>
            ${store.can('workspace:reminder:view')
              ? html`
                  <button
                    type="button"
                    class="source-chip kind-reminder ${this.showReminders ? 'is-active' : ''}"
                    @click="${() => (this.showReminders = !this.showReminders)}"
                  >
                    <span class="source-dot"></span>
                    <span>${vc.typeReminders}</span>
                  </button>
                `
              : ''}
            ${store.can('finance:contract:view') || store.canInAnyProject('finance:contract:view')
              ? html`
                  <button
                    type="button"
                    class="source-chip kind-contract ${this.showContracts ? 'is-active' : ''}"
                    @click="${() => (this.showContracts = !this.showContracts)}"
                  >
                    <span class="source-dot"></span>
                    <span>${vc.typeContracts}</span>
                  </button>
                `
              : ''}
          </div>
        </app-filter-bar>
      `;
    }

    if (this.sectionMode === 'absences') {
      const typeOptions = [
        { value: 'all', label: vc.filterAllAbsenceTypes },
        ...(Object.keys(t.absences.types) as AbsenceType[]).map((k) => ({
          value: k,
          label: t.absences.types[k],
        })),
      ];
      const statusOptions = [
        { value: 'all', label: vc.filterAllAbsenceStatuses },
        ...(Object.keys(t.absences.statuses) as AbsenceStatus[]).map((k) => ({
          value: k,
          label: t.absences.statuses[k],
        })),
      ];
      const companyOptions = [
        { value: 'all', label: vc.filterAllCompanies },
        ...store.companies.map((c) => ({ value: c.id, label: c.name })),
      ];

      return html`
        <app-filter-bar
          style="--filter-search-min: 280px; --filter-search-max: 280px;"
          placeholder="${vc.searchPlaceholder}"
          .searchValue="${this.absSearch}"
          show-reset
          .filters="${[
            { key: 'type', options: typeOptions },
            { key: 'status', options: statusOptions },
            { key: 'company', options: companyOptions },
          ]}"
          .values="${{
            type: this.absTypeFilter,
            status: this.absStatusFilter,
            company: this.absCompanyFilter,
          }}"
          @search-change="${(e: CustomEvent<{ value: string }>) => (this.absSearch = e.detail.value)}"
          @filter-change="${(e: CustomEvent<{ key: string; value: string }>) => {
            if (e.detail.key === 'type') this.absTypeFilter = e.detail.value as 'all' | AbsenceType;
            if (e.detail.key === 'status')
              this.absStatusFilter = e.detail.value as 'all' | AbsenceStatus;
            if (e.detail.key === 'company') this.absCompanyFilter = e.detail.value;
          }}"
          @reset="${() => {
            this.absSearch = '';
            this.absTypeFilter = 'all';
            this.absStatusFilter = 'all';
            this.absCompanyFilter = 'all';
          }}"
        ></app-filter-bar>
      `;
    }

    return '';
  }

  render() {
    const t = getTranslation(this.currentLang);
    const vc = t.viewTexts.calendar;

    const modeOptions = [
      { value: 'schedule', label: vc.modeSchedule },
      { value: 'absences', label: vc.modeAbsences },
      { value: 'production', label: vc.modeProduction },
    ];

    const absTargetEmp = this.confirmDeleteAbsence
      ? store.users.find((u) => u.id === this.confirmDeleteAbsence!.userId)?.name ||
        this.confirmDeleteAbsence.userId
      : '';

    const activeCal = store.getActiveProductionCalendar();

    return html`
      <app-page-header
        caption="${t.navigation.calendar}"
        subtitle="${t.viewTexts.pageSubtitles.calendar}"
      >
        <span slot="icon">${iconCalendar(28)}</span>
        <div slot="actions" class="header-actions">
          ${this.canCreateAbsence()
            ? html`
                <app-button
                  variant="secondary"
                  size="md"
                  @click="${() => this.openAbsenceCreate()}"
                >
                  <span slot="icon-start">${iconPlus(16)}</span>
                  <span>${t.absences.addButton}</span>
                </app-button>
              `
            : ''}
          ${this.canCreateTaskInSelectedScope()
            ? html`
                <app-button
                  variant="primary"
                  size="md"
                  @click="${() => store.openCreateTaskModal({ date: formatYmd(new Date()) })}"
                >
                  <span slot="icon-start">${iconPlus(16)}</span>
                  <span>${t.taskModal.createTitle}</span>
                </app-button>
              `
            : ''}
        </div>
      </app-page-header>

      ${this.renderKpiStrip(t)}

      <div class="mode-bar">
        <app-segmented-switch
          size="sm"
          .options="${modeOptions}"
          .value="${this.sectionMode}"
          @change="${(e: CustomEvent) => this.setSectionMode(eventValue(e) as CalendarSectionMode)}"
        ></app-segmented-switch>

        ${this.sectionMode !== 'production'
          ? html`
              <app-toggle-button
                size="sm"
                .pressed="${this.filterVisible}"
                @change="${(e: CustomEvent<{ pressed: boolean }>) =>
                  (this.filterVisible = e.detail.pressed)}"
              >
                <span slot="icon-start">${iconFilter(14)}</span>
                <span>${t.common.filterToggle}</span>
              </app-toggle-button>
            `
          : ''}
      </div>

      ${this.filterVisible && this.sectionMode !== 'production'
        ? this.renderFilterBar(t)
        : ''}

      ${this.sectionMode === 'schedule'
        ? this.renderScheduleMode(t)
        : this.sectionMode === 'absences'
        ? this.renderAbsencesMode(t)
        : this.renderProductionMode(t)}

      ${this.renderDayInspectorDrawer(t)}
      ${this.renderProdDayModal(t)}

      <app-absence-form
        ?open="${this.absenceModalOpen}"
        .absence="${this.editingAbsence}"
        presetUserId="${this.presetAbsenceUserId}"
        presetStartDate="${this.presetAbsenceStart}"
        presetEndDate="${this.presetAbsenceEnd}"
        @close="${() => (this.absenceModalOpen = false)}"
      ></app-absence-form>

      <app-confirm-dialog
        ?open="${Boolean(this.confirmDeleteAbsence)}"
        variant="danger"
        hideClose
        caption="${t.viewTexts.confirmDialogs.absenceDelete.title}"
        actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        action="${this.confirmDeleteAbsence
          ? t.viewTexts.confirmDialogs.absenceDelete.action(
              absTargetEmp,
              this.confirmDeleteAbsence.startDate,
              this.confirmDeleteAbsence.endDate
            )
          : ''}"
        result="${t.viewTexts.confirmDialogs.absenceDelete.result}"
        confirmLabel="${t.common.delete}"
        cancelLabel="${t.common.cancel}"
        @cancel="${() => (this.confirmDeleteAbsence = null)}"
        @confirm="${() => {
          if (this.confirmDeleteAbsence) {
            store.deleteAbsence(this.confirmDeleteAbsence.id);
          }
          this.confirmDeleteAbsence = null;
        }}"
      ></app-confirm-dialog>

      <app-confirm-dialog
        ?open="${Boolean(this.confirmDeleteProdDay)}"
        variant="danger"
        hideClose
        caption="${t.viewTexts.confirmDialogs.productionDayDelete.title}"
        actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        action="${this.confirmDeleteProdDay
          ? t.viewTexts.confirmDialogs.productionDayDelete.action(
              this.confirmDeleteProdDay.date,
              this.confirmDeleteProdDay.title
            )
          : ''}"
        result="${t.viewTexts.confirmDialogs.productionDayDelete.result}"
        confirmLabel="${t.common.delete}"
        cancelLabel="${t.common.cancel}"
        @cancel="${() => (this.confirmDeleteProdDay = null)}"
        @confirm="${() => {
          if (this.confirmDeleteProdDay && activeCal) {
            store.deleteProductionDay(activeCal.id, this.confirmDeleteProdDay.date);
          }
          this.confirmDeleteProdDay = null;
        }}"
      ></app-confirm-dialog>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-calendar': AppCalendar;
  }
}
