import {
  AbsenceStatus,
  AbsenceType,
  EmployeeAbsence,
  ProductionCalendar,
  ProductionCalendarEntry,
  Project,
  Task,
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

export const ABSENCE_TYPE_COLORS: Record<AbsenceType, string> = {
  vacation: '#f59e0b',
  sick_leave: '#ef4444',
  day_off: '#06b6d4',
  business_trip: '#6366f1',
  unpaid: '#64748b',
  study: '#a855f7',
};
