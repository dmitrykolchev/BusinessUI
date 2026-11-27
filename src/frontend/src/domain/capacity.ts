import {
  AbsenceStatus,
  AbsenceType,
  EmployeeAbsence,
  ProductionCalendar,
  ProductionCalendarEntry,
  Project,
  Task,
  TimeEntry,
  User,
} from '../types';

export const DEFAULT_WEEKLY_NORM_HOURS = 40;
export const DEFAULT_WORK_DAYS: number[] = [1, 2, 3, 4, 5];

export function formatYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseYmd(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function addDaysYmd(dateStr: string, days: number): string {
  const d = parseYmd(dateStr);
  d.setDate(d.getDate() + days);
  return formatYmd(d);
}

export function getIsoWeekday(dateStr: string): number {
  const d = parseYmd(dateStr);
  const raw = d.getDay();
  return raw === 0 ? 7 : raw; // 1=Mon .. 7=Sun
}

export function getMondayYmd(dateStr: string): string {
  const iso = getIsoWeekday(dateStr);
  return addDaysYmd(dateStr, -(iso - 1));
}

export function getMonthStartYmd(year: number, monthZeroIdx: number): string {
  return `${year}-${String(monthZeroIdx + 1).padStart(2, '0')}-01`;
}

export function getMonthEndYmd(year: number, monthZeroIdx: number): string {
  const last = new Date(year, monthZeroIdx + 1, 0);
  return formatYmd(last);
}

export function eachDateInRange(startDate: string, endDate: string, maxDays = 400): string[] {
  if (!startDate || !endDate || endDate < startDate) return [];
  const dates: string[] = [];
  const cur = parseYmd(startDate);
  const end = parseYmd(endDate);
  let guard = 0;
  while (cur <= end && guard < maxDays) {
    guard += 1;
    dates.push(formatYmd(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

export function getIsoWeekNumber(dateStr: string): number {
  const d = parseYmd(dateStr);
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export interface EmployeeScheduleConfig {
  weeklyNormHours: number;
  workDays: number[];
  dailyHours: number;
}

export function getEmployeeSchedule(user?: Pick<User, 'weeklyNormHours' | 'workDays'>): EmployeeScheduleConfig {
  const rawNorm = typeof user?.weeklyNormHours === 'number' && Number.isFinite(user.weeklyNormHours)
    ? user.weeklyNormHours
    : DEFAULT_WEEKLY_NORM_HOURS;
  const weeklyNormHours = Math.max(4, Math.min(60, Math.round(rawNorm * 10) / 10));
  const rawDays = Array.isArray(user?.workDays) && user.workDays.length > 0
    ? Array.from(new Set(user.workDays.filter((d) => d >= 1 && d <= 7))).sort((a, b) => a - b)
    : [...DEFAULT_WORK_DAYS];
  const workDays = rawDays.length > 0 ? rawDays : [...DEFAULT_WORK_DAYS];
  const dailyHours = Math.round((weeklyNormHours / workDays.length) * 100) / 100;
  return { weeklyNormHours, workDays, dailyHours };
}

export function resolveProductionCalendar(
  user: Pick<User, 'productionCalendarId'> | undefined,
  calendars: ProductionCalendar[],
  fallbackId?: string
): ProductionCalendar | undefined {
  if (user?.productionCalendarId) {
    const found = calendars.find((c) => c.id === user.productionCalendarId);
    if (found) return found;
  }
  if (fallbackId) {
    const found = calendars.find((c) => c.id === fallbackId);
    if (found) return found;
  }
  return calendars[0];
}

export function getProductionDayEntry(
  dateStr: string,
  calendar?: ProductionCalendar
): ProductionCalendarEntry | undefined {
  if (!calendar) return undefined;
  return calendar.entries.find((e) => e.date === dateStr);
}

export interface DayNormInfo {
  date: string;
  normHours: number;
  baseDailyHours: number;
  isWorkDay: boolean;
  isWeekend: boolean;
  isHoliday: boolean;
  isShortened: boolean;
  isWorkingWeekend: boolean;
  entry?: ProductionCalendarEntry;
}

export function getDayNormHours(
  user: Pick<User, 'weeklyNormHours' | 'workDays'> | undefined,
  dateStr: string,
  calendar?: ProductionCalendar
): DayNormInfo {
  const schedule = getEmployeeSchedule(user);
  const isoDay = getIsoWeekday(dateStr);
  const isScheduleWorkDay = schedule.workDays.includes(isoDay);
  const isWeekend = !isScheduleWorkDay;
  const entry = getProductionDayEntry(dateStr, calendar);

  if (entry?.kind === 'holiday') {
    return {
      date: dateStr,
      normHours: 0,
      baseDailyHours: schedule.dailyHours,
      isWorkDay: false,
      isWeekend,
      isHoliday: true,
      isShortened: false,
      isWorkingWeekend: false,
      entry,
    };
  }

  if (entry?.kind === 'working_weekend') {
    const delta = typeof entry.hoursDelta === 'number' ? entry.hoursDelta : 0;
    const scaledDelta = delta * (schedule.dailyHours / 8);
    const normHours = Math.max(0, Math.round((schedule.dailyHours + scaledDelta) * 100) / 100);
    return {
      date: dateStr,
      normHours,
      baseDailyHours: schedule.dailyHours,
      isWorkDay: normHours > 0,
      isWeekend: false,
      isHoliday: false,
      isShortened: delta < 0,
      isWorkingWeekend: true,
      entry,
    };
  }

  if (!isScheduleWorkDay) {
    return {
      date: dateStr,
      normHours: 0,
      baseDailyHours: schedule.dailyHours,
      isWorkDay: false,
      isWeekend: true,
      isHoliday: false,
      isShortened: false,
      isWorkingWeekend: false,
      entry,
    };
  }

  if (entry?.kind === 'shortened') {
    const delta = typeof entry.hoursDelta === 'number' ? entry.hoursDelta : -1;
    const scaledDelta = delta * (schedule.dailyHours / 8);
    const normHours = Math.max(0, Math.round((schedule.dailyHours + scaledDelta) * 100) / 100);
    return {
      date: dateStr,
      normHours,
      baseDailyHours: schedule.dailyHours,
      isWorkDay: normHours > 0,
      isWeekend: false,
      isHoliday: false,
      isShortened: true,
      isWorkingWeekend: false,
      entry,
    };
  }

  return {
    date: dateStr,
    normHours: schedule.dailyHours,
    baseDailyHours: schedule.dailyHours,
    isWorkDay: true,
    isWeekend: false,
    isHoliday: false,
    isShortened: false,
    isWorkingWeekend: false,
    entry,
  };
}

export function doesAbsenceReduceCapacity(absence: Pick<EmployeeAbsence, 'type' | 'reducesCapacity'>): boolean {
  if (typeof absence.reducesCapacity === 'boolean') return absence.reducesCapacity;
  return absence.type !== 'business_trip';
}

export function getAbsencesOnDate(
  userId: string,
  dateStr: string,
  absences: EmployeeAbsence[],
  statuses: AbsenceStatus[] = ['approved', 'planned']
): EmployeeAbsence[] {
  return absences.filter(
    (a) =>
      a.userId === userId &&
      statuses.includes(a.status) &&
      a.startDate <= dateStr &&
      a.endDate >= dateStr
  );
}

export interface PeriodCapacitySummary {
  calendarNormHours: number;
  baseFullNormHours: number;
  holidayHoursReduced: number;
  shortenedHoursReduced: number;
  workingDaysCount: number;
  holidayDaysCount: number;
  shortenedDaysCount: number;
  absenceHours: number;
  absenceDaysCount: number;
  availableHours: number;
  absencesInPeriod: EmployeeAbsence[];
}

export function getEmployeePeriodCapacity(
  user: Pick<User, 'id' | 'weeklyNormHours' | 'workDays'> | undefined,
  startDate: string,
  endDate: string,
  absences: EmployeeAbsence[],
  calendar?: ProductionCalendar,
  options?: { statuses?: AbsenceStatus[] }
): PeriodCapacitySummary {
  const statuses = options?.statuses ?? ['approved'];
  const schedule = getEmployeeSchedule(user);
  const dates = eachDateInRange(startDate, endDate);

  let calendarNormHours = 0;
  let baseFullNormHours = 0;
  let holidayHoursReduced = 0;
  let shortenedHoursReduced = 0;
  let workingDaysCount = 0;
  let holidayDaysCount = 0;
  let shortenedDaysCount = 0;
  let absenceHours = 0;
  let absenceDaysCount = 0;

  const userId = user?.id || '';
  const periodAbsences = userId
    ? absences.filter(
        (a) =>
          a.userId === userId &&
          statuses.includes(a.status) &&
          a.startDate <= endDate &&
          a.endDate >= startDate
      )
    : [];

  for (const dateStr of dates) {
    const info = getDayNormHours(user, dateStr, calendar);
    if (info.isHoliday) {
      holidayDaysCount += 1;
      if (schedule.workDays.includes(getIsoWeekday(dateStr))) {
        baseFullNormHours += schedule.dailyHours;
        holidayHoursReduced += schedule.dailyHours;
      }
      continue;
    }

    if (info.isWorkDay) {
      workingDaysCount += 1;
      calendarNormHours += info.normHours;
      baseFullNormHours += info.isWorkingWeekend ? info.normHours : schedule.dailyHours;
      if (info.isShortened) {
        shortenedDaysCount += 1;
        shortenedHoursReduced += Math.max(0, schedule.dailyHours - info.normHours);
      }

      if (userId) {
        const dayAbs = periodAbsences.filter(
          (a) => a.startDate <= dateStr && a.endDate >= dateStr && doesAbsenceReduceCapacity(a)
        );
        if (dayAbs.length > 0) {
          let dayDeduct = 0;
          for (const ab of dayAbs) {
            const hrs =
              typeof ab.hoursPerDay === 'number' && ab.hoursPerDay > 0
                ? Math.min(info.normHours, ab.hoursPerDay)
                : info.normHours;
            dayDeduct = Math.max(dayDeduct, hrs);
          }
          const clampedDeduct = Math.min(info.normHours, dayDeduct);
          if (clampedDeduct > 0) {
            absenceHours += clampedDeduct;
            absenceDaysCount += 1;
          }
        }
      }
    }
  }

  calendarNormHours = Math.round(calendarNormHours * 100) / 100;
  absenceHours = Math.round(absenceHours * 100) / 100;
  const availableHours = Math.max(0, Math.round((calendarNormHours - absenceHours) * 100) / 100);

  return {
    calendarNormHours,
    baseFullNormHours: Math.round(baseFullNormHours * 100) / 100,
    holidayHoursReduced: Math.round(holidayHoursReduced * 100) / 100,
    shortenedHoursReduced: Math.round(shortenedHoursReduced * 100) / 100,
    workingDaysCount,
    holidayDaysCount,
    shortenedDaysCount,
    absenceHours,
    absenceDaysCount,
    availableHours,
    absencesInPeriod: periodAbsences,
  };
}

export interface ProjectAllocationItem {
  project: Project;
  role: string;
  allocation: number;
}

export function getEmployeeProjectAllocations(
  userId: string,
  projects: Project[],
  projectIdFilter?: string
): { totalPct: number; items: ProjectAllocationItem[] } {
  const items: ProjectAllocationItem[] = [];
  let totalPct = 0;
  for (const project of projects) {
    if (project.status === 'completed') continue;
    if (projectIdFilter && projectIdFilter !== 'all' && project.id !== projectIdFilter) continue;
    const roles = (project.members || []).filter((m) => m.userId === userId);
    for (const r of roles) {
      totalPct += r.allocation;
      items.push({ project, role: r.role, allocation: r.allocation });
    }
  }
  return { totalPct: Math.round(totalPct), items };
}

export interface PeriodTaskItem {
  task: Task;
  hoursInPeriod: number;
  totalTaskDays: number;
  overlapDays: number;
}

export function distributeTaskHoursInRange(
  tasks: Task[],
  user: Pick<User, 'id' | 'weeklyNormHours' | 'workDays'>,
  startDate: string,
  endDate: string,
  calendar?: ProductionCalendar,
  projectIdFilter?: string
): { totalHours: number; items: PeriodTaskItem[] } {
  const items: PeriodTaskItem[] = [];
  let totalHours = 0;

  for (const task of tasks) {
    if (task.assigneeId !== user.id) continue;
    if (task.status === 'done') continue;
    if (projectIdFilter && projectIdFilter !== 'all' && task.projectId !== projectIdFilter) continue;

    const est = Number(task.estimatedHours) || 0;
    if (est <= 0) continue;

    const rawStart = task.startDate || task.dueDate;
    const rawEnd = task.dueDate || task.startDate;
    if (!rawStart || !rawEnd) continue;

    const tStart = rawStart <= rawEnd ? rawStart : rawEnd;
    const tEnd = rawEnd >= rawStart ? rawEnd : rawStart;
    if (tEnd < startDate || tStart > endDate) continue;

    const allTaskDays = eachDateInRange(tStart, tEnd, 366);
    if (allTaskDays.length === 0) continue;

    const workingTaskDays = allTaskDays.filter((d) => getDayNormHours(user, d, calendar).isWorkDay);
    const weightDays = workingTaskDays.length > 0 ? workingTaskDays : allTaskDays;
    const overlapDays = weightDays.filter((d) => d >= startDate && d <= endDate).length;
    if (overlapDays === 0) continue;

    const hoursInPeriod = Math.round(((est * overlapDays) / weightDays.length) * 10) / 10;
    totalHours += hoursInPeriod;
    items.push({
      task,
      hoursInPeriod,
      totalTaskDays: weightDays.length,
      overlapDays,
    });
  }

  return {
    totalHours: Math.round(totalHours * 10) / 10,
    items: items.sort((a, b) => b.hoursInPeriod - a.hoursInPeriod),
  };
}

export interface PeriodBucket {
  key: string;
  label: string;
  subLabel: string;
  startDate: string;
  endDate: string;
}

export function buildPeriodBuckets(
  granularity: 'week' | 'month',
  anchorDateStr: string,
  count: number,
  monthNamesShort: string[],
  weekPrefix: string
): PeriodBucket[] {
  const buckets: PeriodBucket[] = [];

  if (granularity === 'week') {
    const startMon = getMondayYmd(anchorDateStr);
    for (let i = 0; i < count; i++) {
      const wStart = addDaysYmd(startMon, i * 7);
      const wEnd = addDaysYmd(wStart, 6);
      const dStart = parseYmd(wStart);
      const dEnd = parseYmd(wEnd);
      const weekNum = getIsoWeekNumber(wStart);
      const mStart = monthNamesShort[dStart.getMonth()] || '';
      const mEnd = monthNamesShort[dEnd.getMonth()] || '';
      const subLabel =
        dStart.getMonth() === dEnd.getMonth()
          ? `${dStart.getDate()}–${dEnd.getDate()} ${mStart}`
          : `${dStart.getDate()} ${mStart}–${dEnd.getDate()} ${mEnd}`;
      buckets.push({
        key: wStart,
        label: `${weekPrefix}${weekNum}`,
        subLabel,
        startDate: wStart,
        endDate: wEnd,
      });
    }
    return buckets;
  }

  const anchor = parseYmd(anchorDateStr);
  const startYear = anchor.getFullYear();
  const startMonth = anchor.getMonth();
  for (let i = 0; i < count; i++) {
    const d = new Date(startYear, startMonth + i, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const mStart = getMonthStartYmd(y, m);
    const mEnd = getMonthEndYmd(y, m);
    const mName = monthNamesShort[m] || String(m + 1);
    buckets.push({
      key: `${y}-${String(m + 1).padStart(2, '0')}`,
      label: `${mName}`,
      subLabel: `${y}`,
      startDate: mStart,
      endDate: mEnd,
    });
  }
  return buckets;
}

export type HeatmapMetricMode = 'composite' | 'allocation' | 'tasks' | 'actual';
export type HeatLevel = 'off' | 'free' | 'optimal' | 'high' | 'overload';

export interface HeatmapCellData {
  userId: string;
  bucket: PeriodBucket;
  capacity: PeriodCapacitySummary;
  plannedAllocationPct: number;
  plannedHours: number;
  taskEstimateHours: number;
  actualHours: number;
  allocationLoadPct: number;
  taskLoadPct: number;
  actualLoadPct: number;
  displayLoadPct: number;
  peakLoadPct: number;
  freeHours: number;
  heatLevel: HeatLevel;
  projectAllocations: ProjectAllocationItem[];
  taskItems: PeriodTaskItem[];
  timeEntries: TimeEntry[];
}

export function computeHeatmapCell(params: {
  user: User;
  bucket: PeriodBucket;
  metricMode: HeatmapMetricMode;
  projects: Project[];
  tasks: Task[];
  timeEntries: TimeEntry[];
  absences: EmployeeAbsence[];
  calendars: ProductionCalendar[];
  defaultCalendarId?: string;
  projectIdFilter?: string;
  includePlannedAbsences?: boolean;
}): HeatmapCellData {
  const {
    user,
    bucket,
    metricMode,
    projects,
    tasks,
    timeEntries,
    absences,
    calendars,
    defaultCalendarId,
    projectIdFilter,
    includePlannedAbsences = true,
  } = params;

  const calendar = resolveProductionCalendar(user, calendars, defaultCalendarId);
  const statuses: AbsenceStatus[] = includePlannedAbsences ? ['approved', 'planned'] : ['approved'];
  const capacity = getEmployeePeriodCapacity(user, bucket.startDate, bucket.endDate, absences, calendar, {
    statuses,
  });

  const alloc = getEmployeeProjectAllocations(user.id, projects, projectIdFilter);
  const plannedHours = Math.round(((capacity.calendarNormHours * alloc.totalPct) / 100) * 10) / 10;

  const taskDist = distributeTaskHoursInRange(
    tasks,
    user,
    bucket.startDate,
    bucket.endDate,
    calendar,
    projectIdFilter
  );

  const periodEntries = timeEntries.filter(
    (te) =>
      te.userId === user.id &&
      te.date >= bucket.startDate &&
      te.date <= bucket.endDate &&
      (!projectIdFilter || projectIdFilter === 'all' || te.projectId === projectIdFilter)
  );
  const actualHours = Math.round(periodEntries.reduce((s, te) => s + te.hours, 0) * 10) / 10;

  const toPct = (hours: number): number => {
    if (capacity.availableHours <= 0) {
      return hours > 0 ? 150 : 0;
    }
    return Math.round((hours / capacity.availableHours) * 100);
  };

  const allocationLoadPct = toPct(plannedHours);
  const taskLoadPct = toPct(taskDist.totalHours);
  const actualLoadPct = toPct(actualHours);
  const peakLoadPct = Math.max(allocationLoadPct, taskLoadPct, actualLoadPct);

  let displayLoadPct = peakLoadPct;
  if (metricMode === 'allocation') displayLoadPct = allocationLoadPct;
  else if (metricMode === 'tasks') displayLoadPct = taskLoadPct;
  else if (metricMode === 'actual') displayLoadPct = actualLoadPct;
  else displayLoadPct = Math.max(allocationLoadPct, taskLoadPct);

  const demandHours =
    metricMode === 'allocation'
      ? plannedHours
      : metricMode === 'tasks'
      ? taskDist.totalHours
      : metricMode === 'actual'
      ? actualHours
      : Math.max(plannedHours, taskDist.totalHours);

  const freeHours = Math.round((capacity.availableHours - demandHours) * 10) / 10;

  let heatLevel: HeatLevel = 'free';
  if (capacity.availableHours <= 0 && displayLoadPct === 0) {
    heatLevel = 'off';
  } else if (displayLoadPct > 100) {
    heatLevel = 'overload';
  } else if (displayLoadPct >= 86) {
    heatLevel = 'high';
  } else if (displayLoadPct >= 60) {
    heatLevel = 'optimal';
  } else {
    heatLevel = 'free';
  }

  return {
    userId: user.id,
    bucket,
    capacity,
    plannedAllocationPct: alloc.totalPct,
    plannedHours,
    taskEstimateHours: taskDist.totalHours,
    actualHours,
    allocationLoadPct,
    taskLoadPct,
    actualLoadPct,
    displayLoadPct,
    peakLoadPct,
    freeHours,
    heatLevel,
    projectAllocations: alloc.items,
    taskItems: taskDist.items,
    timeEntries: periodEntries,
  };
}

export const ABSENCE_TYPE_COLORS: Record<AbsenceType, string> = {
  vacation: '#f59e0b',
  sick_leave: '#ef4444',
  day_off: '#06b6d4',
  business_trip: '#6366f1',
  unpaid: '#64748b',
  study: '#a855f7',
};
