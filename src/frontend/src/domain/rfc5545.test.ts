import { describe, expect, it } from 'vitest';
import {
  ReminderRecurrence,
  Rfc5545ByDay,
} from '../types';
import {
  RRuleDisplayTranslations,
  buildRecurrenceFromRRule,
  daysInMonth,
  daysInYear,
  findFirstOccurrenceOnOrAfter,
  formatLocalDateTime,
  formatRRuleHumanSummary,
  getNextRRuleOccurrence,
  getRRuleOccurrencesInRange,
  getUpcomingRRuleOccurrences,
  isLeapYear,
  normalizeReminderRecurrence,
  pad2,
  parseLocalDateTime,
  parseRRule,
  recurrenceToRRule,
  serializeRRule,
  weekdayFromDate,
} from './rfc5545';

function mkRec(overrides: Partial<ReminderRecurrence> = {}): ReminderRecurrence {
  return {
    templateCode: 'CUSTOM',
    enabled: true,
    rrule: '',
    interval: 1,
    occurrenceCount: 0,
    endType: 'never',
    ...overrides,
  };
}

describe('basic date helpers', () => {
  it('pad2 zero-pads', () => {
    expect(pad2(3)).toBe('03');
    expect(pad2(12)).toBe('12');
  });

  it('formatLocalDateTime produces YYYY-MM-DDTHH:mm in local time', () => {
    expect(formatLocalDateTime(new Date(2026, 0, 5, 9, 7))).toBe('2026-01-05T09:07');
  });

  it('parseLocalDateTime parses date-time with T or space', () => {
    expect(parseLocalDateTime('2026-01-05T09:07')).toEqual(new Date(2026, 0, 5, 9, 7));
    expect(parseLocalDateTime('2026-01-05 09:07')).toEqual(new Date(2026, 0, 5, 9, 7));
  });

  it('parseLocalDateTime treats date-only as 09:00 local', () => {
    expect(parseLocalDateTime('2026-01-05')).toEqual(new Date(2026, 0, 5, 9, 0));
  });

  it('parseLocalDateTime falls back to now for empty/invalid input', () => {
    const before = Date.now();
    expect(parseLocalDateTime('').getTime()).toBeGreaterThanOrEqual(before);
    expect(parseLocalDateTime('not-a-date').getTime()).toBeGreaterThanOrEqual(before);
  });

  it('weekdayFromDate maps JS days to RFC codes', () => {
    expect(weekdayFromDate(new Date(2026, 0, 5))).toBe('MO'); // Monday
    expect(weekdayFromDate(new Date(2026, 0, 4))).toBe('SU'); // Sunday
  });

  it('daysInMonth handles leap february', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2023, 2)).toBe(28);
    expect(daysInMonth(2026, 4)).toBe(30);
  });

  it('isLeapYear / daysInYear follow the Gregorian rule', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(daysInYear(2024)).toBe(366);
    expect(daysInYear(2023)).toBe(365);
  });
});

describe('serializeRRule', () => {
  it('emits canonical order with RRULE: prefix', () => {
    const text = serializeRRule({
      freq: 'MONTHLY',
      interval: 1,
      byMonthDay: [13],
      byDay: [{ day: 'FR' }],
    });
    expect(text).toBe('RRULE:FREQ=MONTHLY;BYMONTHDAY=13;BYDAY=FR');
  });

  it('omits interval=1 and WKST=MO', () => {
    expect(serializeRRule({ freq: 'DAILY', interval: 1, wkst: 'MO' })).toBe('RRULE:FREQ=DAILY');
  });

  it('prefers UNTIL over COUNT', () => {
    const text = serializeRRule({ freq: 'DAILY', interval: 1, count: 3, until: '2026-12-31T23:59' });
    expect(text).toContain('UNTIL=');
    expect(text).not.toContain('COUNT=');
  });

  it('rounds interval and count, filters out-of-range list values and dedups', () => {
    const text = serializeRRule(
      {
        freq: 'WEEKLY',
        interval: 2.4,
        count: 3.6,
        byMonth: [3, 1, 1, 13],
        byDay: [
          { day: 'MO' },
          { day: 'MO', nth: 1 },
          { day: 'MO', nth: 1 },
        ] as Rfc5545ByDay[],
      },
      false
    );
    expect(text).toBe('FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYMONTH=1,3;BYDAY=MO,1MO');
  });

  it('serializes date-only UNTIL as end-of-day without timezone drift in canonical form', () => {
    // date-only UNTIL becomes local 23:59:59 converted to UTC; just assert shape
    const text = serializeRRule({ freq: 'DAILY', interval: 1, until: '2026-12-31' });
    expect(text).toMatch(/^RRULE:FREQ=DAILY;UNTIL=\d{8}T\d{6}Z$/);
  });
});

describe('parseRRule', () => {
  it('parses a full rule with prefix', () => {
    const res = parseRRule('RRULE:FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.rule.freq).toBe('MONTHLY');
    expect(res.rule.interval).toBe(1);
    expect(res.rule.byDay).toEqual([{ day: 'FR' }]);
    expect(res.rule.byMonthDay).toEqual([13]);
    expect(res.rule.wkst).toBe('MO');
  });

  it('accepts input without the RRULE: prefix', () => {
    expect(parseRRule('FREQ=DAILY').ok).toBe(true);
  });

  it('rejects empty and prefix-only input', () => {
    expect(parseRRule('')).toEqual({ ok: false, errorCode: 'empty' });
    expect(parseRRule('RRULE:')).toEqual({ ok: false, errorCode: 'empty' });
  });

  it('rejects missing or invalid FREQ', () => {
    expect(parseRRule('INTERVAL=2')).toEqual({ ok: false, errorCode: 'missing_freq' });
    expect(parseRRule('FREQ=DECADAL')).toMatchObject({ ok: false, errorCode: 'invalid_freq' });
  });

  it('rejects invalid INTERVAL and COUNT', () => {
    expect(parseRRule('FREQ=DAILY;INTERVAL=0')).toMatchObject({ ok: false, errorCode: 'invalid_interval' });
    expect(parseRRule('FREQ=DAILY;INTERVAL=abc')).toMatchObject({ ok: false, errorCode: 'invalid_interval' });
    expect(parseRRule('FREQ=DAILY;COUNT=0')).toMatchObject({ ok: false, errorCode: 'invalid_count' });
  });

  it('rejects COUNT together with UNTIL', () => {
    expect(parseRRule('FREQ=DAILY;COUNT=3;UNTIL=20261231T235959Z')).toEqual({
      ok: false,
      errorCode: 'count_until_conflict',
    });
  });

  it('rejects malformed parts and unknown keys', () => {
    expect(parseRRule('FREQ=DAILY;nope')).toMatchObject({ ok: false, errorCode: 'invalid_part' });
    expect(parseRRule('FREQ=DAILY;=5')).toMatchObject({ ok: false, errorCode: 'invalid_part' });
    expect(parseRRule('FREQ=DAILY;FOO=1')).toMatchObject({ ok: false, errorCode: 'invalid_part' });
  });

  it('validates list bounds', () => {
    expect(parseRRule('FREQ=DAILY;BYMONTH=0')).toMatchObject({ ok: false, errorCode: 'invalid_bymonth' });
    expect(parseRRule('FREQ=DAILY;BYMONTH=13')).toMatchObject({ ok: false, errorCode: 'invalid_bymonth' });
    expect(parseRRule('FREQ=DAILY;BYHOUR=24')).toMatchObject({ ok: false, errorCode: 'invalid_byhour' });
    expect(parseRRule('FREQ=DAILY;BYMINUTE=60')).toMatchObject({ ok: false, errorCode: 'invalid_byminute' });
    expect(parseRRule('FREQ=DAILY;WKST=XX')).toMatchObject({ ok: false, errorCode: 'invalid_wkst' });
  });

  it('restricts BYDAY ordinals by frequency', () => {
    // MONTHLY allows |nth| <= 5
    expect(parseRRule('FREQ=MONTHLY;BYDAY=1MO').ok).toBe(true);
    expect(parseRRule('FREQ=MONTHLY;BYDAY=-1FR').ok).toBe(true);
    expect(parseRRule('FREQ=MONTHLY;BYDAY=6MO')).toMatchObject({ ok: false, errorCode: 'invalid_byday' });
    // non-MONTHLY/YEARLY frequencies must not carry ordinals at all
    expect(parseRRule('FREQ=WEEKLY;BYDAY=1MO')).toMatchObject({ ok: false, errorCode: 'invalid_byday' });
    expect(parseRRule('FREQ=DAILY;BYDAY=2TU')).toMatchObject({ ok: false, errorCode: 'invalid_byday' });
    // YEARLY allows wider ordinals
    expect(parseRRule('FREQ=YEARLY;BYDAY=20TH').ok).toBe(true);
  });

  it('parses date-only UNTIL into YYYY-MM-DD', () => {
    const res = parseRRule('FREQ=DAILY;UNTIL=20261231');
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.rule.until).toBe('2026-12-31');
  });
});

describe('recurrence <-> RRULE bridges', () => {
  it('recurrenceToRRule returns null for disabled recurrences', () => {
    expect(recurrenceToRRule(mkRec({ enabled: false }))).toBeNull();
  });

  it('recurrenceToRRule prefers structured fields, falls back to rrule text', () => {
    const structured = recurrenceToRRule(mkRec({ freq: 'DAILY', interval: 2 }));
    expect(structured).toMatchObject({ freq: 'DAILY', interval: 2 });

    const fromText = recurrenceToRRule(mkRec({ rrule: 'RRULE:FREQ=WEEKLY;BYDAY=MO' }));
    expect(fromText).toMatchObject({ freq: 'WEEKLY', byDay: [{ day: 'MO' }] });

    expect(recurrenceToRRule(mkRec({ rrule: 'garbage' }))).toBeNull();
  });

  it('buildRecurrenceFromRRule(null) yields a disabled one-time recurrence', () => {
    expect(buildRecurrenceFromRRule(null)).toEqual({
      templateCode: 'ONCE',
      enabled: false,
      rrule: '',
      interval: 1,
      skipWeekends: false,
      endType: 'max_occurrences',
      maxOccurrences: 1,
      occurrenceCount: 0,
    });
  });

  it('buildRecurrenceFromRRule maps UNTIL and COUNT to end types', () => {
    const untilRec = buildRecurrenceFromRRule({
      freq: 'DAILY',
      interval: 1,
      until: '2026-12-31T23:59',
    });
    expect(untilRec.endType).toBe('until_date');
    expect(untilRec.endDate).toBe('2026-12-31');

    const countRec = buildRecurrenceFromRRule({ freq: 'DAILY', interval: 1, count: 5 });
    expect(countRec.endType).toBe('max_occurrences');
    expect(countRec.maxOccurrences).toBe(5);
    expect(countRec.rrule).toBe('RRULE:FREQ=DAILY;COUNT=5');
  });
});

describe('normalizeReminderRecurrence (legacy migration)', () => {
  it('returns the disabled default for non-objects', () => {
    expect(normalizeReminderRecurrence(null).enabled).toBe(false);
    expect(normalizeReminderRecurrence('x').enabled).toBe(false);
  });

  it('keeps disabled recurrences disabled', () => {
    const rec = normalizeReminderRecurrence({ enabled: false, templateCode: 'ONCE' });
    expect(rec.enabled).toBe(false);
    expect(rec.templateCode).toBe('ONCE');
  });

  it('migrates legacy unit/daysOfWeek/dayOfMonth into RFC 5545', () => {
    const rec = normalizeReminderRecurrence({
      unit: 'week',
      interval: 2,
      daysOfWeek: [1, 3],
    });
    expect(rec.enabled).toBe(true);
    expect(rec.freq).toBe('WEEKLY');
    expect(rec.interval).toBe(2);
    expect(rec.byDay).toEqual([{ day: 'MO' }, { day: 'WE' }]);
    expect(rec.rrule).toBe('RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE');
  });

  it('maps legacy quarter to MONTHLY with tripled interval', () => {
    const rec = normalizeReminderRecurrence({ unit: 'quarter', interval: 1 });
    expect(rec.freq).toBe('MONTHLY');
    expect(rec.interval).toBe(3);
  });

  it('maps legacy dayOfMonth and end types', () => {
    const rec = normalizeReminderRecurrence({
      unit: 'month',
      dayOfMonth: 13,
      endType: 'max_occurrences',
      maxOccurrences: 4,
    });
    expect(rec.byMonthDay).toEqual([13]);
    expect(rec.endType).toBe('max_occurrences');
    expect(rec.maxOccurrences).toBe(4);
  });

  it('legacy unit=none becomes a one-time reminder', () => {
    const rec = normalizeReminderRecurrence({ unit: 'none' });
    expect(rec.enabled).toBe(false);
    expect(rec.templateCode).toBe('ONCE');
  });
});

describe('getUpcomingRRuleOccurrences / getNextRRuleOccurrence', () => {
  it('generates daily occurrences strictly after the base', () => {
    const res = getUpcomingRRuleOccurrences('2026-01-01T09:00', mkRec({ freq: 'DAILY' }), 3);
    expect(res).toEqual(['2026-01-02T09:00', '2026-01-03T09:00', '2026-01-04T09:00']);
  });

  it('respects interval', () => {
    const res = getUpcomingRRuleOccurrences('2026-01-01T09:00', mkRec({ freq: 'DAILY', interval: 2 }), 3);
    expect(res).toEqual(['2026-01-03T09:00', '2026-01-05T09:00', '2026-01-07T09:00']);
  });

  it('weekly without BYDAY repeats the base weekday', () => {
    // 2026-01-01 is a Thursday
    const res = getUpcomingRRuleOccurrences('2026-01-01T09:00', mkRec({ freq: 'WEEKLY' }), 3);
    expect(res).toEqual(['2026-01-08T09:00', '2026-01-15T09:00', '2026-01-22T09:00']);
  });

  it('weekly with BYDAY picks listed weekdays inside each week', () => {
    const res = getUpcomingRRuleOccurrences(
      '2026-01-01T09:00',
      mkRec({ freq: 'WEEKLY', byDay: [{ day: 'MO' }, { day: 'WE' }] }),
      2
    );
    expect(res).toEqual(['2026-01-05T09:00', '2026-01-07T09:00']);
  });

  it('monthly repeats the base day of month, skipping shorter months', () => {
    const res = getUpcomingRRuleOccurrences('2026-01-31T09:00', mkRec({ freq: 'MONTHLY' }), 2);
    expect(res).toEqual(['2026-03-31T09:00', '2026-05-31T09:00']);
  });

  it('monthly with BYMONTH filters months', () => {
    const res = getUpcomingRRuleOccurrences(
      '2026-01-15T09:00',
      mkRec({ freq: 'MONTHLY', byMonth: [2, 4, 6] }),
      2
    );
    expect(res).toEqual(['2026-02-15T09:00', '2026-04-15T09:00']);
  });

  it('monthly with BYDAY ordinal picks the nth weekday', () => {
    // first Monday: 2026-01-05, 2026-02-02, 2026-03-02
    const res = getUpcomingRRuleOccurrences(
      '2026-01-01T09:00',
      mkRec({ freq: 'MONTHLY', byDay: [{ day: 'MO', nth: 1 }] }),
      3
    );
    expect(res).toEqual(['2026-01-05T09:00', '2026-02-02T09:00', '2026-03-02T09:00']);
  });

  it('yearly default keeps the base month/day, skipping invalid ones', () => {
    // Feb 29 exists only in 2028 among the next years
    const res = getUpcomingRRuleOccurrences('2024-02-29T09:00', mkRec({ freq: 'YEARLY' }), 1);
    expect(res).toEqual(['2028-02-29T09:00']);
  });

  it('hourly and minutely step from the base time', () => {
    expect(
      getUpcomingRRuleOccurrences('2026-01-01T09:00', mkRec({ freq: 'HOURLY' }), 2)
    ).toEqual(['2026-01-01T10:00', '2026-01-01T11:00']);
    expect(
      getUpcomingRRuleOccurrences('2026-01-01T09:00', mkRec({ freq: 'MINUTELY', interval: 15 }), 2)
    ).toEqual(['2026-01-01T09:15', '2026-01-01T09:30']);
  });

  it('daily with BYDAY only matches listed weekdays', () => {
    const res = getUpcomingRRuleOccurrences(
      '2026-01-01T09:00',
      mkRec({ freq: 'DAILY', byDay: [{ day: 'MO' }] }),
      2
    );
    expect(res).toEqual(['2026-01-05T09:00', '2026-01-12T09:00']);
  });

  it('stops at UNTIL (date-only means end of that day)', () => {
    const res = getUpcomingRRuleOccurrences(
      '2026-01-01T09:00',
      mkRec({ freq: 'DAILY', endType: 'until_date', endDate: '2026-01-03', rrule: 'RRULE:FREQ=DAILY;UNTIL=20260103' }),
      5
    );
    expect(res).toEqual(['2026-01-02T09:00', '2026-01-03T09:00']);
  });

  it('max_occurrences caps remaining generations', () => {
    // remaining = maxOccurrences - occurrenceCount - 1 = 1, so only the next day is generated
    const res = getUpcomingRRuleOccurrences(
      '2026-01-01T09:00',
      mkRec({ freq: 'DAILY', endType: 'max_occurrences', maxOccurrences: 2, occurrenceCount: 0 }),
      3
    );
    expect(res).toEqual(['2026-01-02T09:00']);
  });

  it('skipWeekends shifts Saturday to Monday and Sunday to Monday', () => {
    // base Friday 2026-01-02; Sat 03 and Sun 04 both shift to Mon 05 (deduped)
    const res = getUpcomingRRuleOccurrences(
      '2026-01-02T09:00',
      mkRec({ freq: 'DAILY', skipWeekends: true }),
      2
    );
    expect(res).toEqual(['2026-01-05T09:00', '2026-01-06T09:00']);
  });

  it('getNextRRuleOccurrence returns the first occurrence or null', () => {
    expect(getNextRRuleOccurrence('2026-01-01T09:00', mkRec({ freq: 'DAILY' }))).toBe('2026-01-02T09:00');
    expect(getNextRRuleOccurrence('2026-01-01T09:00', mkRec({ enabled: false }))).toBeNull();
  });

  it('returns empty for disabled recurrences and non-positive limits', () => {
    expect(getUpcomingRRuleOccurrences('2026-01-01T09:00', mkRec({ enabled: false }), 3)).toEqual([]);
    expect(getUpcomingRRuleOccurrences('2026-01-01T09:00', mkRec({ freq: 'DAILY' }), 0)).toEqual([]);
  });
});

describe('getRRuleOccurrencesInRange', () => {
  it('pushes only the base date for disabled recurrences inside the range', () => {
    const res = getRRuleOccurrencesInRange('2026-01-05T09:00', mkRec({ enabled: false }), '2026-01-01', '2026-01-31');
    expect(res).toEqual(['2026-01-05T09:00']);
  });

  it('drops the base date when outside the range', () => {
    const res = getRRuleOccurrencesInRange('2025-12-25T09:00', mkRec({ enabled: false }), '2026-01-01', '2026-01-31');
    expect(res).toEqual([]);
  });

  it('enumerates daily occurrences inside the window', () => {
    const res = getRRuleOccurrencesInRange(
      '2026-01-01T09:00',
      mkRec({ freq: 'DAILY' }),
      '2026-01-02',
      '2026-01-04'
    );
    expect(res).toEqual(['2026-01-02T09:00', '2026-01-03T09:00', '2026-01-04T09:00']);
  });

  it('caps high-frequency rules to one occurrence per day', () => {
    // hourly steps from 09:00; the first hit on Jan 2 is 00:00 (hour 9+15), one per day wins
    const res = getRRuleOccurrencesInRange(
      '2026-01-01T09:00',
      mkRec({ freq: 'HOURLY' }),
      '2026-01-01',
      '2026-01-02'
    );
    expect(res).toEqual(['2026-01-01T09:00', '2026-01-02T00:00']);
  });
});

describe('findFirstOccurrenceOnOrAfter', () => {
  it('finds the first yearly March 13 after the given date', () => {
    expect(
      findFirstOccurrenceOnOrAfter(
        { freq: 'YEARLY', interval: 1, byMonth: [3], byMonthDay: [13] },
        new Date(2026, 5, 1)
      )
    ).toBe('2027-03-13T13:00');
  });
});

describe('formatRRuleHumanSummary', () => {
  const labels: RRuleDisplayTranslations = {
    freqEvery: {
      MINUTELY: (i) => `every ${i} min`,
      HOURLY: (i) => `every ${i} h`,
      DAILY: (i) => (i > 1 ? `every ${i} days` : 'every day'),
      WEEKLY: (i) => (i > 1 ? `every ${i} weeks` : 'weekly'),
      MONTHLY: (i) => (i > 1 ? `every ${i} months` : 'monthly'),
      YEARLY: (i) => (i > 1 ? `every ${i} years` : 'yearly'),
    },
    weekdaysShortMap: { MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat', SU: 'Sun' },
    monthsShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    nthPrefix: (n) => `${n}th`,
    monthDayPrefix: (d) => `day ${d}`,
    setPosLabel: (p) => `pos ${p}`,
    countLabel: (c) => `${c} times`,
    untilLabel: (u) => `until ${u}`,
  };

  it('returns empty string for disabled recurrences', () => {
    expect(formatRRuleHumanSummary(mkRec({ enabled: false }), labels)).toBe('');
  });

  it('summarizes freq, byDay and count', () => {
    expect(
      formatRRuleHumanSummary(
        mkRec({
          freq: 'WEEKLY',
          byDay: [{ day: 'MO' }, { day: 'FR', nth: 1 }],
          endType: 'max_occurrences',
          maxOccurrences: 5,
        }),
        labels
      )
    ).toBe('weekly · Mon, 1th Fri · 5 times');
  });

  it('summarizes until instead of count', () => {
    expect(
      formatRRuleHumanSummary(
        mkRec({ freq: 'MONTHLY', byMonth: [3], endType: 'until_date', endDate: '2026-12-31' }),
        labels
      )
    ).toBe('monthly · Mar · until 2026-12-31');
  });
});
