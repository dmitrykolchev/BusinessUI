import {
  CalculationFrequency,
  Contract,
  ContractBillingSchedule,
  ReminderRecurrence,
  SupportedLang,
} from '../types';
import { getTranslation } from '../i18n';
import {
  buildRecurrenceFromRRule,
  formatRRuleHumanSummary,
  getRRuleOccurrencesInRange,
  parseRRule,
} from './rfc5545';

function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function addYearsIso(isoDate: string, deltaYears: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const dt = new Date((y || 2026) + deltaYears, (m || 1) - 1, d || 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function endOfMonthIso(year: number, month1to12: number): string {
  const dt = new Date(year, month1to12, 0);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function scheduleToRecurrence(schedule?: ContractBillingSchedule): ReminderRecurrence | null {
  if (!schedule || !schedule.enabled || !schedule.rrule) return null;
  const parsed = parseRRule(schedule.rrule);
  if (!parsed.ok) return null;
  return buildRecurrenceFromRRule(parsed.rule, {
    skipWeekends: Boolean(schedule.skipWeekends),
  });
}

export function previewBillingOccurrences(
  rrule: string,
  startDate: string,
  skipWeekends: boolean = false,
  endDate?: string,
  limit: number = 4,
  fromDate?: string
): string[] {
  if (!rrule || !startDate) return [];
  const parsed = parseRRule(rrule);
  if (!parsed.ok) return [];
  const rec = buildRecurrenceFromRRule(parsed.rule, { skipWeekends });
  const anchor = startDate.slice(0, 10);
  const rangeStart = fromDate && fromDate > anchor ? fromDate.slice(0, 10) : anchor;
  const maxEnd = addYearsIso(rangeStart, 2);
  const rangeEnd = endDate && endDate < maxEnd ? endDate.slice(0, 10) : maxEnd;
  if (rangeEnd < rangeStart) return [];

  const occurrences = getRRuleOccurrencesInRange(
    `${anchor}T09:00`,
    rec,
    rangeStart,
    rangeEnd,
    Math.max(limit * 2, 24)
  ).map((dt) => dt.slice(0, 10));

  return Array.from(new Set(occurrences)).slice(0, limit);
}

export function getContractScheduledOccurrences(
  contract: Contract,
  rangeStart: string,
  rangeEnd: string
): string[] {
  const schedule = contract.billingSchedule;
  const rec = scheduleToRecurrence(schedule);
  if (!schedule || !rec) return [];

  const anchor = (schedule.startDate || contract.startDate || rangeStart).slice(0, 10);
  const effStart = rangeStart > anchor ? rangeStart : anchor;
  const effEnd =
    contract.endDate && contract.endDate < rangeEnd ? contract.endDate.slice(0, 10) : rangeEnd;
  if (effEnd < effStart) return [];

  const list = getRRuleOccurrencesInRange(
    `${anchor}T09:00`,
    rec,
    effStart,
    effEnd,
    200
  ).map((dt) => dt.slice(0, 10));

  return Array.from(new Set(list)).sort();
}

export function getDueContractOccurrences(contract: Contract, asOfDate: string): string[] {
  const schedule = contract.billingSchedule;
  if (!schedule || !schedule.enabled) return [];

  const anchor = (schedule.startDate || contract.startDate || asOfDate).slice(0, 10);
  if (anchor > asOfDate) return [];

  const allUpToToday = getContractScheduledOccurrences(contract, anchor, asOfDate);
  const alreadyGenerated = new Set(
    (schedule.generatedPeriods || []).map((g) => g.occurrenceDate.slice(0, 10))
  );

  return allUpToToday.filter((occ) => !alreadyGenerated.has(occ));
}

export function getUpcomingContractOccurrences(
  contract: Contract,
  fromDate: string,
  limit: number = 4
): string[] {
  const schedule = contract.billingSchedule;
  if (!schedule || !schedule.enabled) return [];

  const anchor = (schedule.startDate || contract.startDate || fromDate).slice(0, 10);
  const horizonEnd = addYearsIso(fromDate, 2);
  const all = getContractScheduledOccurrences(contract, anchor, horizonEnd);
  const alreadyGenerated = new Set(
    (schedule.generatedPeriods || []).map((g) => g.occurrenceDate.slice(0, 10))
  );

  return all.filter((d) => d >= fromDate && !alreadyGenerated.has(d)).slice(0, limit);
}

export function inferFrequencyFromRRule(
  rrule?: string,
  fallback: CalculationFrequency = 'monthly'
): CalculationFrequency {
  if (!rrule) return fallback;
  const parsed = parseRRule(rrule);
  if (!parsed.ok) return fallback;
  const { freq, interval } = parsed.rule;
  if (freq === 'WEEKLY') {
    return interval === 2 ? 'biweekly' : 'weekly';
  }
  if (freq === 'MONTHLY') {
    return interval === 3 ? 'quarterly' : 'monthly';
  }
  if (freq === 'DAILY' || freq === 'YEARLY') return 'custom';
  return fallback;
}

export function computeBillingPeriodWindow(
  occurrenceDate: string,
  freq: CalculationFrequency,
  rrule?: string
): { periodStart: string; periodEnd: string } {
  const iso = occurrenceDate.slice(0, 10);
  const [year, month, day] = iso.split('-').map(Number);

  const parsed = rrule ? parseRRule(rrule) : null;
  if (parsed?.ok) {
    if (parsed.rule.freq === 'DAILY') {
      return { periodStart: iso, periodEnd: iso };
    }
    if (parsed.rule.freq === 'YEARLY') {
      return { periodStart: `${year}-01-01`, periodEnd: `${year}-12-31` };
    }
    if (parsed.rule.freq === 'WEEKLY') {
      const span = parsed.rule.interval === 2 ? 13 : 6;
      const dt = new Date(year, (month || 1) - 1, day || 1);
      const jsDay = dt.getDay();
      const diffToMon = jsDay === 0 ? -6 : 1 - jsDay;
      const monday = addDaysIso(iso, diffToMon);
      return { periodStart: monday, periodEnd: addDaysIso(monday, span) };
    }
    if (parsed.rule.freq === 'MONTHLY' && parsed.rule.interval === 3) {
      const qStartMonth = Math.floor(((month || 1) - 1) / 3) * 3 + 1;
      const qEndMonth = qStartMonth + 2;
      return {
        periodStart: `${year}-${String(qStartMonth).padStart(2, '0')}-01`,
        periodEnd: endOfMonthIso(year, qEndMonth),
      };
    }
  }

  if (freq === 'weekly') {
    const dt = new Date(year, (month || 1) - 1, day || 1);
    const jsDay = dt.getDay();
    const diffToMon = jsDay === 0 ? -6 : 1 - jsDay;
    const monday = addDaysIso(iso, diffToMon);
    return { periodStart: monday, periodEnd: addDaysIso(monday, 6) };
  }
  if (freq === 'biweekly') {
    return { periodStart: addDaysIso(iso, -13), periodEnd: iso };
  }
  if (freq === 'quarterly') {
    const qStartMonth = Math.floor(((month || 1) - 1) / 3) * 3 + 1;
    const qEndMonth = qStartMonth + 2;
    return {
      periodStart: `${year}-${String(qStartMonth).padStart(2, '0')}-01`,
      periodEnd: endOfMonthIso(year, qEndMonth),
    };
  }

  const mm = String(month || 1).padStart(2, '0');
  return {
    periodStart: `${year}-${mm}-01`,
    periodEnd: endOfMonthIso(year, month || 1),
  };
}

export function describeContractSchedule(rrule: string, lang: SupportedLang): string {
  const t = getTranslation(lang);
  if (!rrule) return t.viewTexts.recurrenceEditor.summaryOnce;
  const parsed = parseRRule(rrule);
  if (!parsed.ok) return rrule;
  const draft = buildRecurrenceFromRRule(parsed.rule);
  return formatRRuleHumanSummary(draft, {
    freqEvery: t.reminders.rfcFreqEvery,
    weekdaysShortMap: t.reminders.rfcWeekdaysShort,
    monthsShort: t.reminders.monthsShort,
    nthPrefix: t.reminders.nthPrefix,
    monthDayPrefix: t.reminders.monthDayPrefix,
    setPosLabel: t.reminders.setPosLabel,
    weekNoPrefix: t.viewTexts.recurrenceEditor.weekNoSummary,
    yearDayPrefix: t.viewTexts.recurrenceEditor.yearDaySummary,
    timePrefix: t.viewTexts.recurrenceEditor.timeSummary,
    countLabel: t.viewTexts.recurrenceEditor.countSummary,
    untilLabel: t.viewTexts.recurrenceEditor.untilSummary,
  });
}
