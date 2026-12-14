import { describe, expect, it } from 'vitest';
import { DirectoryDefinition, DirectoryRecord, ExchangeRateEntry, User } from '../types';
import {
  DEFAULT_CURRENCY_RATES_TO_RUB,
  DEFAULT_HOURLY_RATE_RUB,
  buildCurrencyRateMap,
  buildCurrencySymbolMap,
  convertCurrency,
  convertToRub,
  findExchangeRateEntryForDate,
  getActivityRateMultiplier,
  getCurrencyRateToRub,
  getCurrencySymbol,
  getDefaultHourlyRateRub,
  getEffectiveHourlyRateRub,
  getUserHourlyRateRub,
  resolveHistoricalCurrencyRate,
} from './finance';

function mkDir(code: string, records: DirectoryRecord[] = [], overrides: Partial<DirectoryDefinition> = {}): DirectoryDefinition {
  return {
    id: `dir-${code}`,
    code,
    group: 'custom',
    schemaType: 'simple',
    fields: [],
    records,
    updatedAt: '',
    ...overrides,
  };
}

function mkRecord(code: string, extra?: Record<string, string | number | boolean>): DirectoryRecord {
  return {
    id: `rec-${code}`,
    code,
    name: code,
    sortOrder: 0,
    isActive: true,
    createdAt: '',
    updatedAt: '',
    extra,
  };
}

function mkRate(currency: string, rateToRub: number, effectiveDate: string): ExchangeRateEntry {
  return {
    id: `${currency}-${effectiveDate}`,
    currency,
    rateToRub,
    effectiveDate,
    createdAt: `${effectiveDate}T00:00:00`,
  };
}

describe('findExchangeRateEntryForDate / resolveHistoricalCurrencyRate', () => {
  const rates = [
    mkRate('USD', 90, '2026-01-01'),
    mkRate('USD', 95, '2026-06-01'),
    mkRate('EUR', 0, '2026-01-01'),
  ];

  it('RUB never needs an entry', () => {
    expect(findExchangeRateEntryForDate('RUB', '2026-03-01', rates)).toBeUndefined();
    expect(resolveHistoricalCurrencyRate('RUB', '2026-03-01', rates)).toBe(1);
  });

  it('picks the most recent entry on or before the date', () => {
    expect(findExchangeRateEntryForDate('USD', '2026-03-01', rates)?.rateToRub).toBe(90);
    expect(findExchangeRateEntryForDate('USD', '2026-12-01', rates)?.rateToRub).toBe(95);
  });

  it('skips non-positive rates and unknown currencies', () => {
    expect(findExchangeRateEntryForDate('EUR', '2026-03-01', rates)).toBeUndefined();
    expect(findExchangeRateEntryForDate('XYZ', '2026-03-01', rates)).toBeUndefined();
    expect(findExchangeRateEntryForDate('USD', '2025-01-01', rates)).toBeUndefined();
  });

  it('falls back: explicit fallback, then the default table', () => {
    expect(resolveHistoricalCurrencyRate('USD', '2026-03-01', [], 88)).toBe(88);
    expect(resolveHistoricalCurrencyRate('USD', '2026-03-01', [])).toBe(DEFAULT_CURRENCY_RATES_TO_RUB.USD);
    expect(resolveHistoricalCurrencyRate('XYZ', undefined, [])).toBe(1);
  });
});

describe('buildCurrencyRateMap / symbols', () => {
  it('starts from defaults', () => {
    expect(buildCurrencyRateMap()).toEqual(DEFAULT_CURRENCY_RATES_TO_RUB);
  });

  it('directory records override rates and skip inactive ones', () => {
    const dirs = [
      mkDir('DICT_CURRENCIES', [
        mkRecord('USD', { rateToRub: 100 }),
        mkRecord('EUR', { rateToRub: 110 }),
        { ...mkRecord('GBP', { rateToRub: 120 }), isActive: false },
      ]),
    ];
    const map = buildCurrencyRateMap(dirs);
    expect(map.USD).toBe(100);
    expect(map.EUR).toBe(110);
    expect(map.GBP).toBe(DEFAULT_CURRENCY_RATES_TO_RUB.GBP);
  });

  it('historical entries override the map as of the date', () => {
    const map = buildCurrencyRateMap(undefined, '2026-12-01', [mkRate('USD', 95, '2026-06-01')]);
    expect(map.USD).toBe(95);
  });

  it('symbol map falls back to defaults and unknown codes render as the code', () => {
    expect(getCurrencySymbol()).toBe('₽');
    expect(getCurrencySymbol('USD')).toBe('$');
    expect(getCurrencySymbol('XYZ')).toBe('XYZ');
    const dirs = [mkDir('DICT_CURRENCIES', [mkRecord('EUR', { symbol: '€X' })])];
    expect(buildCurrencySymbolMap(dirs).EUR).toBe('€X');
    expect(getCurrencySymbol('EUR', dirs)).toBe('€X');
  });

  it('getCurrencyRateToRub resolves through directories and rates', () => {
    expect(getCurrencyRateToRub('USD')).toBe(DEFAULT_CURRENCY_RATES_TO_RUB.USD);
    expect(getCurrencyRateToRub('USD', undefined, '2026-12-01', [mkRate('USD', 95, '2026-06-01')])).toBe(95);
  });
});

describe('convertToRub / convertCurrency', () => {
  it('RUB passes through', () => {
    expect(convertToRub(150, 'RUB')).toBe(150);
    expect(convertToRub(NaN, 'RUB')).toBe(0);
  });

  it('converts via a rate map', () => {
    expect(convertToRub(100, 'USD', { USD: 96 })).toBe(9600);
  });

  it('converts via directories', () => {
    const dirs = [mkDir('DICT_CURRENCIES', [mkRecord('USD', { rateToRub: 100 })])];
    expect(convertToRub(2, 'USD', dirs)).toBe(200);
  });

  it('converts via historical rates with asOfDate', () => {
    expect(convertToRub(1, 'USD', undefined, '2026-12-01', [mkRate('USD', 95, '2026-06-01')])).toBe(95);
  });

  it('convertCurrency cross-rates through RUB', () => {
    // 100 USD * 96 / 104 EUR
    expect(convertCurrency(100, 'USD', 'EUR')).toBeCloseTo((100 * 96) / 104, 6);
    expect(convertCurrency(100, 'USD', 'EUR', undefined, true)).toBe(Math.round((100 * 96) / 104));
  });

  it('same-currency conversion is a passthrough', () => {
    expect(convertCurrency(42, 'USD', 'USD')).toBe(42);
    expect(convertCurrency(42.4, 'USD', 'USD', undefined, true)).toBe(42);
  });
});

describe('hourly rates', () => {
  it('default without directories', () => {
    expect(getDefaultHourlyRateRub()).toBe(DEFAULT_HOURLY_RATE_RUB);
  });

  it('prefers the DEV_MD base rate', () => {
    const dirs = [
      mkDir('DICT_POSITIONS', [
        mkRecord('QA_MD', { baseRateRub: 4000 }),
        mkRecord('DEV_MD', { baseRateRub: 5000 }),
      ]),
    ];
    expect(getDefaultHourlyRateRub(dirs)).toBe(5000);
  });

  it('falls back to the average of active billable rates', () => {
    const dirs = [
      mkDir('DICT_POSITIONS', [
        mkRecord('QA_MD', { baseRateRub: 4000 }),
        mkRecord('DEV_SR', { baseRateRub: 6000 }),
        { ...mkRecord('CLEAN', { baseRateRub: 1000, isBillableRole: false }) },
      ]),
    ];
    expect(getDefaultHourlyRateRub(dirs)).toBe(5000);
  });

  it('user hourly rate wins, then position match, then default', () => {
    const dirs = [
      mkDir('DICT_POSITIONS', [
        mkRecord('DEV_MD', { baseRateRub: 4500 }),
        { ...mkRecord('QA_MD', { baseRateRub: 3000 }), name: 'Тестировщик' },
      ]),
    ];
    const explicit: User = { id: 'u1', name: 'A', email: 'a@b.c', avatar: '', role: 'x', hourlyRate: 7000 };
    expect(getUserHourlyRateRub(explicit, dirs)).toBe(7000);

    const dev: User = { id: 'u2', name: 'B', email: 'b@b.c', avatar: '', role: 'dev_md' };
    expect(getUserHourlyRateRub(dev, dirs)).toBe(4500);

    const tester: User = { id: 'u3', name: 'C', email: 'c@b.c', avatar: '', role: 'Тестировщик' };
    expect(getUserHourlyRateRub(tester, dirs)).toBe(3000);

    const unknown: User = { id: 'u4', name: 'D', email: 'd@b.c', avatar: '', role: 'wizard' };
    // no position match -> directory default (DEV_MD base rate in this fixture)
    expect(getUserHourlyRateRub(unknown, dirs)).toBe(4500);
  });
});

describe('activity multiplier', () => {
  const dirs = [
    mkDir('DICT_ACTIVITY_TYPES', [
      mkRecord('consulting', { rateMultiplier: 1.5 }),
      { ...mkRecord('support', { rateMultiplier: 0 }), isActive: false },
    ]),
  ];

  it('defaults to 1 without category or directories', () => {
    expect(getActivityRateMultiplier()).toBe(1);
    expect(getActivityRateMultiplier(undefined, dirs)).toBe(1);
  });

  it('matches by code case-insensitively', () => {
    expect(getActivityRateMultiplier('Consulting', dirs)).toBe(1.5);
  });

  it('invalid or inactive entries fall back to 1', () => {
    expect(getActivityRateMultiplier('support', dirs)).toBe(1); // inactive
    expect(getActivityRateMultiplier('wizard', dirs)).toBe(1);
  });
});

describe('getEffectiveHourlyRateRub', () => {
  it('multiplies the user base rate by the activity multiplier', () => {
    const dirs = [mkDir('DICT_ACTIVITY_TYPES', [mkRecord('consulting', { rateMultiplier: 1.5 })])];
    const user: User = { id: 'u1', name: 'A', email: 'a@b.c', avatar: '', role: 'x', hourlyRate: 4000 };
    expect(getEffectiveHourlyRateRub(user, 'consulting', dirs)).toBe(6000);
    expect(getEffectiveHourlyRateRub(user, undefined, dirs)).toBe(4000);
  });
});
