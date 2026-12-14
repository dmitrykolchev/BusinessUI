import { describe, expect, it } from 'vitest';
import { EmployeeAbsence, ProductionCalendar } from '../types';
import {
  DEFAULT_WEEKLY_NORM_HOURS,
  addDaysYmd,
  doesAbsenceReduceCapacity,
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
  parseYmd,
  resolveProductionCalendar,
} from './capacity';

function mkAbsence(overrides: Partial<EmployeeAbsence> = {}): EmployeeAbsence {
  return {
    id: 'abs-1',
    userId: 'u-1',
    type: 'vacation',
    status: 'approved',
    startDate: '2026-01-05',
    endDate: '2026-01-05',
    createdAt: '2026-01-01T00:00:00',
    ...overrides,
  };
}

const fullWeekCalendar: ProductionCalendar = {
  id: 'cal-1',
  name: 'Test',
  workDays: [1, 2, 3, 4, 5],
  entries: [],
};

describe('date helpers', () => {
  it('formatYmd / parseYmd round-trip', () => {
    expect(formatYmd(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(parseYmd('2026-01-05')).toEqual(new Date(2026, 0, 5));
  });

  it('parseYmd falls back to 2026-01-01 for empty input', () => {
    expect(formatYmd(parseYmd(''))).toBe('2026-01-01');
  });

  it('addDaysYmd crosses month boundaries', () => {
    expect(addDaysYmd('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDaysYmd('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('getIsoWeekday maps Sunday to 7', () => {
    expect(getIsoWeekday('2026-01-05')).toBe(1); // Monday
    expect(getIsoWeekday('2026-01-04')).toBe(7); // Sunday
  });

  it('getMondayYmd snaps to the week start', () => {
    expect(getMondayYmd('2026-01-07')).toBe('2026-01-05'); // Wed -> Mon
    expect(getMondayYmd('2026-01-05')).toBe('2026-01-05'); // Mon stays
    expect(getMondayYmd('2026-01-04')).toBe('2025-12-29'); // Sun -> prev Mon
  });

  it('getMonthStartYmd / getMonthEndYmd', () => {
    expect(getMonthStartYmd(2026, 1)).toBe('2026-02-01');
    expect(getMonthEndYmd(2026, 1)).toBe('2026-02-28');
    expect(getMonthEndYmd(2024, 1)).toBe('2024-02-29');
  });

  it('eachDateInRange is inclusive and guarded', () => {
    expect(eachDateInRange('2026-01-05', '2026-01-07')).toEqual(['2026-01-05', '2026-01-06', '2026-01-07']);
    expect(eachDateInRange('2026-01-07', '2026-01-05')).toEqual([]);
    expect(eachDateInRange('', '2026-01-05')).toEqual([]);
    expect(eachDateInRange('2026-01-01', '2026-12-31', 10)).toHaveLength(10);
  });

  it('getIsoWeekNumber follows ISO-8601', () => {
    expect(getIsoWeekNumber('2026-01-01')).toBe(1); // Thursday of week 1
    expect(getIsoWeekNumber('2021-01-01')).toBe(53); // Friday belongs to the last week of 2020
  });
});

describe('getEmployeeSchedule', () => {
  it('defaults to 40h over Mon-Fri', () => {
    expect(getEmployeeSchedule()).toEqual({
      weeklyNormHours: DEFAULT_WEEKLY_NORM_HOURS,
      workDays: [1, 2, 3, 4, 5],
      dailyHours: 8,
    });
  });

  it('computes daily hours from the norm', () => {
    expect(getEmployeeSchedule({ weeklyNormHours: 36, workDays: [1, 2, 3, 4] }).dailyHours).toBe(9);
  });

  it('clamps the norm and filters invalid work days', () => {
    expect(getEmployeeSchedule({ weeklyNormHours: 100 }).weeklyNormHours).toBe(60);
    expect(getEmployeeSchedule({ workDays: [0, 8, 3, 3] }).workDays).toEqual([3]);
  });
});

describe('resolveProductionCalendar', () => {
  const calendars: ProductionCalendar[] = [
    { id: 'ru-2026', name: 'RU', workDays: [1, 2, 3, 4, 5], entries: [] },
    { id: 'us-2026', name: 'US', workDays: [1, 2, 3, 4, 5], entries: [] },
  ];

  it('prefers the user calendar, then fallback, then the first', () => {
    expect(resolveProductionCalendar({ productionCalendarId: 'us-2026' }, calendars)!.id).toBe('us-2026');
    expect(
      resolveProductionCalendar({ productionCalendarId: 'missing' }, calendars, 'ru-2026')!.id
    ).toBe('ru-2026');
    expect(resolveProductionCalendar(undefined, calendars)!.id).toBe('ru-2026');
    expect(resolveProductionCalendar(undefined, [])).toBeUndefined();
  });
});

describe('getDayNormHours', () => {
  const user = { weeklyNormHours: 40, workDays: [1, 2, 3, 4, 5] };

  it('normal workday gets the full daily hours', () => {
    const info = getDayNormHours(user, '2026-01-07', fullWeekCalendar); // Wed
    expect(info.normHours).toBe(8);
    expect(info.isWorkDay).toBe(true);
    expect(info.isWeekend).toBe(false);
  });

  it('weekend day has zero hours', () => {
    const info = getDayNormHours(user, '2026-01-04', fullWeekCalendar); // Sun
    expect(info.normHours).toBe(0);
    expect(info.isWeekend).toBe(true);
    expect(info.isWorkDay).toBe(false);
  });

  it('holiday entry zeroes the day', () => {
    const cal: ProductionCalendar = {
      ...fullWeekCalendar,
      entries: [{ date: '2026-01-07', kind: 'holiday', title: 'Test holiday' }],
    };
    const info = getDayNormHours(user, '2026-01-07', cal);
    expect(info.normHours).toBe(0);
    expect(info.isHoliday).toBe(true);
    expect(info.entry?.kind).toBe('holiday');
  });

  it('shortened day scales the delta by the daily norm ratio', () => {
    const cal: ProductionCalendar = {
      ...fullWeekCalendar,
      entries: [{ date: '2026-01-07', kind: 'shortened', title: 'Short', hoursDelta: -2 }],
    };
    const info = getDayNormHours(user, '2026-01-07', cal);
    // dailyHours 8, ratio 8/8 = 1 -> 8 - 2 = 6
    expect(info.normHours).toBe(6);
    expect(info.isShortened).toBe(true);
  });

  it('working_weekend on a schedule-free day becomes a workday', () => {
    const cal: ProductionCalendar = {
      ...fullWeekCalendar,
      entries: [{ date: '2026-01-04', kind: 'working_weekend', title: 'Work Sat/Sun' }],
    };
    const info = getDayNormHours(user, '2026-01-04', cal);
    expect(info.normHours).toBe(8);
    expect(info.isWorkingWeekend).toBe(true);
    expect(info.isWorkDay).toBe(true);
    expect(info.isWeekend).toBe(false);
  });
});

describe('doesAbsenceReduceCapacity / getAbsencesOnDate', () => {
  it('explicit flag wins, business_trip defaults to false', () => {
    expect(doesAbsenceReduceCapacity({ type: 'business_trip' })).toBe(false);
    expect(doesAbsenceReduceCapacity({ type: 'vacation' })).toBe(true);
    expect(doesAbsenceReduceCapacity({ type: 'business_trip', reducesCapacity: true })).toBe(true);
    expect(doesAbsenceReduceCapacity({ type: 'vacation', reducesCapacity: false })).toBe(false);
  });

  it('getAbsencesOnDate filters by user, status and range', () => {
    const absences = [
      mkAbsence({ id: 'a1', userId: 'u-1', startDate: '2026-01-05', endDate: '2026-01-06' }),
      mkAbsence({ id: 'a2', userId: 'u-2', startDate: '2026-01-05', endDate: '2026-01-06' }),
      mkAbsence({ id: 'a3', userId: 'u-1', status: 'rejected', startDate: '2026-01-05', endDate: '2026-01-06' }),
      mkAbsence({ id: 'a4', userId: 'u-1', status: 'planned', startDate: '2026-02-01', endDate: '2026-02-02' }),
    ];
    expect(getAbsencesOnDate('u-1', '2026-01-05', absences).map((a) => a.id)).toEqual(['a1']);
    expect(
      getAbsencesOnDate('u-1', '2026-01-05', absences, ['rejected']).map((a) => a.id)
    ).toEqual(['a3']);
    expect(getAbsencesOnDate('u-1', '2026-01-05', absences, ['planned'])).toEqual([]);
  });
});

describe('getEmployeePeriodCapacity', () => {
  const user = { id: 'u-1', weeklyNormHours: 40, workDays: [1, 2, 3, 4, 5] };
  const start = '2026-01-05'; // Monday
  const end = '2026-01-09'; // Friday

  it('full week without absences: 5 * 8h available', () => {
    const res = getEmployeePeriodCapacity(user, start, end, [], fullWeekCalendar);
    expect(res.workingDaysCount).toBe(5);
    expect(res.calendarNormHours).toBe(40);
    expect(res.absenceHours).toBe(0);
    expect(res.availableHours).toBe(40);
  });

  it('approved vacation deducts full norm days', () => {
    const res = getEmployeePeriodCapacity(
      user,
      start,
      end,
      [mkAbsence({ startDate: '2026-01-05', endDate: '2026-01-06' })],
      fullWeekCalendar
    );
    expect(res.absenceDaysCount).toBe(2);
    expect(res.absenceHours).toBe(16);
    expect(res.availableHours).toBe(24);
  });

  it('partial hoursPerDay is clamped to the day norm', () => {
    const res = getEmployeePeriodCapacity(
      user,
      start,
      end,
      [mkAbsence({ hoursPerDay: 4 })],
      fullWeekCalendar
    );
    expect(res.absenceHours).toBe(4);
    expect(res.availableHours).toBe(36);
  });

  it('non-approved absences are ignored by default', () => {
    const res = getEmployeePeriodCapacity(
      user,
      start,
      end,
      [mkAbsence({ status: 'rejected' })],
      fullWeekCalendar
    );
    expect(res.absenceHours).toBe(0);
    expect(res.availableHours).toBe(40);
  });

  it('business_trip without explicit flag does not reduce capacity', () => {
    const res = getEmployeePeriodCapacity(
      user,
      start,
      end,
      [mkAbsence({ type: 'business_trip' })],
      fullWeekCalendar
    );
    expect(res.absenceHours).toBe(0);
  });

  it('holiday entries reduce the calendar norm', () => {
    const cal: ProductionCalendar = {
      ...fullWeekCalendar,
      entries: [{ date: '2026-01-07', kind: 'holiday', title: 'Holiday' }],
    };
    const res = getEmployeePeriodCapacity(user, start, end, [], cal);
    expect(res.holidayDaysCount).toBe(1);
    expect(res.workingDaysCount).toBe(4);
    expect(res.calendarNormHours).toBe(32);
    expect(res.holidayHoursReduced).toBe(8);
  });

  it('shortened days count into shortenedHoursReduced', () => {
    const cal: ProductionCalendar = {
      ...fullWeekCalendar,
      entries: [{ date: '2026-01-07', kind: 'shortened', title: 'Short', hoursDelta: -2 }],
    };
    const res = getEmployeePeriodCapacity(user, start, end, [], cal);
    expect(res.shortenedDaysCount).toBe(1);
    expect(res.shortenedHoursReduced).toBe(2);
    expect(res.calendarNormHours).toBe(38);
  });
});

describe('getEmployeeProjectAllocations', () => {
  const projects = [
    {
      id: 'p-1',
      name: 'A',
      key: 'A',
      description: '',
      color: '#000',
      dueDate: '2026-12-31',
      progress: 0,
      members: [{ userId: 'u-1', role: 'developer', allocation: 50, joinedAt: '' }],
    },
    {
      id: 'p-2',
      name: 'B',
      key: 'B',
      description: '',
      color: '#000',
      dueDate: '2026-12-31',
      progress: 0,
      status: 'completed' as const,
      members: [{ userId: 'u-1', role: 'qa', allocation: 30, joinedAt: '' }],
    },
    {
      id: 'p-3',
      name: 'C',
      key: 'C',
      description: '',
      color: '#000',
      dueDate: '2026-12-31',
      progress: 0,
      members: [{ userId: 'u-2', role: 'pm', allocation: 100, joinedAt: '' }],
    },
  ];

  it('sums active project allocations only', () => {
    const res = getEmployeeProjectAllocations('u-1', projects);
    expect(res.totalPct).toBe(50);
    expect(res.items).toHaveLength(1);
    expect(res.items[0].project.id).toBe('p-1');
  });

  it('filters by projectId', () => {
    const res = getEmployeeProjectAllocations('u-1', projects, 'p-1');
    expect(res.items.map((i) => i.project.id)).toEqual(['p-1']);
    expect(getEmployeeProjectAllocations('u-1', projects, 'all').totalPct).toBe(50);
  });
});
