import { DirectoryDefinition, ExchangeRateEntry, User } from '../types';

export const DEFAULT_CURRENCY_RATES_TO_RUB: Record<string, number> = {
  RUB: 1,
  USD: 96,
  EUR: 104,
  CNY: 13.4,
  GBP: 121.5,
  KZT: 0.19,
  AED: 26.15,
};

export const DEFAULT_CURRENCY_SYMBOLS: Record<string, string> = {
  RUB: '₽',
  USD: '$',
  EUR: '€',
  CNY: '¥',
  GBP: '£',
  KZT: '₸',
  AED: 'د.إ',
};

export const DEFAULT_HOURLY_RATE_RUB = 3200;

function findDirectory(
  directories: DirectoryDefinition[] | undefined,
  id: string,
  code: string
): DirectoryDefinition | undefined {
  if (!directories || directories.length === 0) return undefined;
  return directories.find((d) => d.id === id || d.code === code);
}

/**
 * Resolves the effective exchange rate entry to RUB for a currency on a given date (`YYYY-MM-DD`),
 * picking the most recent historical entry with `effectiveDate <= asOfDate`.
 */
export function findExchangeRateEntryForDate(
  currency: string,
  asOfDate: string | undefined,
  exchangeRates?: ExchangeRateEntry[]
): ExchangeRateEntry | undefined {
  const code = (currency || 'RUB').toUpperCase();
  if (code === 'RUB' || !exchangeRates || exchangeRates.length === 0) return undefined;

  const targetDate = asOfDate ? asOfDate.slice(0, 10) : '';
  const candidates = exchangeRates.filter(
    (e) =>
      e.currency &&
      e.currency.toUpperCase() === code &&
      Number(e.rateToRub) > 0 &&
      (!targetDate || e.effectiveDate <= targetDate)
  );
  if (candidates.length === 0) return undefined;

  candidates.sort((a, b) => {
    if (a.effectiveDate !== b.effectiveDate) {
      return b.effectiveDate.localeCompare(a.effectiveDate);
    }
    const aStamp = a.updatedAt || a.createdAt || '';
    const bStamp = b.updatedAt || b.createdAt || '';
    return bStamp.localeCompare(aStamp);
  });
  return candidates[0];
}

export function resolveHistoricalCurrencyRate(
  currency: string,
  asOfDate: string | undefined,
  exchangeRates?: ExchangeRateEntry[],
  fallbackRate?: number
): number {
  const code = (currency || 'RUB').toUpperCase();
  if (code === 'RUB') return 1;
  const hit = findExchangeRateEntryForDate(code, asOfDate, exchangeRates);
  if (hit && hit.rateToRub > 0) return hit.rateToRub;
  if (fallbackRate && fallbackRate > 0) return fallbackRate;
  return DEFAULT_CURRENCY_RATES_TO_RUB[code] ?? 1;
}

/**
 * Builds a currency-to-RUB FX rate map using DICT_CURRENCIES directory records
 * and optional historical exchange rate entries as of `asOfDate`.
 */
export function buildCurrencyRateMap(
  directories?: DirectoryDefinition[],
  asOfDate?: string,
  exchangeRates?: ExchangeRateEntry[]
): Record<string, number> {
  const map: Record<string, number> = { ...DEFAULT_CURRENCY_RATES_TO_RUB };
  const currDir = findDirectory(directories, 'currencies', 'DICT_CURRENCIES');
  if (currDir) {
    for (const rec of currDir.records) {
      if (!rec.isActive || !rec.code) continue;
      const rawRate = rec.extra?.rateToRub ?? rec.extra?.rate ?? rec.extra?.rubRate;
      const numeric = Number(rawRate);
      if (!Number.isNaN(numeric) && numeric > 0) {
        map[rec.code.toUpperCase()] = numeric;
      }
    }
  }

  if (exchangeRates && exchangeRates.length > 0) {
    const codes = new Set<string>(Object.keys(map));
    for (const entry of exchangeRates) {
      if (entry.currency) codes.add(entry.currency.toUpperCase());
    }
    for (const code of codes) {
      if (code === 'RUB') continue;
      const hit = findExchangeRateEntryForDate(code, asOfDate, exchangeRates);
      if (hit && hit.rateToRub > 0) {
        map[code] = hit.rateToRub;
      }
    }
  }

  return map;
}

/**
 * Builds a currency-code -> display symbol map from DICT_CURRENCIES.
 */
export function buildCurrencySymbolMap(directories?: DirectoryDefinition[]): Record<string, string> {
  const map: Record<string, string> = { ...DEFAULT_CURRENCY_SYMBOLS };
  const currDir = findDirectory(directories, 'currencies', 'DICT_CURRENCIES');
  if (!currDir) return map;

  for (const rec of currDir.records) {
    if (!rec.isActive || !rec.code) continue;
    const sym = rec.extra?.symbol;
    if (typeof sym === 'string' && sym.trim()) {
      map[rec.code.toUpperCase()] = sym.trim();
    }
  }
  return map;
}

export function getCurrencySymbol(
  currency: string = 'RUB',
  directories?: DirectoryDefinition[]
): string {
  const code = (currency || 'RUB').toUpperCase();
  const map = buildCurrencySymbolMap(directories);
  return map[code] || code;
}

export function getCurrencyRateToRub(
  currency: string = 'RUB',
  directories?: DirectoryDefinition[],
  asOfDate?: string,
  exchangeRates?: ExchangeRateEntry[]
): number {
  const code = (currency || 'RUB').toUpperCase();
  const rates = buildCurrencyRateMap(directories, asOfDate, exchangeRates);
  return rates[code] ?? DEFAULT_CURRENCY_RATES_TO_RUB[code] ?? 1;
}

export function convertToRub(
  amount: number,
  currency: string = 'RUB',
  ratesOrDirectories?: Record<string, number> | DirectoryDefinition[],
  asOfDate?: string,
  exchangeRates?: ExchangeRateEntry[]
): number {
  const code = (currency || 'RUB').toUpperCase();
  if (code === 'RUB') return Number(amount) || 0;

  if (Array.isArray(ratesOrDirectories)) {
    const rates = buildCurrencyRateMap(ratesOrDirectories, asOfDate, exchangeRates);
    const rate = rates[code] ?? DEFAULT_CURRENCY_RATES_TO_RUB[code] ?? 1;
    return (Number(amount) || 0) * rate;
  }

  if (asOfDate && exchangeRates && exchangeRates.length > 0) {
    const fallback = ratesOrDirectories?.[code] ?? DEFAULT_CURRENCY_RATES_TO_RUB[code] ?? 1;
    const rate = resolveHistoricalCurrencyRate(code, asOfDate, exchangeRates, fallback);
    return (Number(amount) || 0) * rate;
  }

  const rates = ratesOrDirectories || DEFAULT_CURRENCY_RATES_TO_RUB;
  const rate = rates[code] ?? DEFAULT_CURRENCY_RATES_TO_RUB[code] ?? 1;
  return (Number(amount) || 0) * rate;
}

export function convertCurrency(
  amount: number,
  fromCurrency: string = 'RUB',
  toCurrency: string = 'RUB',
  directories?: DirectoryDefinition[],
  round = false,
  asOfDate?: string,
  exchangeRates?: ExchangeRateEntry[]
): number {
  const val = Number(amount) || 0;
  const fromCode = (fromCurrency || 'RUB').toUpperCase();
  const toCode = (toCurrency || 'RUB').toUpperCase();
  if (fromCode === toCode) return round ? Math.round(val) : val;

  const rates = buildCurrencyRateMap(directories, asOfDate, exchangeRates);
  const fromRate = rates[fromCode] ?? DEFAULT_CURRENCY_RATES_TO_RUB[fromCode] ?? 1;
  const toRate = rates[toCode] ?? DEFAULT_CURRENCY_RATES_TO_RUB[toCode] ?? 1;
  const result = toRate > 0 ? (val * fromRate) / toRate : val * fromRate;
  return round ? Math.round(result) : result;
}

/**
 * Resolves baseline hourly rate in RUB from DICT_POSITIONS (Software Engineer / DEV_MD
 * or average active billable position), falling back to DEFAULT_HOURLY_RATE_RUB.
 */
export function getDefaultHourlyRateRub(directories?: DirectoryDefinition[]): number {
  const posDir = findDirectory(directories, 'positions', 'DICT_POSITIONS');
  if (!posDir) return DEFAULT_HOURLY_RATE_RUB;

  const baseRec = posDir.records.find(
    (r) => r.isActive && r.code.toUpperCase() === 'DEV_MD' && Number(r.extra?.baseRateRub) > 0
  );
  if (baseRec) return Number(baseRec.extra!.baseRateRub);

  const billableRates = posDir.records
    .filter((r) => r.isActive && r.extra?.isBillableRole !== false && Number(r.extra?.baseRateRub) > 0)
    .map((r) => Number(r.extra!.baseRateRub));

  if (billableRates.length > 0) {
    return Math.round(billableRates.reduce((s, v) => s + v, 0) / billableRates.length);
  }
  return DEFAULT_HOURLY_RATE_RUB;
}

/**
 * Resolves an employee's hourly rate in RUB:
 * 1) Explicit user.hourlyRate (> 0),
 * 2) Matching position in DICT_POSITIONS (extra.baseRateRub),
 * 3) Default directory hourly rate.
 */
export function getUserHourlyRateRub(
  user?: User | null,
  directories?: DirectoryDefinition[]
): number {
  if (user && typeof user.hourlyRate === 'number' && user.hourlyRate > 0) {
    return user.hourlyRate;
  }

  if (user?.role) {
    const posDir = findDirectory(directories, 'positions', 'DICT_POSITIONS');
    const roleNorm = user.role.trim().toLowerCase();
    const matched = posDir?.records.find(
      (r) =>
        r.isActive &&
        Number(r.extra?.baseRateRub) > 0 &&
        (r.name.trim().toLowerCase() === roleNorm ||
          (r.nameEn && r.nameEn.trim().toLowerCase() === roleNorm) ||
          r.code.trim().toLowerCase() === roleNorm)
    );
    if (matched) {
      return Number(matched.extra!.baseRateRub);
    }
  }

  return getDefaultHourlyRateRub(directories);
}

/**
 * Resolves activity type rate multiplier from DICT_ACTIVITY_TYPES (defaults to 1).
 */
export function getActivityRateMultiplier(
  category?: string,
  directories?: DirectoryDefinition[]
): number {
  if (!category) return 1;
  const actDir = findDirectory(directories, 'activity_types', 'DICT_ACTIVITY_TYPES');
  if (!actDir) return 1;

  const key = category.trim().toLowerCase();
  const matched = actDir.records.find(
    (r) =>
      r.isActive &&
      (r.code.trim().toLowerCase() === key ||
        r.id.trim().toLowerCase() === key ||
        r.name.trim().toLowerCase() === key ||
        (r.nameEn && r.nameEn.trim().toLowerCase() === key))
  );
  const mult = Number(matched?.extra?.rateMultiplier);
  return !Number.isNaN(mult) && mult > 0 ? mult : 1;
}

export function getEffectiveHourlyRateRub(
  user?: User | null,
  category?: string,
  directories?: DirectoryDefinition[]
): number {
  const base = getUserHourlyRateRub(user, directories);
  const mult = getActivityRateMultiplier(category, directories);
  return Math.round(base * mult);
}


