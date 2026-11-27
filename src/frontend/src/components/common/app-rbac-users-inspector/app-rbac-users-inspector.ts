import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { RbacPolicyState, User } from '../../../types';
import { ALL_PERMISSION_KEYS, PERMISSIONS_CATALOG, generateAspNetPolicyConstantsCSharp, getUserApplicationRoles } from '../../../domain/rbac';
import { getTranslation } from '../../../i18n';
import { iconCopy, iconUser } from '../icons';
import { eventValue } from '../event-value';
import { dirLabel, nounLabel, roleDesc, roleLabel, verbLabel, copyTextToClipboard } from '../rbac-labels';
import { effectivePresence } from '../../../domain/presence-tokens';
import '../app-badge/app-badge';
import '../app-button/app-button';
import '../app-action-row/app-action-row';
import '../app-checkbox/app-checkbox';
import '../app-filter-bar/app-filter-bar';
import '../app-modal/app-modal';
import '../app-persona/app-persona';
import '../app-section-card/app-section-card';
import '../app-select/app-select';
import styles from './app-rbac-users-inspector.css';

/**
 * RBAC tab: users table with application roles and project memberships, role
 * assignment modal, impersonation, and the live Web API permission inspector
 * (explain trace, ASP.NET Core DTO snapshot, C# policy constants).
 * Self-subscribed to the store.
 */
@customElement('app-rbac-users-inspector')
export class AppRbacUsersInspector extends LitElement {
  @state() private currentLang = store.customization.language;
  @state() private policy: RbacPolicyState = store.rbacPolicy;
  @state() private users: User[] = store.users;
  @state() private userSearch: string = '';

  // Web API / Permission Inspector state
  @state() private inspectUserId: string = store.currentUserId;
  @state() private inspectProjectId: string = '';
  @state() private inspectPermKey: string = ALL_PERMISSION_KEYS[0] || 'workspace:dashboard:view';
  @state() private inspectOwnerMode: 'none' | 'own' | 'other' = 'none';

  // Assign roles modal state
  @state() private assignModalUserId: string | null = null;
  @state() private assignRoleIds: string[] = [];

  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.syncState();
    this.unsubscribe = store.subscribe(() => this.syncState());
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  private syncState() {
    this.currentLang = store.customization.language;
    this.policy = store.rbacPolicy;
    this.users = store.users;
    if (!this.users.some((u) => u.id === this.inspectUserId)) {
      this.inspectUserId = store.currentUserId || this.users[0]?.id || '';
    }
  }

  private openAssignRolesModal(user: User) {
    this.assignModalUserId = user.id;
    this.assignRoleIds =
      user.appRoleIds && user.appRoleIds.length > 0 ? [...user.appRoleIds] : ['role-employee'];
  }

  private toggleAssignRoleId(roleId: string, checked: boolean) {
    const next = checked
      ? Array.from(new Set([...this.assignRoleIds, roleId]))
      : this.assignRoleIds.filter((id) => id !== roleId);
    this.assignRoleIds = next;
  }

  private saveAssignRolesModal() {
    if (!this.assignModalUserId) return;
    const ok = store.setUserAppRoles(this.assignModalUserId, this.assignRoleIds);
    if (ok) {
      this.assignModalUserId = null;
    }
  }

  render() {
    const t = getTranslation(this.currentLang);
    const ac = t.viewTexts.accessControl;
    const canManage = store.can('system:rbac:manage');
    const q = this.userSearch.trim().toLowerCase();
    const filteredUsers = this.users.filter((u) => {
      if (!q) return true;
      return `${u.name} ${u.email} ${u.role} ${u.department || ''}`.toLowerCase().includes(q);
    });

    const userOptions = this.users.map((u) => ({
      value: u.id,
      label: `${u.name} (${u.email})`,
    }));
    const projectOptions = [
      { value: '', label: ac.inspectorGlobalContext },
      ...store.projects.map((p) => ({
        value: p.id,
        label: `${p.key} · ${p.name} [${dirLabel(p.projectType || 'commercial', 'project_types', t)}]`,
      })),
    ];
    const permOptions = PERMISSIONS_CATALOG.map((p) => ({
      value: p.key,
      label: `${p.key} (${nounLabel(p.noun, t)} · ${verbLabel(p.verb, t)})`,
    }));

    const ownerOptions = [
      { value: 'none', label: ac.inspectorOwnerNone },
      { value: 'own', label: ac.inspectorOwnerOwn },
      { value: 'other', label: ac.inspectorOwnerOther },
    ];

    const trace = store.explainPermission(
      this.inspectUserId,
      this.inspectPermKey,
      this.inspectProjectId || undefined,
      this.inspectOwnerMode === 'own'
        ? { ownerId: this.inspectUserId, isOwner: true }
        : this.inspectOwnerMode === 'other'
        ? { ownerId: '__other_user__', isOwner: false }
        : undefined
    );
    const dtoJson = JSON.stringify(store.getAspNetPermissionsSnapshot(this.inspectUserId), null, 2);
    const csharpCode = generateAspNetPolicyConstantsCSharp();

    return html`
      <div class="users-inspector-grid">
        <app-section-card caption="${ac.usersTitle}">
          <div class="catalog-toolbar">
            <app-filter-bar
              style="--filter-search-min: 280px; --filter-search-max: 320px;"
              placeholder="${ac.usersSearchPlaceholder}"
              .searchValue="${this.userSearch}"
              @search-change="${(e: CustomEvent<{ value: string }>) => {
                this.userSearch = eventValue(e);
              }}"
            ></app-filter-bar>
          </div>

          <div class="users-table-wrap">
            <table class="matrix-table">
              <thead>
                <tr>
                  <th class="col-perm">${ac.thUser}</th>
                  <th>${ac.thAppRoles}</th>
                  <th>${ac.thProjectMemberships}</th>
                  <th>${ac.thActions}</th>
                </tr>
              </thead>
              <tbody>
                ${filteredUsers.map((u) => {
                  const appRoles = getUserApplicationRoles(u, this.policy);
                  const memberships = store.projects
                    .map((p) => ({
                      project: p,
                      roles: (p.members || []).filter((m) => m.userId === u.id).map((m) => m.role),
                    }))
                    .filter((m) => m.roles.length > 0);
                  const isCurrent = u.id === store.currentUserId;

                  return html`
                    <tr>
                      <td class="col-perm">
                        <div class="user-cell">
                          <app-persona
                            size="32"
                            .initials="${u.avatar}"
                            .presence="${effectivePresence(u)}"
                            .primaryText="${u.name}"
                            .secondaryText="${u.role} · ${u.email}"
                            .ariaLabel="${[u.name, u.role, u.email].filter(Boolean).join(' — ')}"
                            .interactive="${false}"
                          ></app-persona>
                          ${isCurrent
                            ? html`<app-badge variant="success" size="sm">${ac.activeUserBadge}</app-badge>`
                            : ''}
                        </div>
                      </td>
                      <td>
                        <div class="roles-chip-list">
                          ${appRoles.map(
                            (r) => html`
                              <app-badge variant="${r.isSystemAdmin ? 'warning' : 'accent'}" size="sm">
                                ${roleLabel(r, t)}
                              </app-badge>
                            `
                          )}
                        </div>
                      </td>
                      <td>
                        <div class="membership-list">
                          ${memberships.length === 0
                            ? html`<span class="user-sub-row">—</span>`
                            : memberships.map(
                                (m) => html`
                                  <app-badge variant="default" size="sm">
                                    ${m.project.key}: ${m.roles
                                      .map((rc) => store.getProjectRoleLabel(rc, t))
                                      .join(', ')}
                                  </app-badge>
                                `
                              )}
                        </div>
                      </td>
                      <td>
                        <app-action-row class="row-actions" size="sm">
                          ${canManage
                            ? html`
                                <app-button
                                  slot="start"
                                  variant="secondary"
                                  size="sm"
                                  @click="${() => this.openAssignRolesModal(u)}"
                                >
                                  <span slot="icon-start">${iconUser(13)}</span>
                                  <span>${ac.assignRolesBtn}</span>
                                </app-button>
                              `
                            : ''}
                          ${!isCurrent && (canManage || Boolean(store.impersonatingFromUserId))
                            ? html`
                                <app-button
                                  slot="start"
                                  variant="ghost"
                                  size="sm"
                                  @click="${() => store.switchCurrentUser(u.id)}"
                                >
                                  ${ac.impersonateBtn}
                                </app-button>
                              `
                            : ''}
                        </app-action-row>
                      </td>
                    </tr>
                  `;
                })}
              </tbody>
            </table>
          </div>
        </app-section-card>

        <app-section-card caption="${ac.inspectorTitle}">
          <div class="inspector-controls">
            <app-select
              label="${ac.inspectorUserLabel}"
              .options="${userOptions}"
              .value="${this.inspectUserId}"
              @change="${(e: CustomEvent<{ value: string }>) => {
                this.inspectUserId = eventValue(e);
              }}"
            ></app-select>

            <app-select
              label="${ac.inspectorProjectLabel}"
              .options="${projectOptions}"
              .value="${this.inspectProjectId}"
              @change="${(e: CustomEvent<{ value: string }>) => {
                this.inspectProjectId = eventValue(e);
              }}"
            ></app-select>

            <app-select
              label="${ac.inspectorPermissionLabel}"
              .options="${permOptions}"
              .value="${this.inspectPermKey}"
              @change="${(e: CustomEvent<{ value: string }>) => {
                this.inspectPermKey = eventValue(e);
              }}"
            ></app-select>

            <app-select
              label="${ac.inspectorOwnerContextLabel}"
              .options="${ownerOptions}"
              .value="${this.inspectOwnerMode}"
              @change="${(e: CustomEvent<{ value: string }>) => {
                this.inspectOwnerMode = (eventValue(e) as 'none' | 'own' | 'other') || 'none';
              }}"
            ></app-select>
          </div>

          <div class="trace-result-box ${trace.allowed ? 'is-allowed' : 'is-denied'}">
            <div class="trace-header">
              <div class="perm-sub-badges">
                <app-badge variant="${trace.allowed ? 'success' : 'danger'}" size="md">
                  ${trace.allowed ? ac.inspectorAllowed : ac.inspectorDenied}
                </app-badge>
                ${trace.grantedScope
                  ? html`
                      <app-badge variant="${trace.grantedScope === 'own' ? 'warning' : 'accent'}" size="sm">
                        ${trace.grantedScope === 'own' ? ac.scopeOwnRecords : ac.scopeAllRecords}
                      </app-badge>
                    `
                  : ''}
              </div>
              <span class="perm-key-mono">${trace.permission}</span>
            </div>
            <div class="trace-reason">${ac.reasons[trace.reason]}</div>
            <div class="trace-matched">
              ${trace.matchedAppRoles.map(
                (rc) => html`<app-badge variant="accent" size="sm">AppRole: ${rc}</app-badge>`
              )}
              ${trace.matchedProjectRoles.map(
                (rc) => html`<app-badge variant="info" size="sm">ProjectRole: ${store.getProjectRoleLabel(rc, t)}</app-badge>`
              )}
            </div>
          </div>

          <div class="contracts-grid">
            <div class="code-panel">
              <div class="code-panel-head">
                <span>${ac.inspectorDtoTitle}</span>
                <app-button
                  variant="ghost"
                  size="sm"
                  @click="${() => copyTextToClipboard(dtoJson, t)}"
                >
                  <span slot="icon-start">${iconCopy(13)}</span>
                  <span>${ac.copyJsonBtn}</span>
                </app-button>
              </div>
              <pre class="code-pre">${dtoJson}</pre>
            </div>

            <div class="code-panel">
              <div class="code-panel-head">
                <span>${ac.inspectorCSharpTitle}</span>
                <app-button
                  variant="ghost"
                  size="sm"
                  @click="${() => copyTextToClipboard(csharpCode, t)}"
                >
                  <span slot="icon-start">${iconCopy(13)}</span>
                  <span>${ac.btnCopyCSharp}</span>
                </app-button>
              </div>
              <pre class="code-pre">${csharpCode}</pre>
            </div>
          </div>
        </app-section-card>
      </div>

      ${this.renderAssignModal(t)}
    `;
  }

  private renderAssignModal(t: ReturnType<typeof getTranslation>) {
    const ac = t.viewTexts.accessControl;
    const user = this.assignModalUserId
      ? this.users.find((u) => u.id === this.assignModalUserId)
      : null;

    return html`
      <app-modal
        ?open="${Boolean(user)}"
        size="md"
        caption="${user ? ac.modalAssignTitle(user.name) : ''}"
        @close="${() => (this.assignModalUserId = null)}"
      >
        <div class="assign-roles-list">
          ${this.policy.applicationRoles.map((role) => {
            const checked = this.assignRoleIds.includes(role.id);
            return html`
              <div class="assign-role-row">
                <app-checkbox
                  .checked="${checked}"
                  label="${roleLabel(role, t)} (${role.code})"
                  @change="${(e: CustomEvent<{ checked: boolean }>) =>
                    this.toggleAssignRoleId(role.id, Boolean(e.detail?.checked))}"
                ></app-checkbox>
                <div class="assign-role-desc">${roleDesc(role, t)}</div>
              </div>
            `;
          })}
        </div>

        <div slot="footer">
          <app-button variant="ghost" @click="${() => (this.assignModalUserId = null)}">
            ${t.common.cancel}
          </app-button>
          <app-button variant="primary" @click="${() => this.saveAssignRolesModal()}">
            ${t.common.save}
          </app-button>
        </div>
      </app-modal>
    `;
  }
}
