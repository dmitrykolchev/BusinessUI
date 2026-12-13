import { describe, expect, it } from 'vitest';
import { ru } from './ru';
import { en } from './en';

type ValueKind = 'object' | 'array' | 'function' | 'string' | 'number' | 'boolean' | 'null' | 'undefined';

function kindOf(value: unknown): ValueKind {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  const t = typeof value;
  if (t === 'object' || t === 'function' || t === 'string' || t === 'number' || t === 'boolean' || t === 'undefined') {
    return t;
  }
  return 'undefined';
}

function compareShapes(ruNode: unknown, enNode: unknown, path: string, errors: string[]): void {
  const ruKind = kindOf(ruNode);
  const enKind = kindOf(enNode);
  const label = path || '<root>';

  if (ruKind !== enKind) {
    errors.push(`${label}: тип значения различается (ru: ${ruKind}, en: ${enKind})`);
    return;
  }

  if (ruKind === 'object') {
    const ruObj = ruNode as Record<string, unknown>;
    const enObj = enNode as Record<string, unknown>;
    for (const key of Object.keys(ruObj)) {
      if (!Object.prototype.hasOwnProperty.call(enObj, key)) {
        errors.push(`${label}.${key}: ключ отсутствует в en`);
      }
    }
    for (const key of Object.keys(enObj)) {
      if (!Object.prototype.hasOwnProperty.call(ruObj, key)) {
        errors.push(`${label}.${key}: лишний ключ в en (отсутствует в ru)`);
      }
    }
    for (const key of Object.keys(ruObj)) {
      if (Object.prototype.hasOwnProperty.call(enObj, key)) {
        compareShapes(ruObj[key], enObj[key], path ? `${path}.${key}` : key, errors);
      }
    }
    return;
  }

  if (ruKind === 'array') {
    const ruArr = ruNode as unknown[];
    const enArr = enNode as unknown[];
    if (ruArr.length !== enArr.length) {
      errors.push(`${label}: длина массива различается (ru: ${ruArr.length}, en: ${enArr.length})`);
    }
    for (let i = 0; i < Math.min(ruArr.length, enArr.length); i++) {
      compareShapes(ruArr[i], enArr[i], `${label}[${i}]`, errors);
    }
    return;
  }

  if (ruKind === 'function') {
    const ruFn = ruNode as (...args: unknown[]) => unknown;
    const enFn = enNode as (...args: unknown[]) => unknown;
    if (ruFn.length !== enFn.length) {
      errors.push(`${label}: сигнатура функции различается (ru: ${ruFn.length} арг., en: ${enFn.length} арг.)`);
    }
    return;
  }

  if (ruKind === 'string' && typeof enNode === 'string' && enNode.trim() === '') {
    errors.push(`${label}: пустая строка в en`);
  }
}

describe('i18n sync (ru ↔ en)', () => {
  it('en mirrors ru: identical key sets, nesting structure and value kinds', () => {
    const errors: string[] = [];
    compareShapes(ru, en, '', errors);

    expect(
      errors,
      `Расхождения структуры ru.ts и en.ts (${errors.length}):\n${errors.map((e) => `  - ${e}`).join('\n')}`,
    ).toEqual([]);
  });

  it('every section in ru exists in en and is non-empty', () => {
    for (const section of Object.keys(ru) as Array<keyof typeof ru>) {
      expect(en, `Раздел «${String(section)}» отсутствует в en`).toHaveProperty(section);
      expect(Object.keys(en[section]).length, `Раздел «${String(section)}» пуст в en`).toBeGreaterThan(0);
    }
  });
});
