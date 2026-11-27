import { store } from '../../state/store';
import { getTranslation } from '../../i18n';
import { ApplicationRole, DirectoryRecord, RbacDomain } from '../../types';

type T = ReturnType<typeof getTranslation>;

/** Domain display order shared by all RBAC tab components. */
export const DOMAIN_ORDER: RbacDomain[] = [
  'workspace',
  'tasks',
  'time_expenses',
  'finance',
  'crm',
  'knowledge',
  'system',
];

export function roleLabel(role: ApplicationRole, t: T): string {
  return t.common.locale.startsWith('en') ? role.nameEn || role.name : role.name;
}

export function roleDesc(role: ApplicationRole, t: T): string {
  return t.common.locale.startsWith('en') ? role.descriptionEn || role.description : role.description;
}

export function dirLabel(code: string, dirCode: 'project_types' | 'project_roles', t: T): string {
  const rec = (store.directories.find((d) => d.id === dirCode)?.records || []).find(
    (r) => r.code === code || r.id === code
  );
  if (!rec) return code;
  return t.common.locale.startsWith('en') ? rec.nameEn || rec.name : rec.name;
}

export function domainLabel(domain: RbacDomain, t: T): string {
  return t.viewTexts.accessControl.domains[domain] || domain;
}

export function nounLabel(noun: string, t: T): string {
  const nouns = t.viewTexts.accessControl.nouns as Record<string, string>;
  return nouns[noun] || noun;
}

export function verbLabel(verb: string, t: T): string {
  const verbs = t.viewTexts.accessControl.verbs as Record<string, string>;
  return verbs[verb] || verb;
}

export function projectTypeRecords(): DirectoryRecord[] {
  return (store.directories.find((d) => d.id === 'project_types')?.records || []).filter(
    (r) => r.isActive
  );
}

export function projectRoleRecords(): DirectoryRecord[] {
  return (store.directories.find((d) => d.id === 'project_roles')?.records || []).filter(
    (r) => r.isActive
  );
}

export async function copyTextToClipboard(text: string, t: T): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    store.addNotification('success', t.viewTexts.accessControl.copiedToastTitle, t.viewTexts.accessControl.copiedToastMsg);
  } catch {
    store.addNotification('info', t.viewTexts.accessControl.copiedToastTitle, t.viewTexts.accessControl.copiedToastMsg);
  }
}
