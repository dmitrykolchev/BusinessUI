import {
  ActiveView,
  ApplicationRole,
  AspNetAuthPermissionsDto,
  AspNetProjectPermissionEntry,
  PermissionCheckTrace,
  PermissionDefinition,
  PermissionKey,
  PermissionScopeSupport,
  Project,
  ProjectRolePolicy,
  RbacDomain,
  RbacPolicyState,
  RbacVerb,
  RecordOwnershipScope,
  User,
} from '../types';

const DEFAULT_TIMESTAMP = '2026-01-15T09:00:00.000Z';

function toPascal(segment: string): string {
  return segment
    .split('_')
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('');
}

function perm(
  domain: RbacDomain,
  noun: string,
  verb: RbacVerb,
  scopeSupport: PermissionScopeSupport = 'both',
  options?: { projectFinance?: boolean; supportsOwnership?: boolean }
): PermissionDefinition {
  const key = `${domain}:${noun}:${verb}`;
  return {
    key,
    domain,
    noun,
    verb,
    scopeSupport,
    supportsOwnership: options?.supportsOwnership || undefined,
    projectFinance: options?.projectFinance || undefined,
    aspNetPolicyName: key,
    aspNetConstant: `Permissions.${toPascal(domain)}.${toPascal(noun)}.${toPascal(verb)}`,
  };
}

/**
 * Canonical catalog of all RBAC permissions formatted as "<domain>:<noun>:<verb>".
 * Maps 1-to-1 to ASP.NET Core [Authorize(Policy = "...")] policies in .NET 10 / .NET 11.
 */
export const PERMISSIONS_CATALOG: PermissionDefinition[] = [
  // 1. Workspace & Portfolio
  perm('workspace', 'dashboard', 'view', 'global'),
  perm('workspace', 'calendar', 'view', 'global'),
  perm('workspace', 'production_calendar', 'view', 'global'),
  perm('workspace', 'production_calendar', 'manage', 'global'),
  perm('workspace', 'analytics', 'view', 'both'),
  perm('workspace', 'project', 'view', 'both'),
  perm('workspace', 'project', 'create', 'global'),
  perm('workspace', 'project', 'edit', 'both'),
  perm('workspace', 'project', 'delete', 'both'),
  perm('workspace', 'project_member', 'manage', 'both'),
  perm('workspace', 'reminder', 'view', 'global', { supportsOwnership: true }),
  perm('workspace', 'reminder', 'create', 'global'),
  perm('workspace', 'reminder', 'edit', 'global', { supportsOwnership: true }),
  perm('workspace', 'reminder', 'delete', 'global', { supportsOwnership: true }),

  // 2. Tasks & Requirements
  perm('tasks', 'task', 'view', 'both'),
  perm('tasks', 'task', 'create', 'both'),
  perm('tasks', 'task', 'edit', 'both', { supportsOwnership: true }),
  perm('tasks', 'task', 'delete', 'both', { supportsOwnership: true }),
  perm('tasks', 'task', 'use_ai', 'both'),
  perm('tasks', 'requirement', 'view', 'both'),
  perm('tasks', 'requirement', 'create', 'both'),
  perm('tasks', 'requirement', 'edit', 'both', { supportsOwnership: true }),
  perm('tasks', 'requirement', 'approve', 'both'),
  perm('tasks', 'requirement', 'delete', 'both', { supportsOwnership: true }),
  perm('tasks', 'requirement', 'use_ai', 'both'),
  perm('tasks', 'sprint', 'view', 'both'),
  perm('tasks', 'sprint', 'create', 'both'),
  perm('tasks', 'sprint', 'edit', 'both'),
  perm('tasks', 'sprint', 'delete', 'both'),
  perm('tasks', 'sprint', 'plan', 'both'),
  perm('tasks', 'sprint', 'close', 'both'),

  // 3. Time & Expenses
  perm('time_expenses', 'time_entry', 'view', 'both', { supportsOwnership: true }),
  perm('time_expenses', 'time_entry', 'create', 'both'),
  perm('time_expenses', 'time_entry', 'edit', 'both', { supportsOwnership: true }),
  perm('time_expenses', 'time_entry', 'approve', 'both'),
  perm('time_expenses', 'time_entry', 'delete', 'both', { supportsOwnership: true }),
  perm('time_expenses', 'expense', 'view', 'both', { supportsOwnership: true }),
  perm('time_expenses', 'expense', 'create', 'both'),
  perm('time_expenses', 'expense', 'edit', 'both', { supportsOwnership: true }),
  perm('time_expenses', 'expense', 'approve', 'both'),
  perm('time_expenses', 'expense', 'delete', 'both', { supportsOwnership: true }),
  perm('time_expenses', 'absence', 'view', 'global', { supportsOwnership: true }),
  perm('time_expenses', 'absence', 'create', 'global', { supportsOwnership: true }),
  perm('time_expenses', 'absence', 'edit', 'global', { supportsOwnership: true }),
  perm('time_expenses', 'absence', 'approve', 'global'),
  perm('time_expenses', 'absence', 'delete', 'global', { supportsOwnership: true }),
  perm('time_expenses', 'timesheet', 'view', 'global', { supportsOwnership: true }),
  perm('time_expenses', 'timesheet', 'edit', 'global', { supportsOwnership: true }),

  // 4. Finance & Billing (Project-linked + Global Financier scope)
  perm('finance', 'contract', 'view', 'both', { projectFinance: true, supportsOwnership: true }),
  perm('finance', 'contract', 'create', 'both', { projectFinance: true }),
  perm('finance', 'contract', 'edit', 'both', { projectFinance: true, supportsOwnership: true }),
  perm('finance', 'contract', 'delete', 'both', { projectFinance: true, supportsOwnership: true }),
  perm('finance', 'calculation', 'view', 'both', { projectFinance: true }),
  perm('finance', 'calculation', 'create', 'both', { projectFinance: true }),
  perm('finance', 'calculation', 'edit', 'both', { projectFinance: true }),
  perm('finance', 'calculation', 'approve', 'both', { projectFinance: true }),
  perm('finance', 'calculation', 'delete', 'both', { projectFinance: true }),
  perm('finance', 'invoice', 'view', 'both', { projectFinance: true }),
  perm('finance', 'invoice', 'create', 'both', { projectFinance: true }),
  perm('finance', 'invoice', 'edit', 'both', { projectFinance: true }),
  perm('finance', 'invoice', 'issue', 'both', { projectFinance: true }),
  perm('finance', 'invoice', 'delete', 'both', { projectFinance: true }),
  perm('finance', 'payment', 'view', 'both', { projectFinance: true }),
  perm('finance', 'payment', 'record_payment', 'both', { projectFinance: true }),
  perm('finance', 'payment', 'delete', 'both', { projectFinance: true }),

  // 5. CRM & Organization
  perm('crm', 'company', 'view', 'global'),
  perm('crm', 'company', 'create', 'global'),
  perm('crm', 'company', 'edit', 'global'),
  perm('crm', 'company', 'delete', 'global'),
  perm('crm', 'counterparty', 'view', 'global'),
  perm('crm', 'counterparty', 'create', 'global'),
  perm('crm', 'counterparty', 'edit', 'global'),
  perm('crm', 'counterparty', 'delete', 'global'),
  perm('crm', 'employee', 'view', 'global'),
  perm('crm', 'employee', 'create', 'global'),
  perm('crm', 'employee', 'edit', 'global'),
  perm('crm', 'employee', 'delete', 'global'),

  // 6. Knowledge, Documents, Blog & Chat
  perm('knowledge', 'document', 'view', 'both'),
  perm('knowledge', 'document', 'create', 'both'),
  perm('knowledge', 'document', 'edit', 'both', { supportsOwnership: true }),
  perm('knowledge', 'document', 'delete', 'both', { supportsOwnership: true }),
  perm('knowledge', 'article', 'view', 'both'),
  perm('knowledge', 'article', 'create', 'both'),
  perm('knowledge', 'article', 'edit', 'both', { supportsOwnership: true }),
  perm('knowledge', 'article', 'approve', 'both'),
  perm('knowledge', 'article', 'delete', 'both', { supportsOwnership: true }),
  perm('knowledge', 'blog', 'view', 'global'),
  perm('knowledge', 'blog', 'create', 'global'),
  perm('knowledge', 'blog', 'edit', 'global', { supportsOwnership: true }),
  perm('knowledge', 'blog', 'delete', 'global', { supportsOwnership: true }),
  perm('knowledge', 'chat', 'view', 'both'),
  perm('knowledge', 'chat', 'create', 'both', { supportsOwnership: true }),
  perm('knowledge', 'chat', 'manage', 'both'),

  // 7. System & Administration
  perm('system', 'directory', 'view', 'global'),
  perm('system', 'directory', 'manage', 'global'),
  perm('system', 'settings', 'view', 'global'),
  perm('system', 'settings', 'manage', 'global'),
  perm('system', 'backup', 'export', 'global'),
  perm('system', 'backup', 'manage', 'global'),
  perm('system', 'rbac', 'view', 'global'),
  perm('system', 'rbac', 'manage', 'global'),
  perm('system', 'devtools', 'view', 'global'),
];

export const ALL_PERMISSION_KEYS: string[] = PERMISSIONS_CATALOG.map((p) => p.key);
export const PROJECT_CAPABLE_PERMISSION_KEYS: string[] = PERMISSIONS_CATALOG.filter(
  (p) => p.scopeSupport === 'project' || p.scopeSupport === 'both'
).map((p) => p.key);
export const OWNERSHIP_CAPABLE_PERMISSION_KEYS: string[] = PERMISSIONS_CATALOG.filter(
  (p) => Boolean(p.supportsOwnership)
).map((p) => p.key);

const PERM_DEF_MAP = new Map<string, PermissionDefinition>(
  PERMISSIONS_CATALOG.map((p) => [p.key, p])
);

export function getPermissionDefinition(key: PermissionKey): PermissionDefinition | undefined {
  return PERM_DEF_MAP.get(key);
}

export function permissionSupportsOwnership(key: PermissionKey): boolean {
  return Boolean(PERM_DEF_MAP.get(key)?.supportsOwnership);
}

function mergeScopes(
  a?: RecordOwnershipScope,
  b?: RecordOwnershipScope
): RecordOwnershipScope {
  if (a === 'any' || b === 'any') return 'any';
  return 'own';
}

export function createDefaultApplicationRoles(): ApplicationRole[] {
  return [
    {
      id: 'role-sys-admin',
      code: 'SYS_ADMIN',
      name: 'Системный администратор',
      nameEn: 'System Administrator',
      description: 'Полный безграничный доступ ко всем доменам, проектам, финансам, справочникам и политике RBAC.',
      descriptionEn: 'Full unrestricted access across all domains, projects, finances, classifiers, and RBAC security policy.',
      isSystem: true,
      isSystemAdmin: true,
      allProjectsScope: true,
      permissions: [...ALL_PERMISSION_KEYS],
      permissionScopes: {},
      createdAt: DEFAULT_TIMESTAMP,
      updatedAt: DEFAULT_TIMESTAMP,
    },
    {
      id: 'role-pmo',
      code: 'PMO_DIRECTOR',
      name: 'Руководитель проектного офиса (PMO)',
      nameEn: 'PMO Director',
      description: 'Управление всеми проектами портфеля, командами, задачами, требованиями, учётом времени/затрат и просмотр контрактов.',
      descriptionEn: 'Portfolio-wide oversight of all projects, staffing, tasks, requirements, time/expenses, and finance visibility.',
      isSystem: true,
      isSystemAdmin: false,
      allProjectsScope: true,
      permissions: [
        'workspace:dashboard:view',
        'workspace:calendar:view',
        'workspace:production_calendar:view',
        'workspace:production_calendar:manage',
        'workspace:analytics:view',
        'workspace:project:view',
        'workspace:project:create',
        'workspace:project:edit',
        'workspace:project_member:manage',
        'workspace:reminder:view',
        'workspace:reminder:create',
        'workspace:reminder:edit',
        'workspace:reminder:delete',
        'tasks:task:view',
        'tasks:task:create',
        'tasks:task:edit',
        'tasks:task:delete',
        'tasks:task:use_ai',
        'tasks:requirement:view',
        'tasks:requirement:create',
        'tasks:requirement:edit',
        'tasks:requirement:approve',
        'tasks:requirement:delete',
        'tasks:requirement:use_ai',
        'tasks:sprint:view',
        'tasks:sprint:create',
        'tasks:sprint:edit',
        'tasks:sprint:delete',
        'tasks:sprint:plan',
        'tasks:sprint:close',
        'time_expenses:time_entry:view',
        'time_expenses:time_entry:create',
        'time_expenses:time_entry:edit',
        'time_expenses:time_entry:approve',
        'time_expenses:expense:view',
        'time_expenses:expense:create',
        'time_expenses:expense:edit',
        'time_expenses:expense:approve',
        'time_expenses:absence:view',
        'time_expenses:absence:create',
        'time_expenses:absence:edit',
        'time_expenses:absence:approve',
        'time_expenses:absence:delete',
        'time_expenses:timesheet:view',
        'time_expenses:timesheet:edit',
        'finance:contract:view',
        'finance:contract:create',
        'finance:calculation:view',
        'finance:calculation:create',
        'finance:calculation:approve',
        'finance:invoice:view',
        'finance:payment:view',
        'crm:company:view',
        'crm:counterparty:view',
        'crm:counterparty:create',
        'crm:counterparty:edit',
        'crm:employee:view',
        'knowledge:document:view',
        'knowledge:document:create',
        'knowledge:document:edit',
        'knowledge:article:view',
        'knowledge:article:create',
        'knowledge:article:edit',
        'knowledge:article:approve',
        'knowledge:blog:view',
        'knowledge:blog:create',
        'knowledge:blog:edit',
        'knowledge:blog:delete',
        'knowledge:chat:view',
        'knowledge:chat:create',
        'knowledge:chat:manage',
        'system:directory:view',
        'system:settings:view',
      ],
      permissionScopes: {
        'workspace:reminder:edit': 'own',
        'workspace:reminder:delete': 'own',
        'knowledge:blog:edit': 'own',
        'knowledge:blog:delete': 'own',
      },
      createdAt: DEFAULT_TIMESTAMP,
      updatedAt: DEFAULT_TIMESTAMP,
    },
    {
      id: 'role-financier',
      code: 'FINANCIER',
      name: 'Финансовый контролёр / Бухгалтер',
      nameEn: 'Financial Controller',
      description: 'Сквозной доступ ко всем договорам, калькуляциям, счетам, платежам и аналитике всех проектов независимо от участия.',
      descriptionEn: 'Cross-portfolio access to all contracts, calculations, invoices, payments, and analytics regardless of project membership.',
      isSystem: true,
      isSystemAdmin: false,
      allProjectsScope: true,
      permissions: [
        'workspace:dashboard:view',
        'workspace:calendar:view',
        'workspace:production_calendar:view',
        'workspace:analytics:view',
        'workspace:project:view',
        'workspace:reminder:view',
        'workspace:reminder:create',
        'workspace:reminder:edit',
        'workspace:reminder:delete',
        'time_expenses:time_entry:view',
        'time_expenses:time_entry:approve',
        'time_expenses:expense:view',
        'time_expenses:expense:approve',
        'time_expenses:absence:view',
        'time_expenses:timesheet:view',
        'finance:contract:view',
        'finance:contract:create',
        'finance:contract:edit',
        'finance:contract:delete',
        'finance:calculation:view',
        'finance:calculation:create',
        'finance:calculation:edit',
        'finance:calculation:approve',
        'finance:calculation:delete',
        'finance:invoice:view',
        'finance:invoice:create',
        'finance:invoice:edit',
        'finance:invoice:issue',
        'finance:invoice:delete',
        'finance:payment:view',
        'finance:payment:record_payment',
        'finance:payment:delete',
        'crm:company:view',
        'crm:company:create',
        'crm:company:edit',
        'crm:counterparty:view',
        'crm:counterparty:create',
        'crm:counterparty:edit',
        'crm:employee:view',
        'knowledge:document:view',
        'knowledge:document:create',
        'knowledge:document:edit',
        'knowledge:article:view',
        'knowledge:blog:view',
        'knowledge:blog:create',
        'knowledge:blog:edit',
        'system:directory:view',
        'system:backup:export',
      ],
      permissionScopes: {
        'workspace:reminder:edit': 'own',
        'workspace:reminder:delete': 'own',
        'knowledge:blog:edit': 'own',
      },
      createdAt: DEFAULT_TIMESTAMP,
      updatedAt: DEFAULT_TIMESTAMP,
    },
    {
      id: 'role-employee',
      code: 'EMPLOYEE',
      name: 'Сотрудник (Базовая роль)',
      nameEn: 'Employee (Standard)',
      description: 'Личный доступ: собственные напоминания и статьи блога; права в проектах зависят от проектных ролей и принадлежности записей.',
      descriptionEn: 'Personal access to own reminders and blog posts; project rights follow assigned Project Roles and record ownership.',
      isSystem: true,
      isSystemAdmin: false,
      allProjectsScope: false,
      permissions: [
        'workspace:dashboard:view',
        'workspace:calendar:view',
        'workspace:production_calendar:view',
        'workspace:analytics:view',
        'workspace:project:view',
        'workspace:reminder:view',
        'workspace:reminder:create',
        'workspace:reminder:edit',
        'workspace:reminder:delete',
        'crm:company:view',
        'crm:counterparty:view',
        'crm:employee:view',
        'time_expenses:absence:view',
        'time_expenses:absence:create',
        'time_expenses:absence:edit',
        'time_expenses:absence:delete',
        'time_expenses:timesheet:view',
        'time_expenses:timesheet:edit',
        'knowledge:article:view',
        'knowledge:article:create',
        'knowledge:article:edit',
        'knowledge:blog:view',
        'knowledge:blog:create',
        'knowledge:blog:edit',
        'knowledge:blog:delete',
        'system:directory:view',
      ],
      permissionScopes: {
        'workspace:reminder:view': 'own',
        'workspace:reminder:edit': 'own',
        'workspace:reminder:delete': 'own',
        'time_expenses:absence:view': 'own',
        'time_expenses:absence:create': 'own',
        'time_expenses:absence:edit': 'own',
        'time_expenses:absence:delete': 'own',
        'time_expenses:timesheet:view': 'own',
        'time_expenses:timesheet:edit': 'own',
        'knowledge:article:edit': 'own',
        'knowledge:blog:edit': 'own',
        'knowledge:blog:delete': 'own',
      },
      createdAt: DEFAULT_TIMESTAMP,
      updatedAt: DEFAULT_TIMESTAMP,
    },
    {
      id: 'role-viewer',
      code: 'OBSERVER',
      name: 'Наблюдатель / Аудитор (Только чтение)',
      nameEn: 'Observer / Read-Only Auditor',
      description: 'Просмотр всех разделов, отчётов, задач и финансов без права создания, изменения или удаления записей.',
      descriptionEn: 'Read-only visibility across portfolio views, tasks, documents, and finances with zero write operations.',
      isSystem: true,
      isSystemAdmin: false,
      allProjectsScope: true,
      permissions: [
        'workspace:dashboard:view',
        'workspace:calendar:view',
        'workspace:production_calendar:view',
        'workspace:analytics:view',
        'workspace:project:view',
        'workspace:reminder:view',
        'tasks:task:view',
        'tasks:requirement:view',
        'tasks:sprint:view',
        'time_expenses:time_entry:view',
        'time_expenses:expense:view',
        'time_expenses:absence:view',
        'time_expenses:timesheet:view',
        'finance:contract:view',
        'finance:calculation:view',
        'finance:invoice:view',
        'finance:payment:view',
        'crm:company:view',
        'crm:counterparty:view',
        'crm:employee:view',
        'knowledge:document:view',
        'knowledge:article:view',
        'knowledge:blog:view',
        'knowledge:chat:view',
        'system:directory:view',
        'system:rbac:view',
      ],
      permissionScopes: {},
      createdAt: DEFAULT_TIMESTAMP,
      updatedAt: DEFAULT_TIMESTAMP,
    },
  ];
}

const DELIVERY_CORE_READ = [
  'workspace:project:view',
  'workspace:analytics:view',
  'tasks:task:view',
  'tasks:requirement:view',
  'tasks:sprint:view',
  'time_expenses:time_entry:view',
  'time_expenses:time_entry:create',
  'time_expenses:time_entry:edit',
  'knowledge:document:view',
  'knowledge:article:view',
  'knowledge:chat:view',
  'knowledge:chat:create',
];

const DELIVERY_CONTRIBUTOR = [
  ...DELIVERY_CORE_READ,
  'tasks:task:create',
  'tasks:task:edit',
  'tasks:task:use_ai',
  'time_expenses:time_entry:delete',
  'time_expenses:expense:view',
  'time_expenses:expense:create',
  'time_expenses:expense:edit',
  'time_expenses:expense:delete',
  'knowledge:document:create',
  'knowledge:document:edit',
  'knowledge:article:create',
  'knowledge:article:edit',
];

const CONTRIBUTOR_OWN_SCOPES: Record<string, RecordOwnershipScope> = {
  'tasks:task:edit': 'own',
  'time_expenses:time_entry:edit': 'own',
  'time_expenses:time_entry:delete': 'own',
  'time_expenses:expense:edit': 'own',
  'time_expenses:expense:delete': 'own',
  'knowledge:document:edit': 'own',
  'knowledge:article:edit': 'own',
  'knowledge:chat:create': 'own',
};

const LEAD_PERMISSIONS = [
  ...DELIVERY_CONTRIBUTOR,
  'tasks:task:delete',
  'tasks:requirement:create',
  'tasks:requirement:edit',
  'tasks:requirement:approve',
  'tasks:requirement:use_ai',
  'tasks:sprint:create',
  'tasks:sprint:edit',
  'tasks:sprint:plan',
  'time_expenses:time_entry:approve',
  'knowledge:article:approve',
  'knowledge:chat:manage',
];

const LEAD_SCOPES: Record<string, RecordOwnershipScope> = {
  'time_expenses:time_entry:edit': 'own',
  'time_expenses:time_entry:delete': 'own',
  'time_expenses:expense:edit': 'own',
  'time_expenses:expense:delete': 'own',
  'tasks:task:delete': 'own',
  'knowledge:chat:create': 'own',
};

const PM_BASE_PERMISSIONS = [
  ...LEAD_PERMISSIONS,
  'workspace:project:edit',
  'workspace:project_member:manage',
  'tasks:requirement:delete',
  'tasks:sprint:delete',
  'tasks:sprint:close',
  'time_expenses:expense:approve',
  'knowledge:document:delete',
  'knowledge:article:delete',
];

const PROJECT_FINANCE_CREATE_EDIT = [
  'finance:contract:view',
  'finance:contract:create',
  'finance:contract:edit',
  'finance:calculation:view',
  'finance:calculation:create',
  'finance:calculation:edit',
  'finance:calculation:approve',
  'finance:invoice:view',
  'finance:invoice:create',
  'finance:invoice:edit',
  'finance:invoice:issue',
  'finance:payment:view',
  'finance:payment:record_payment',
];

export const DEFAULT_PROJECT_TYPE_CODES = [
  'commercial',
  'internal',
  'rnd',
  'support',
  'construction',
  'marketing',
  'consulting',
];

export const DEFAULT_ROLES_BY_PROJECT_TYPE: Record<string, string[]> = {
  commercial: ['pm', 'tech_lead', 'architect', 'developer', 'designer', 'qa', 'analyst', 'devops'],
  internal: ['pm', 'tech_lead', 'developer', 'designer', 'qa', 'devops'],
  rnd: ['pm', 'tech_lead', 'architect', 'developer', 'analyst'],
  support: ['pm', 'tech_lead', 'developer', 'qa', 'devops'],
  construction: ['project_director', 'chief_engineer', 'site_supervisor', 'estimator', 'safety_engineer', 'procurement_lead'],
  marketing: ['producer', 'creative_director', 'account_manager', 'copywriter', 'media_buyer', 'event_coordinator'],
  consulting: ['engagement_partner', 'senior_consultant', 'auditor', 'legal_counsel', 'analyst'],
};

export const DEFAULT_PROJECT_ROLE_CODES = [
  'pm',
  'tech_lead',
  'architect',
  'developer',
  'designer',
  'qa',
  'analyst',
  'devops',
];

export type ProjectRoleTemplateKind = 'manager' | 'lead' | 'specialist' | 'viewer';

export function buildProjectRoleTemplateData(
  projectType: string,
  template: ProjectRoleTemplateKind
): { permissions: PermissionKey[]; permissionScopes: Record<string, RecordOwnershipScope> } {
  const isCommercialStyle =
    projectType === 'commercial' ||
    projectType === 'support' ||
    projectType === 'construction' ||
    projectType === 'marketing' ||
    projectType === 'consulting';

  switch (template) {
    case 'manager':
      return {
        permissions: isCommercialStyle
          ? [...PM_BASE_PERMISSIONS, ...PROJECT_FINANCE_CREATE_EDIT]
          : [
              ...PM_BASE_PERMISSIONS,
              'finance:contract:view',
              'finance:calculation:view',
              'finance:calculation:create',
              'finance:invoice:view',
              'finance:payment:view',
            ],
        permissionScopes: {},
      };
    case 'lead':
      return {
        permissions: isCommercialStyle
          ? [...LEAD_PERMISSIONS, 'finance:contract:view', 'finance:calculation:view']
          : [...LEAD_PERMISSIONS],
        permissionScopes: { ...LEAD_SCOPES },
      };
    case 'specialist':
      return {
        permissions: [...DELIVERY_CONTRIBUTOR],
        permissionScopes: { ...CONTRIBUTOR_OWN_SCOPES },
      };
    case 'viewer':
    default:
      return {
        permissions: [
          'workspace:project:view',
          'workspace:analytics:view',
          'tasks:task:view',
          'tasks:requirement:view',
          'tasks:sprint:view',
          'time_expenses:time_entry:view',
          'knowledge:document:view',
          'knowledge:article:view',
          'knowledge:chat:view',
        ],
        permissionScopes: {},
      };
  }
}

export function buildProjectRolePolicyDataForType(
  projectType: string,
  projectRole: string
): { permissions: PermissionKey[]; permissionScopes: Record<string, RecordOwnershipScope> } {
  const isCommercialOrSupport = projectType === 'commercial' || projectType === 'support';
  const isRnd = projectType === 'rnd';
  const isInternal = projectType === 'internal';

  switch (projectRole) {
    // --- Managers / Directors / Partners ---
    case 'pm':
    case 'project_director':
    case 'producer':
    case 'engagement_partner':
      return buildProjectRoleTemplateData(projectType, 'manager');

    // --- Technical / Functional Leads ---
    case 'tech_lead':
    case 'chief_engineer':
    case 'creative_director':
      return isCommercialOrSupport || projectType === 'construction' || projectType === 'marketing'
        ? {
            permissions: [...LEAD_PERMISSIONS, 'finance:contract:view', 'finance:calculation:view'],
            permissionScopes: { ...LEAD_SCOPES },
          }
        : isRnd
        ? {
            permissions: [
              ...LEAD_PERMISSIONS,
              'workspace:project:edit',
              'time_expenses:expense:approve',
              'finance:calculation:view',
            ],
            permissionScopes: { ...LEAD_SCOPES },
          }
        : {
            permissions: [...LEAD_PERMISSIONS],
            permissionScopes: { ...LEAD_SCOPES },
          };

    case 'architect':
      return {
        permissions: [
          ...LEAD_PERMISSIONS,
          ...(isCommercialOrSupport ? ['finance:contract:view'] : []),
        ],
        permissionScopes: { ...LEAD_SCOPES },
      };

    case 'senior_consultant':
      return {
        permissions: [
          ...LEAD_PERMISSIONS,
          'finance:contract:view',
          'finance:calculation:view',
        ],
        permissionScopes: { ...LEAD_SCOPES },
      };

    // --- Commercial / Cost / Legal Specialists ---
    case 'estimator':
    case 'account_manager':
      return {
        permissions: [
          ...DELIVERY_CONTRIBUTOR,
          'tasks:requirement:create',
          'tasks:requirement:edit',
          'time_expenses:expense:approve',
          'finance:contract:view',
          'finance:contract:edit',
          'finance:calculation:view',
          'finance:calculation:create',
          'finance:calculation:edit',
          'finance:invoice:view',
          'finance:payment:view',
        ],
        permissionScopes: {
          ...CONTRIBUTOR_OWN_SCOPES,
          'finance:contract:edit': 'own',
          'knowledge:document:edit': 'any',
        },
      };

    case 'legal_counsel':
      return {
        permissions: [
          ...DELIVERY_CORE_READ,
          'knowledge:document:create',
          'knowledge:document:edit',
          'tasks:requirement:approve',
          'finance:contract:view',
          'finance:contract:create',
          'finance:contract:edit',
          'finance:calculation:view',
          'finance:invoice:view',
        ],
        permissionScopes: {
          ...CONTRIBUTOR_OWN_SCOPES,
          'finance:contract:edit': 'any',
          'knowledge:document:edit': 'any',
        },
      };

    case 'procurement_lead':
      return {
        permissions: [
          ...DELIVERY_CONTRIBUTOR,
          'time_expenses:expense:approve',
          'finance:contract:view',
          'finance:payment:view',
        ],
        permissionScopes: {
          ...CONTRIBUTOR_OWN_SCOPES,
          'time_expenses:expense:edit': 'any',
        },
      };

    case 'analyst':
      return {
        permissions: [
          ...DELIVERY_CONTRIBUTOR,
          'tasks:requirement:create',
          'tasks:requirement:edit',
          'tasks:requirement:use_ai',
          ...(isCommercialOrSupport || projectType === 'consulting'
            ? ['finance:contract:view', 'finance:calculation:view', 'finance:calculation:create', 'finance:invoice:view']
            : []),
        ],
        permissionScopes: {
          ...CONTRIBUTOR_OWN_SCOPES,
          'knowledge:document:edit': 'any',
        },
      };

    // --- Quality / Safety / Compliance ---
    case 'qa':
    case 'safety_engineer':
    case 'auditor':
      return {
        permissions: [
          ...DELIVERY_CONTRIBUTOR,
          'tasks:requirement:approve',
          'knowledge:article:approve',
        ],
        permissionScopes: { ...CONTRIBUTOR_OWN_SCOPES },
      };

    // --- Delivery Specialists (IT & Non-IT) ---
    case 'developer':
    case 'designer':
    case 'site_supervisor':
    case 'copywriter':
    case 'media_buyer':
    case 'event_coordinator':
      return {
        permissions:
          isInternal || isRnd
            ? [...DELIVERY_CONTRIBUTOR, 'tasks:requirement:create', 'tasks:requirement:edit']
            : [...DELIVERY_CONTRIBUTOR],
        permissionScopes: { ...CONTRIBUTOR_OWN_SCOPES },
      };

    case 'devops':
      return {
        permissions: [
          ...DELIVERY_CONTRIBUTOR,
          ...(projectType === 'support' ? ['tasks:requirement:edit', 'knowledge:article:approve'] : []),
        ],
        permissionScopes: {
          ...CONTRIBUTOR_OWN_SCOPES,
          'time_expenses:expense:edit': 'any',
        },
      };

    default:
      return buildProjectRoleTemplateData(projectType, 'specialist');
  }
}

export function buildProjectRolePermissionsForType(
  projectType: string,
  projectRole: string
): PermissionKey[] {
  return buildProjectRolePolicyDataForType(projectType, projectRole).permissions;
}

export function createDefaultProjectRolePolicies(
  projectTypes: string[] = DEFAULT_PROJECT_TYPE_CODES,
  explicitRoles?: string[]
): ProjectRolePolicy[] {
  const policies: ProjectRolePolicy[] = [];
  for (const pt of projectTypes) {
    const rolesForType = explicitRoles || DEFAULT_ROLES_BY_PROJECT_TYPE[pt] || ['pm', 'developer'];
    for (const pr of rolesForType) {
      const built = buildProjectRolePolicyDataForType(pt, pr);
      policies.push({
        id: `prp-${pt}-${pr}`,
        projectType: pt,
        projectRole: pr,
        permissions: built.permissions,
        permissionScopes: built.permissionScopes,
        updatedAt: DEFAULT_TIMESTAMP,
      });
    }
  }
  return policies;
}

export function createDefaultRbacPolicyState(
  projectTypes: string[] = DEFAULT_PROJECT_TYPE_CODES,
  explicitRoles?: string[]
): RbacPolicyState {
  return {
    schemaVersion: 2,
    applicationRoles: createDefaultApplicationRoles(),
    projectRolePolicies: createDefaultProjectRolePolicies(projectTypes, explicitRoles),
    updatedAt: DEFAULT_TIMESTAMP,
  };
}

export interface RbacEvaluationContext {
  user?: User | null;
  policy: RbacPolicyState;
  projects: Project[];
}

export function getUserApplicationRoles(
  user: User | null | undefined,
  policy: RbacPolicyState
): ApplicationRole[] {
  if (!user) return [];
  const ids = user.appRoleIds && user.appRoleIds.length > 0 ? user.appRoleIds : ['role-employee'];
  const idSet = new Set(ids);
  const matched = policy.applicationRoles.filter((r) => idSet.has(r.id));
  if (matched.length > 0) return matched;
  const fallback = policy.applicationRoles.find((r) => r.id === 'role-employee');
  return fallback ? [fallback] : [];
}

export function isUserSystemAdmin(user: User | null | undefined, policy: RbacPolicyState): boolean {
  const roles = getUserApplicationRoles(user, policy);
  return roles.some((r) => Boolean(r.isSystemAdmin));
}

export function getUserProjectRoles(project: Project | undefined, userId?: string): string[] {
  if (!project || !userId || !Array.isArray(project.members)) return [];
  const set = new Set<string>();
  for (const m of project.members) {
    if (m.userId === userId && m.role) {
      set.add(m.role);
    }
  }
  return Array.from(set);
}

/**
 * Returns the unique list of project role codes configured for a specific project type.
 */
export function getProjectRolesForType(
  policy: RbacPolicyState,
  projectType: string = 'commercial'
): string[] {
  const configured = policy.projectRolePolicies
    .filter((p) => p.projectType === projectType)
    .map((p) => p.projectRole);
  if (configured.length > 0) {
    return Array.from(new Set(configured));
  }
  return DEFAULT_ROLES_BY_PROJECT_TYPE[projectType] || ['pm', 'developer'];
}

export function getProjectRolePolicyEntry(
  policy: RbacPolicyState,
  projectType: string,
  projectRole: string
): ProjectRolePolicy | undefined {
  return policy.projectRolePolicies.find(
    (p) => p.projectType === projectType && p.projectRole === projectRole
  );
}

export function getProjectRolePolicyPermissions(
  policy: RbacPolicyState,
  projectType: string,
  projectRole: string
): string[] {
  return getProjectRolePolicyEntry(policy, projectType, projectRole)?.permissions || [];
}

export function getEffectiveRoleScope(
  permission: PermissionKey,
  permissionScopes?: Record<string, RecordOwnershipScope>
): RecordOwnershipScope {
  if (!permissionSupportsOwnership(permission)) return 'any';
  return permissionScopes?.[permission] === 'own' ? 'own' : 'any';
}

/**
 * Core permission decision engine (stateless, mirrors ASP.NET Core IAuthorizationHandler).
 * Features:
 * - Option 1.A (Union + Project Isolation) + Option 4 (OR sum across multiple ProjectRoles).
 * - Per-permission RecordOwnershipScope ('any' vs 'own'): users with 'own' scope may act ONLY on records they own.
 * - Per-projectType unique ProjectRole sets.
 */
export function evaluatePermission(
  ctx: RbacEvaluationContext,
  permission: PermissionKey,
  options?: { projectId?: string; ownerId?: string; isOwner?: boolean }
): PermissionCheckTrace {
  const user = ctx.user;
  const projectId = options?.projectId || undefined;
  const project = projectId ? ctx.projects.find((p) => p.id === projectId) : undefined;
  const projectType = project ? project.projectType || 'commercial' : undefined;

  if (!user) {
    return {
      permission,
      projectId,
      projectType,
      allowed: false,
      reason: 'denied',
      matchedAppRoles: [],
      matchedProjectRoles: [],
    };
  }

  const supportsOwn = permissionSupportsOwnership(permission);
  const hasOwnerContext =
    supportsOwn && (options?.ownerId !== undefined || options?.isOwner !== undefined);
  const isRecordOwner = Boolean(
    options?.isOwner || (options?.ownerId && options.ownerId === user.id)
  );

  const appRoles = getUserApplicationRoles(user, ctx.policy);
  if (appRoles.some((r) => Boolean(r.isSystemAdmin))) {
    return {
      permission,
      projectId,
      projectType,
      allowed: true,
      reason: 'system_admin',
      grantedScope: 'any',
      ownerMatched: hasOwnerContext ? isRecordOwner : undefined,
      matchedAppRoles: appRoles.filter((r) => r.isSystemAdmin).map((r) => r.code),
      matchedProjectRoles: project ? getUserProjectRoles(project, user.id) : [],
    };
  }

  const checkRoleGrants = (
    roles: Array<{ code: string; scope: RecordOwnershipScope }>
  ): { allowed: boolean; codes: string[]; bestScope?: RecordOwnershipScope; rejectedNotOwner: boolean } => {
    if (roles.length === 0) {
      return { allowed: false, codes: [], rejectedNotOwner: false };
    }
    let bestScope: RecordOwnershipScope = 'own';
    const allowedCodes: string[] = [];

    for (const entry of roles) {
      bestScope = mergeScopes(bestScope, entry.scope);
      if (!hasOwnerContext || entry.scope === 'any' || (entry.scope === 'own' && isRecordOwner)) {
        allowedCodes.push(entry.code);
      }
    }

    if (allowedCodes.length > 0) {
      return { allowed: true, codes: allowedCodes, bestScope, rejectedNotOwner: false };
    }
    return { allowed: false, codes: [], bestScope, rejectedNotOwner: true };
  };

  const matchingAppEntries = appRoles
    .filter((r) => r.permissions.includes(permission))
    .map((r) => ({
      role: r,
      code: r.code,
      scope: getEffectiveRoleScope(permission, r.permissionScopes),
    }));

  const matchingGlobalEntries = matchingAppEntries.filter((e) => e.role.allProjectsScope);

  // 1. Global (non-project) evaluation
  if (!projectId) {
    const res = checkRoleGrants(matchingAppEntries);
    if (res.allowed) {
      const onlyOwn = res.bestScope === 'own';
      return {
        permission,
        allowed: true,
        reason: onlyOwn && hasOwnerContext ? 'own_record' : 'app_role_global_scope',
        grantedScope: res.bestScope,
        ownerMatched: hasOwnerContext ? isRecordOwner : undefined,
        matchedAppRoles: res.codes,
        matchedProjectRoles: [],
      };
    }
    return {
      permission,
      allowed: false,
      reason: res.rejectedNotOwner ? 'denied_not_owner' : 'denied',
      grantedScope: res.bestScope,
      ownerMatched: hasOwnerContext ? isRecordOwner : undefined,
      matchedAppRoles: [],
      matchedProjectRoles: [],
    };
  }

  // 2. Project-scoped evaluation: Global allProjectsScope AppRoles
  const globalRes = checkRoleGrants(matchingGlobalEntries);
  if (globalRes.allowed) {
    const onlyOwn = globalRes.bestScope === 'own';
    return {
      permission,
      projectId,
      projectType,
      allowed: true,
      reason: onlyOwn && hasOwnerContext ? 'own_record' : 'app_role_global_scope',
      grantedScope: globalRes.bestScope,
      ownerMatched: hasOwnerContext ? isRecordOwner : undefined,
      matchedAppRoles: globalRes.codes,
      matchedProjectRoles: project ? getUserProjectRoles(project, user.id) : [],
    };
  }

  if (!project) {
    return {
      permission,
      projectId,
      allowed: false,
      reason: globalRes.rejectedNotOwner ? 'denied_not_owner' : 'denied',
      grantedScope: globalRes.bestScope,
      ownerMatched: hasOwnerContext ? isRecordOwner : undefined,
      matchedAppRoles: [],
      matchedProjectRoles: [],
    };
  }

  const memberRoles = getUserProjectRoles(project, user.id);
  if (memberRoles.length === 0) {
    return {
      permission,
      projectId,
      projectType,
      allowed: false,
      reason: globalRes.rejectedNotOwner ? 'denied_not_owner' : 'denied',
      grantedScope: globalRes.bestScope,
      ownerMatched: hasOwnerContext ? isRecordOwner : undefined,
      matchedAppRoles: [],
      matchedProjectRoles: [],
    };
  }

  // 3. Member of project: combine AppRoles + all ProjectRoles in this projectType via logical OR
  const effectiveType = project.projectType || 'commercial';
  const memberAppRes = checkRoleGrants(matchingAppEntries);

  const matchingProjEntries = memberRoles
    .map((roleCode) => {
      const policy = getProjectRolePolicyEntry(ctx.policy, effectiveType, roleCode);
      if (!policy || !policy.permissions.includes(permission)) return null;
      return {
        code: roleCode,
        scope: getEffectiveRoleScope(permission, policy.permissionScopes),
      };
    })
    .filter((x): x is { code: string; scope: RecordOwnershipScope } => Boolean(x));

  const projRes = checkRoleGrants(matchingProjEntries);

  if (memberAppRes.allowed || projRes.allowed) {
    const combinedScope: RecordOwnershipScope =
      (memberAppRes.allowed && memberAppRes.bestScope === 'any') ||
      (projRes.allowed && projRes.bestScope === 'any')
        ? 'any'
        : 'own';
    return {
      permission,
      projectId,
      projectType: effectiveType,
      allowed: true,
      reason:
        combinedScope === 'own' && hasOwnerContext
          ? 'own_record'
          : memberAppRes.allowed
          ? 'app_role_member'
          : 'project_role',
      grantedScope: combinedScope,
      ownerMatched: hasOwnerContext ? isRecordOwner : undefined,
      matchedAppRoles: memberAppRes.codes,
      matchedProjectRoles: projRes.codes,
    };
  }

  const deniedByOwnership =
    globalRes.rejectedNotOwner || memberAppRes.rejectedNotOwner || projRes.rejectedNotOwner;

  return {
    permission,
    projectId,
    projectType: effectiveType,
    allowed: false,
    reason: deniedByOwnership ? 'denied_not_owner' : 'denied',
    grantedScope: deniedByOwnership ? 'own' : undefined,
    ownerMatched: hasOwnerContext ? isRecordOwner : undefined,
    matchedAppRoles: [],
    matchedProjectRoles: [],
  };
}

export function canInAnyProject(ctx: RbacEvaluationContext, permission: PermissionKey): boolean {
  const user = ctx.user;
  if (!user) return false;
  const appRoles = getUserApplicationRoles(user, ctx.policy);
  if (appRoles.some((r) => Boolean(r.isSystemAdmin) || (r.allProjectsScope && r.permissions.includes(permission)))) {
    return true;
  }
  for (const project of ctx.projects) {
    const trace = evaluatePermission(ctx, permission, { projectId: project.id });
    if (trace.allowed) return true;
  }
  return false;
}

export function canAccessProjectRecord(ctx: RbacEvaluationContext, projectId: string): boolean {
  const user = ctx.user;
  if (!user) return false;
  const appRoles = getUserApplicationRoles(user, ctx.policy);
  if (appRoles.some((r) => Boolean(r.isSystemAdmin))) return true;
  if (appRoles.some((r) => r.allProjectsScope && r.permissions.includes('workspace:project:view'))) {
    return true;
  }
  const project = ctx.projects.find((p) => p.id === projectId);
  if (!project) return false;
  const memberRoles = getUserProjectRoles(project, user.id);
  if (memberRoles.length === 0) return false;
  if (appRoles.some((r) => r.permissions.includes('workspace:project:view'))) return true;
  const effectiveType = project.projectType || 'commercial';
  return memberRoles.some((rc) =>
    getProjectRolePolicyPermissions(ctx.policy, effectiveType, rc).includes('workspace:project:view')
  );
}

/**
 * Maps every ActiveView to an RBAC visibility rule for sidebar, header, command palette & route guards.
 */
export function canViewNavTarget(ctx: RbacEvaluationContext, view: ActiveView): boolean {
  switch (view) {
    case 'profile-settings':
    case 'dashboard':
      return true;
    case 'projects':
    case 'project-detail':
      return canInAnyProject(ctx, 'workspace:project:view');
    case 'requirements':
    case 'requirement-detail':
      return canInAnyProject(ctx, 'tasks:requirement:view');
    case 'kanban':
    case 'gantt':
    case 'grid':
    case 'task-detail':
      return canInAnyProject(ctx, 'tasks:task:view');
    case 'calendar':
      return evaluatePermission(ctx, 'workspace:calendar:view').allowed;
    case 'analytics':
      return canInAnyProject(ctx, 'workspace:analytics:view');
    case 'time-tracking':
    case 'timeentry-detail':
      return canInAnyProject(ctx, 'time_expenses:time_entry:view');
    case 'expenses':
    case 'expense-detail':
      return canInAnyProject(ctx, 'time_expenses:expense:view');
    case 'project-chat':
      return canInAnyProject(ctx, 'knowledge:chat:view');
    case 'knowledge-base':
      return canInAnyProject(ctx, 'knowledge:article:view');
    case 'blog':
      return evaluatePermission(ctx, 'knowledge:blog:view').allowed;
    case 'documents':
      return canInAnyProject(ctx, 'knowledge:document:view');
    case 'reminders':
    case 'reminder-detail':
      return evaluatePermission(ctx, 'workspace:reminder:view').allowed;
    case 'companies':
    case 'company-detail':
      return evaluatePermission(ctx, 'crm:company:view').allowed;
    case 'counterparties':
    case 'counterparty-detail':
    case 'contacts':
      return evaluatePermission(ctx, 'crm:counterparty:view').allowed;
    case 'employees':
    case 'employee-detail':
      return evaluatePermission(ctx, 'crm:employee:view').allowed;
    case 'contracts':
    case 'contract-detail':
      return canInAnyProject(ctx, 'finance:contract:view');
    case 'calculations':
    case 'calculation-detail':
      return canInAnyProject(ctx, 'finance:calculation:view');
    case 'invoices':
    case 'invoice-detail':
      return canInAnyProject(ctx, 'finance:invoice:view');
    case 'payments':
    case 'payment-detail':
      return canInAnyProject(ctx, 'finance:payment:view');
    case 'directories':
      return evaluatePermission(ctx, 'system:directory:view').allowed;
    case 'settings':
      return evaluatePermission(ctx, 'system:settings:view').allowed;
    case 'access-control':
      return evaluatePermission(ctx, 'system:rbac:view').allowed;
    case 'storybook':
    case 'design-tokens':
    case 'material-icons':
      return evaluatePermission(ctx, 'system:devtools:view').allowed;
    default:
      return false;
  }
}

/**
 * Generates an ASP.NET Core Web API (.NET 10 / .NET 11) compatible permissions snapshot DTO.
 * Includes effective ownership scopes ('own' | 'any') per permission for IAuthorizationHandler<PermissionRequirement, IOwnedResource>.
 */
export function buildAspNetAuthPermissionsDto(
  ctx: RbacEvaluationContext
): AspNetAuthPermissionsDto {
  const user = ctx.user;
  if (!user) {
    return {
      schemaVersion: ctx.policy.schemaVersion,
      targetFramework: 'net10.0',
      userId: '',
      email: '',
      displayName: '',
      isSystemAdmin: false,
      allProjectsScope: false,
      appRoleCodes: [],
      globalPermissions: [],
      globalOwnershipScopes: {},
      projectRolesByProjectId: {},
      effectiveProjectPermissions: {},
    };
  }

  const appRoles = getUserApplicationRoles(user, ctx.policy);
  const sysAdmin = appRoles.some((r) => Boolean(r.isSystemAdmin));
  const allScope = sysAdmin || appRoles.some((r) => r.allProjectsScope);
  const globalScopeMap = new Map<string, RecordOwnershipScope>();

  if (sysAdmin) {
    ALL_PERMISSION_KEYS.forEach((k) => globalScopeMap.set(k, 'any'));
  } else {
    for (const r of appRoles) {
      for (const p of r.permissions) {
        const nextScope = getEffectiveRoleScope(p, r.permissionScopes);
        const prev = globalScopeMap.get(p);
        globalScopeMap.set(p, prev ? mergeScopes(prev, nextScope) : nextScope);
      }
    }
  }

  const globalOwnershipScopes: Record<string, RecordOwnershipScope> = {};
  for (const [k, s] of globalScopeMap.entries()) {
    if (permissionSupportsOwnership(k)) {
      globalOwnershipScopes[k] = s;
    }
  }

  const projectRolesByProjectId: Record<string, string[]> = {};
  const effectiveProjectPermissions: Record<string, AspNetProjectPermissionEntry> = {};

  for (const proj of ctx.projects) {
    const roles = getUserProjectRoles(proj, user.id);
    if (roles.length > 0) {
      projectRolesByProjectId[proj.id] = roles;
    }
    const projScopeMap = new Map<string, RecordOwnershipScope>();
    const effectiveType = proj.projectType || 'commercial';

    if (sysAdmin) {
      ALL_PERMISSION_KEYS.forEach((k) => projScopeMap.set(k, 'any'));
    } else {
      for (const r of appRoles) {
        if (r.allProjectsScope || roles.length > 0) {
          for (const p of r.permissions) {
            const nextScope = getEffectiveRoleScope(p, r.permissionScopes);
            const prev = projScopeMap.get(p);
            projScopeMap.set(p, prev ? mergeScopes(prev, nextScope) : nextScope);
          }
        }
      }
      for (const rc of roles) {
        const entry = getProjectRolePolicyEntry(ctx.policy, effectiveType, rc);
        if (!entry) continue;
        for (const p of entry.permissions) {
          const nextScope = getEffectiveRoleScope(p, entry.permissionScopes);
          const prev = projScopeMap.get(p);
          projScopeMap.set(p, prev ? mergeScopes(prev, nextScope) : nextScope);
        }
      }
    }

    if (roles.length > 0 || projScopeMap.size > 0) {
      const ownershipScopes: Record<string, RecordOwnershipScope> = {};
      for (const [k, s] of projScopeMap.entries()) {
        if (permissionSupportsOwnership(k)) {
          ownershipScopes[k] = s;
        }
      }
      effectiveProjectPermissions[proj.id] = {
        projectId: proj.id,
        projectKey: proj.key,
        projectType: effectiveType,
        roles,
        permissions: Array.from(projScopeMap.keys()).sort(),
        ownershipScopes,
      };
    }
  }

  return {
    schemaVersion: ctx.policy.schemaVersion,
    targetFramework: 'net10.0',
    userId: user.id,
    email: user.email,
    displayName: user.name,
    isSystemAdmin: sysAdmin,
    allProjectsScope: allScope,
    appRoleCodes: appRoles.map((r) => r.code),
    globalPermissions: Array.from(globalScopeMap.keys()).sort(),
    globalOwnershipScopes,
    projectRolesByProjectId,
    effectiveProjectPermissions,
  };
}

/**
 * Generates idiomatic C# (.NET 10 / .NET 11) constants, Ownership contracts (IOwnedResource),
 * and AuthorizationPolicyBuilder registration matching the current catalog.
 */
export function generateAspNetPolicyConstantsCSharp(
  catalog: PermissionDefinition[] = PERMISSIONS_CATALOG
): string {
  const byDomain = new Map<RbacDomain, Map<string, PermissionDefinition[]>>();
  for (const item of catalog) {
    if (!byDomain.has(item.domain)) byDomain.set(item.domain, new Map());
    const nounMap = byDomain.get(item.domain)!;
    if (!nounMap.has(item.noun)) nounMap.set(item.noun, []);
    nounMap.get(item.noun)!.push(item);
  }

  const lines: string[] = [
    '// Auto-generated by ProjectFlow RBAC Policy Engine (.NET 10 / .NET 11)',
    'using Microsoft.AspNetCore.Authorization;',
    '',
    'namespace ProjectFlow.Security.Authorization;',
    '',
    'public enum RecordOwnershipScope { Own, Any }',
    '',
    'public interface IOwnedProjectResource',
    '{',
    '    string? ProjectId { get; }',
    '    string? OwnerId { get; }',
    '    bool IsImmutableLocked { get; }',
    '}',
    '',
    'public static class Permissions',
    '{',
  ];

  for (const [domain, nounMap] of byDomain.entries()) {
    lines.push(`    public static class ${toPascal(domain)}`);
    lines.push('    {');
    for (const [noun, defs] of nounMap.entries()) {
      lines.push(`        public static class ${toPascal(noun)}`);
      lines.push('        {');
      for (const def of defs) {
        lines.push(`            public const string ${toPascal(def.verb)} = "${def.key}";`);
      }
      lines.push('        }');
    }
    lines.push('    }');
  }

  lines.push('}');
  lines.push('');
  lines.push('public sealed record PermissionRequirement(string PolicyKey, bool SupportsOwnership) : IAuthorizationRequirement;');
  lines.push('');
  lines.push('public static class RbacPolicyRegistrationExtensions');
  lines.push('{');
  lines.push('    public static AuthorizationBuilder AddProjectFlowRbacPolicies(this AuthorizationBuilder builder)');
  lines.push('    {');
  lines.push('        foreach (var (policyKey, supportsOwn) in AllPolicies)');
  lines.push('        {');
  lines.push('            builder.AddPolicy(policyKey, policy => policy.Requirements.Add(new PermissionRequirement(policyKey, supportsOwn)));');
  lines.push('        }');
  lines.push('        return builder;');
  lines.push('    }');
  lines.push('');
  lines.push('    public static readonly (string Key, bool SupportsOwnership)[] AllPolicies =');
  lines.push('    [');
  for (const def of catalog) {
    lines.push(`        ("${def.key}", ${def.supportsOwnership ? 'true' : 'false'}),`);
  }
  lines.push('    ];');
  lines.push('}');

  return lines.join('\n');
}
