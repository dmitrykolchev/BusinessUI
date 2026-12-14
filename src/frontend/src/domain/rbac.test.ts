import { describe, expect, it } from 'vitest';
import {
  Project,
  RbacPolicyState,
  User,
} from '../types';
import {
  ALL_PERMISSION_KEYS,
  DEFAULT_PROJECT_TYPE_CODES,
  DEFAULT_ROLES_BY_PROJECT_TYPE,
  buildAspNetAuthPermissionsDto,
  buildProjectRolePolicyDataForType,
  canAccessProjectRecord,
  canInAnyProject,
  canViewNavTarget,
  createDefaultApplicationRoles,
  createDefaultRbacPolicyState,
  evaluatePermission,
  generateAspNetPolicyConstantsCSharp,
  getEffectiveRoleScope,
  getProjectRolePolicyEntry,
  getProjectRolesForType,
  getUserApplicationRoles,
  getUserProjectRoles,
  isUserSystemAdmin,
  permissionSupportsOwnership,
} from './rbac';

function mkUser(overrides: Partial<User> = {}): User {
  return {
    id: 'u-1',
    name: 'Test User',
    email: 'test@businessui.dev',
    avatar: '',
    role: 'Разработчик',
    ...overrides,
  };
}

function mkProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p-1',
    name: 'Project One',
    key: 'P1',
    description: '',
    color: '#6366f1',
    dueDate: '2026-12-31',
    progress: 0,
    ...overrides,
  };
}

const policy: RbacPolicyState = createDefaultRbacPolicyState();

const sysAdminUser = mkUser({ id: 'u-admin', appRoleIds: ['role-sys-admin'] });
const employeeUser = mkUser({ id: 'u-emp', appRoleIds: ['role-employee'] });
const pmoUser = mkUser({ id: 'u-pmo', appRoleIds: ['role-pmo'] });
const financierUser = mkUser({ id: 'u-fin', appRoleIds: ['role-financier'] });

const devProject = mkProject({
  projectType: 'commercial',
  members: [{ userId: 'u-emp', role: 'developer', allocation: 100, joinedAt: '2026-01-01' }],
});

function ctxFor(user: User | null | undefined, projects: Project[] = []) {
  return { user, policy, projects };
}

describe('catalog & defaults', () => {
  it('default policy has schemaVersion 2 and the five system roles', () => {
    expect(policy.schemaVersion).toBe(2);
    expect(policy.applicationRoles).toHaveLength(5);
    expect(policy.projectRolePolicies.length).toBe(
      DEFAULT_PROJECT_TYPE_CODES.reduce((sum, pt) => sum + DEFAULT_ROLES_BY_PROJECT_TYPE[pt].length, 0)
    );
  });

  it('SYS_ADMIN carries every permission', () => {
    const admin = createDefaultApplicationRoles().find((r) => r.id === 'role-sys-admin')!;
    expect(admin.isSystemAdmin).toBe(true);
    expect(admin.permissions).toEqual(ALL_PERMISSION_KEYS);
  });

  it('permissionSupportsOwnership follows the catalog', () => {
    expect(permissionSupportsOwnership('workspace:reminder:edit')).toBe(true);
    expect(permissionSupportsOwnership('crm:company:edit')).toBe(false);
    expect(permissionSupportsOwnership('nope:nope:nope')).toBe(false);
  });

  it('getEffectiveRoleScope defaults to any for non-ownership permissions', () => {
    expect(getEffectiveRoleScope('crm:company:view')).toBe('any');
    expect(
      getEffectiveRoleScope('workspace:reminder:edit', { 'workspace:reminder:edit': 'own' })
    ).toBe('own');
    expect(getEffectiveRoleScope('workspace:reminder:edit')).toBe('any');
  });
});

describe('role resolution', () => {
  it('falls back to the EMPLOYEE role for unknown or missing assignments', () => {
    expect(getUserApplicationRoles(mkUser(), policy).map((r) => r.id)).toEqual(['role-employee']);
    expect(
      getUserApplicationRoles(mkUser({ appRoleIds: ['role-unknown'] }), policy).map((r) => r.id)
    ).toEqual(['role-employee']);
    expect(getUserApplicationRoles(null, policy)).toEqual([]);
  });

  it('resolves assigned roles', () => {
    expect(getUserApplicationRoles(sysAdminUser, policy).map((r) => r.code)).toEqual(['SYS_ADMIN']);
  });

  it('isUserSystemAdmin only for SYS_ADMIN', () => {
    expect(isUserSystemAdmin(sysAdminUser, policy)).toBe(true);
    expect(isUserSystemAdmin(employeeUser, policy)).toBe(false);
    expect(isUserSystemAdmin(undefined, policy)).toBe(false);
  });

  it('getUserProjectRoles deduplicates member roles', () => {
    const project = mkProject({
      members: [
        { userId: 'u-emp', role: 'developer', allocation: 50, joinedAt: '' },
        { userId: 'u-emp', role: 'developer', allocation: 50, joinedAt: '' },
        { userId: 'u-other', role: 'qa', allocation: 100, joinedAt: '' },
      ],
    });
    expect(getUserProjectRoles(project, 'u-emp')).toEqual(['developer']);
    expect(getUserProjectRoles(undefined, 'u-emp')).toEqual([]);
    expect(getUserProjectRoles(project, 'u-none')).toEqual([]);
  });

  it('getProjectRolesForType uses configured policies, with a sane fallback', () => {
    expect(getProjectRolesForType(policy, 'commercial')).toEqual(
      DEFAULT_ROLES_BY_PROJECT_TYPE.commercial
    );
    expect(getProjectRolesForType(policy, 'unknown-type')).toEqual(['pm', 'developer']);
  });

  it('buildProjectRolePolicyDataForType branches by type and role', () => {
    // commercial PM (manager template) gets contract create; rnd PM (manager, non-commercial) does not
    const commPm = buildProjectRolePolicyDataForType('commercial', 'pm');
    expect(commPm.permissions).toContain('finance:contract:create');
    const rndPm = buildProjectRolePolicyDataForType('rnd', 'pm');
    expect(rndPm.permissions).toContain('finance:contract:view');
    expect(rndPm.permissions).not.toContain('finance:contract:create');
    // developer is a specialist with own-scoped edits
    const dev = buildProjectRolePolicyDataForType('commercial', 'developer');
    expect(dev.permissions).toContain('tasks:task:create');
    expect(dev.permissionScopes['tasks:task:edit']).toBe('own');
  });
});

describe('evaluatePermission', () => {
  it('denies everything without a user', () => {
    const trace = evaluatePermission(ctxFor(null), 'crm:company:view');
    expect(trace.allowed).toBe(false);
    expect(trace.reason).toBe('denied');
  });

  it('system admin is allowed everything with reason system_admin', () => {
    const trace = evaluatePermission(ctxFor(sysAdminUser), 'finance:contract:delete', {
      projectId: 'p-1',
    });
    expect(trace.allowed).toBe(true);
    expect(trace.reason).toBe('system_admin');
  });

  it('employee global CRM view is allowed outside projects', () => {
    const trace = evaluatePermission(ctxFor(employeeUser), 'crm:company:view');
    expect(trace.allowed).toBe(true);
    expect(trace.reason).toBe('app_role_global_scope');
    expect(trace.matchedAppRoles).toEqual(['EMPLOYEE']);
  });

  it('employee lacks CRM edit', () => {
    const trace = evaluatePermission(ctxFor(employeeUser), 'crm:company:edit');
    expect(trace.allowed).toBe(false);
    expect(trace.reason).toBe('denied');
  });

  it('ownership scope: own-permission needs owner context match', () => {
    // no owner context at all -> allowed (scope not enforced)
    const noCtx = evaluatePermission(ctxFor(employeeUser), 'workspace:reminder:view');
    expect(noCtx.allowed).toBe(true);
    expect(noCtx.reason).toBe('app_role_global_scope');

    // someone else's record -> denied_not_owner
    const notOwner = evaluatePermission(ctxFor(employeeUser), 'workspace:reminder:view', {
      ownerId: 'u-other',
    });
    expect(notOwner.allowed).toBe(false);
    expect(notOwner.reason).toBe('denied_not_owner');

    // own record -> allowed with own_record reason
    const own = evaluatePermission(ctxFor(employeeUser), 'workspace:reminder:view', {
      ownerId: 'u-emp',
    });
    expect(own.allowed).toBe(true);
    expect(own.reason).toBe('own_record');
    expect(own.ownerMatched).toBe(true);
  });

  it('project membership grants task view through the project role', () => {
    const trace = evaluatePermission(ctxFor(employeeUser, [devProject]), 'tasks:task:view', {
      projectId: 'p-1',
    });
    expect(trace.allowed).toBe(true);
    expect(trace.reason).toBe('project_role');
    expect(trace.matchedProjectRoles).toEqual(['developer']);
  });

  it('project role does not leak permissions the role lacks', () => {
    const trace = evaluatePermission(ctxFor(employeeUser, [devProject]), 'workspace:project:edit', {
      projectId: 'p-1',
    });
    expect(trace.allowed).toBe(false);
    expect(trace.reason).toBe('denied');
  });

  it('allProjectsScope roles reach projects without membership', () => {
    const trace = evaluatePermission(ctxFor(financierUser), 'finance:contract:edit', {
      projectId: 'p-unknown',
    });
    expect(trace.allowed).toBe(true);
    expect(trace.reason).toBe('app_role_global_scope');
  });

  it('PMO sees contracts but cannot edit them', () => {
    expect(evaluatePermission(ctxFor(pmoUser), 'finance:contract:view').allowed).toBe(true);
    expect(evaluatePermission(ctxFor(pmoUser), 'finance:contract:edit').allowed).toBe(false);
  });

  it('unknown project id denies non-global roles', () => {
    const trace = evaluatePermission(ctxFor(employeeUser), 'tasks:task:view', {
      projectId: 'p-unknown',
    });
    expect(trace.allowed).toBe(false);
    expect(trace.reason).toBe('denied');
  });
});

describe('canInAnyProject / canAccessProjectRecord', () => {
  it('canInAnyProject short-circuits on global scope', () => {
    expect(canInAnyProject(ctxFor(financierUser), 'finance:contract:view')).toBe(true);
    expect(canInAnyProject(ctxFor(null), 'finance:contract:view')).toBe(false);
  });

  it('canInAnyProject checks membership when no global scope', () => {
    expect(canInAnyProject(ctxFor(employeeUser), 'tasks:task:view')).toBe(false);
    expect(canInAnyProject(ctxFor(employeeUser, [devProject]), 'tasks:task:view')).toBe(true);
  });

  it('canAccessProjectRecord follows membership and project:view', () => {
    expect(canAccessProjectRecord(ctxFor(sysAdminUser), 'p-1')).toBe(true);
    expect(canAccessProjectRecord(ctxFor(employeeUser, [devProject]), 'p-1')).toBe(true);
    expect(canAccessProjectRecord(ctxFor(employeeUser), 'p-1')).toBe(false);
    expect(canAccessProjectRecord(ctxFor(null), 'p-1')).toBe(false);
  });
});

describe('canViewNavTarget', () => {
  it('system admin sees every view', () => {
    const views = [
      'dashboard', 'kanban', 'grid', 'calendar', 'companies', 'employees', 'counterparties',
      'contacts', 'contracts', 'directories', 'reminders', 'projects', 'project-chat',
      'knowledge-base', 'blog', 'documents', 'settings', 'interface-settings', 'access-control',
      'storybook', 'design-tokens', 'material-icons',
    ] as const;
    for (const view of views) {
      expect(canViewNavTarget(ctxFor(sysAdminUser), view)).toBe(true);
    }
  });

  it('employee: personal and CRM views yes, system views no', () => {
    expect(canViewNavTarget(ctxFor(employeeUser), 'dashboard')).toBe(true);
    expect(canViewNavTarget(ctxFor(employeeUser), 'profile-settings')).toBe(true);
    expect(canViewNavTarget(ctxFor(employeeUser), 'companies')).toBe(true);
    expect(canViewNavTarget(ctxFor(employeeUser), 'access-control')).toBe(false);
    expect(canViewNavTarget(ctxFor(employeeUser), 'settings')).toBe(false);
    expect(canViewNavTarget(ctxFor(employeeUser), 'storybook')).toBe(false);
  });

  it('employee: task views depend on project membership', () => {
    expect(canViewNavTarget(ctxFor(employeeUser), 'kanban')).toBe(false);
    expect(canViewNavTarget(ctxFor(employeeUser, [devProject]), 'kanban')).toBe(true);
  });

  it('viewer role is read-only across portfolio views', () => {
    const viewer = mkUser({ id: 'u-view', appRoleIds: ['role-viewer'] });
    expect(canViewNavTarget(ctxFor(viewer), 'contracts')).toBe(true);
    expect(canViewNavTarget(ctxFor(viewer), 'access-control')).toBe(true);
    expect(evaluatePermission(ctxFor(viewer), 'tasks:task:create').allowed).toBe(false);
  });
});

describe('AspNet DTO export', () => {
  it('returns an empty DTO without a user', () => {
    const dto = buildAspNetAuthPermissionsDto(ctxFor(null));
    expect(dto.userId).toBe('');
    expect(dto.isSystemAdmin).toBe(false);
    expect(dto.globalPermissions).toEqual([]);
  });

  it('employee DTO carries global permissions and ownership scopes', () => {
    const dto = buildAspNetAuthPermissionsDto(ctxFor(employeeUser));
    expect(dto.appRoleCodes).toEqual(['EMPLOYEE']);
    expect(dto.globalPermissions).toContain('crm:company:view');
    expect(dto.globalOwnershipScopes?.['workspace:reminder:view']).toBe('own');
    expect(dto.effectiveProjectPermissions['p-1']).toBeUndefined();
  });

  it('member project appears in effectiveProjectPermissions with roles', () => {
    const dto = buildAspNetAuthPermissionsDto(ctxFor(employeeUser, [devProject]));
    const entry = dto.effectiveProjectPermissions['p-1'];
    expect(entry).toBeDefined();
    expect(entry!.roles).toEqual(['developer']);
    expect(entry!.projectType).toBe('commercial');
    expect(dto.projectRolesByProjectId['p-1']).toEqual(['developer']);
  });

  it('system admin DTO has all permissions with any scope', () => {
    const dto = buildAspNetAuthPermissionsDto(ctxFor(sysAdminUser));
    expect(dto.isSystemAdmin).toBe(true);
    expect(dto.globalPermissions).toHaveLength(ALL_PERMISSION_KEYS.length);
    expect(dto.globalOwnershipScopes?.['workspace:reminder:view']).toBe('any');
  });
});

describe('C# policy constants generation', () => {
  const csharp = generateAspNetPolicyConstantsCSharp();

  it('emits the namespace and registration extension', () => {
    expect(csharp).toContain('namespace ProjectFlow.Security.Authorization;');
    expect(csharp).toContain('AddProjectFlowRbacPolicies');
  });

  it('emits constants for catalog permissions', () => {
    expect(csharp).toContain('public const string View = "crm:company:view";');
    expect(csharp).toContain('("workspace:reminder:edit", true),');
    expect(csharp).toContain('("crm:company:view", false),');
  });
});

describe('policy entry lookup', () => {
  it('finds commercial/developer policy and misses unknown combos', () => {
    const entry = getProjectRolePolicyEntry(policy, 'commercial', 'developer');
    expect(entry).toBeDefined();
    expect(entry!.id).toBe('prp-commercial-developer');
    expect(getProjectRolePolicyEntry(policy, 'commercial', 'wizard')).toBeUndefined();
    expect(getProjectRolePolicyEntry(policy, 'nope', 'pm')).toBeUndefined();
  });
});
