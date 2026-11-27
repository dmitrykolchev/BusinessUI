import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { ApplicationRole, RbacDomain, RbacPolicyState, RecordOwnershipScope } from '../../../types';
import { ALL_PERMISSION_KEYS, PERMISSIONS_CATALOG, getEffectiveRoleScope } from '../../../domain/rbac';
import { getTranslation, translations } from '../../../i18n';
import { iconCopy, iconEdit, iconPlus, iconTrash } from '../icons';
import { eventValue } from '../event-value';
import { DOMAIN_ORDER, domainLabel, nounLabel, roleDesc, roleLabel, verbLabel } from '../rbac-labels';
import '../app-badge/app-badge';
import '../app-button/app-button';
import '../app-checkbox/app-checkbox';
import '../app-confirm-dialog/app-confirm-dialog';
import '../app-form-grid/app-form-grid';
import '../app-input/app-input';
import '../app-modal/app-modal';
import '../app-section-card/app-section-card';
import '../app-switch/app-switch';
import '../app-textarea/app-textarea';
import styles from './app-rbac-roles.css';

/**
 * RBAC tab: Application Roles workbench. Role rail with badges, selected role
 * detail (domain permission grid with ownership scope toggles), create/edit/clone
 * role modal, and delete confirmation. Self-subscribed to the store.
 */
@customElement('app-rbac-roles')
export class AppRbacRoles extends LitElement {
  @state() private currentLang = store.customization.language;
  @state() private policy: RbacPolicyState = store.rbacPolicy;
  @state() private selectedRoleId: string = store.rbacPolicy.applicationRoles[0]?.id || '';

  // Role modal state
  @state() private roleModalOpen = false;
  @state() private editingRoleId: string | null = null;
  @state() private formCode = '';
  @state() private formName = '';
  @state() private formNameEn = '';
  @state() private formDesc = '';
  @state() private formAllProjects = false;
  @state() private formPermissions: string[] = [];
  @state() private formPermissionScopes: Record<string, RecordOwnershipScope> = {};
  @state() private formError = '';

  // Confirm dialog
  @state() private confirmDeleteRoleId: string | null = null;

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
    if (!this.policy.applicationRoles.some((r) => r.id === this.selectedRoleId)) {
      this.selectedRoleId = this.policy.applicationRoles[0]?.id || '';
    }
  }

  private openCreateRoleModal(cloneFrom?: ApplicationRole) {
    const ac = getTranslation(this.currentLang).viewTexts.accessControl;
    this.editingRoleId = null;
    this.formCode = cloneFrom ? `${cloneFrom.code}_COPY` : '';
    this.formName = cloneFrom ? ac.roleCopyName(cloneFrom.name) : '';
    this.formNameEn = cloneFrom ? translations.en.viewTexts.accessControl.roleCopyName(cloneFrom.nameEn || cloneFrom.name) : '';
    this.formDesc = cloneFrom ? cloneFrom.description : '';
    this.formAllProjects = cloneFrom ? cloneFrom.allProjectsScope : false;
    this.formPermissions = cloneFrom ? [...cloneFrom.permissions] : ['workspace:dashboard:view'];
    this.formPermissionScopes = cloneFrom?.permissionScopes ? { ...cloneFrom.permissionScopes } : {};
    this.formError = '';
    this.roleModalOpen = true;
  }

  private openEditRoleModal(role: ApplicationRole) {
    this.editingRoleId = role.id;
    this.formCode = role.code;
    this.formName = role.name;
    this.formNameEn = role.nameEn || '';
    this.formDesc = role.description;
    this.formAllProjects = role.allProjectsScope;
    this.formPermissions = [...role.permissions];
    this.formPermissionScopes = role.permissionScopes ? { ...role.permissionScopes } : {};
    this.formError = '';
    this.roleModalOpen = true;
  }

  private saveRoleModal(t: ReturnType<typeof getTranslation>) {
    if (!this.formCode.trim() || !this.formName.trim()) {
      this.formError = t.common.required;
      return;
    }
    if (this.editingRoleId) {
      const existing = this.policy.applicationRoles.find((r) => r.id === this.editingRoleId);
      if (!existing) return;
      const ok = store.updateApplicationRole({
        ...existing,
        code: existing.isSystem ? existing.code : this.formCode.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_'),
        name: this.formName.trim(),
        nameEn: this.formNameEn.trim() || this.formName.trim(),
        description: this.formDesc.trim(),
        descriptionEn: this.formDesc.trim(),
        allProjectsScope: existing.isSystemAdmin ? true : this.formAllProjects,
        permissions: existing.isSystemAdmin ? [...ALL_PERMISSION_KEYS] : existing.permissions,
      });
      if (ok) {
        this.roleModalOpen = false;
      }
    } else {
      const created = store.createApplicationRole({
        code: this.formCode,
        name: this.formName,
        nameEn: this.formNameEn,
        description: this.formDesc,
        allProjectsScope: this.formAllProjects,
        permissions: this.formPermissions,
        permissionScopes: this.formPermissionScopes,
      });
      if (created) {
        this.selectedRoleId = created.id;
        this.roleModalOpen = false;
      }
    }
  }

  private toggleRolePermission(role: ApplicationRole, permKey: string, checked: boolean) {
    if (role.isSystemAdmin) return;
    const next = checked
      ? Array.from(new Set([...role.permissions, permKey]))
      : role.permissions.filter((p) => p !== permKey);
    const nextScopes = { ...(role.permissionScopes || {}) };
    if (!checked) {
      delete nextScopes[permKey];
    }
    store.updateApplicationRole({ ...role, permissions: next, permissionScopes: nextScopes });
  }

  private setRolePermissionScope(role: ApplicationRole, permKey: string, scope: RecordOwnershipScope) {
    if (role.isSystemAdmin) return;
    const nextScopes: Record<string, RecordOwnershipScope> = {
      ...(role.permissionScopes || {}),
      [permKey]: scope,
    };
    store.updateApplicationRole({ ...role, permissionScopes: nextScopes });
  }

  private setDomainPermissionsForRole(role: ApplicationRole, domain: RbacDomain, enable: boolean) {
    if (role.isSystemAdmin) return;
    const keys = PERMISSIONS_CATALOG.filter((p) => p.domain === domain).map((p) => p.key);
    const next = enable
      ? Array.from(new Set([...role.permissions, ...keys]))
      : role.permissions.filter((p) => !keys.includes(p));
    store.updateApplicationRole({ ...role, permissions: next });
  }

  render() {
    const t = getTranslation(this.currentLang);
    const ac = t.viewTexts.accessControl;
    const canManage = store.can('system:rbac:manage');
    const selectedRole =
      this.policy.applicationRoles.find((r) => r.id === this.selectedRoleId) ||
      this.policy.applicationRoles[0];

    return html`
      <div class="roles-workbench">
        <app-section-card caption="${ac.rolesListTitle}">
          ${canManage
            ? html`
                <app-button slot="actions" variant="primary" size="md" @click="${() => this.openCreateRoleModal()}">
                  <span slot="icon-start">${iconPlus(16)}</span>
                  <span>${ac.btnNewRole}</span>
                </app-button>
              `
            : ''}
          <div class="roles-rail">
            ${this.policy.applicationRoles.map((role) => {
              const isSelected = selectedRole?.id === role.id;
              return html`
                <button
                  type="button"
                  class="role-item ${isSelected ? 'is-selected' : ''}"
                  @click="${() => (this.selectedRoleId = role.id)}"
                >
                  <div class="role-item-head">
                    <span class="role-item-name">${roleLabel(role, t)}</span>
                    <span class="role-item-code">${role.code}</span>
                  </div>
                  <div class="role-item-desc">${roleDesc(role, t)}</div>
                  <div class="role-badges">
                    <app-badge variant="${role.isSystemAdmin ? 'warning' : role.isSystem ? 'info' : 'accent'}" size="sm">
                      ${role.isSystemAdmin
                        ? ac.roleSysAdminBadge
                        : role.isSystem
                        ? ac.roleSystemBadge
                        : ac.roleCustomBadge}
                    </app-badge>
                    <app-badge variant="${role.allProjectsScope ? 'success' : 'default'}" size="sm">
                      ${role.allProjectsScope ? ac.roleAllProjectsBadge : ac.roleMemberOnlyBadge}
                    </app-badge>
                    <app-badge variant="default" size="sm">
                      ${ac.rolePermissionsCount(role.isSystemAdmin ? ALL_PERMISSION_KEYS.length : role.permissions.length)}
                    </app-badge>
                  </div>
                </button>
              `;
            })}
          </div>
        </app-section-card>

        ${selectedRole
          ? html`
              <app-section-card
                caption="${roleLabel(selectedRole, t)}"
                subtitle="${selectedRole.code}"
              >
                <div slot="actions" class="role-detail-actions">
                  ${canManage
                    ? html`
                        <app-button
                          variant="secondary"
                          size="sm"
                          @click="${() => this.openCreateRoleModal(selectedRole)}"
                        >
                          <span slot="icon-start">${iconCopy(14)}</span>
                          <span>${ac.btnCloneRole}</span>
                        </app-button>
                        <app-button
                          variant="secondary"
                          size="sm"
                          @click="${() => this.openEditRoleModal(selectedRole)}"
                        >
                          <span slot="icon-start">${iconEdit(14)}</span>
                          <span>${t.common.edit}</span>
                        </app-button>
                        ${!selectedRole.isSystem
                          ? html`
                              <app-button
                                variant="danger"
                                size="sm"
                                @click="${() => (this.confirmDeleteRoleId = selectedRole.id)}"
                              >
                                <span slot="icon-start">${iconTrash(14)}</span>
                                <span>${t.common.delete}</span>
                              </app-button>
                            `
                          : ''}
                      `
                    : ''}
                </div>

                <div class="role-meta-banner">
                  <div class="role-meta-top">
                    <div>
                      <div class="role-meta-title">${roleLabel(selectedRole, t)}</div>
                      <div class="role-meta-sub">${roleDesc(selectedRole, t)}</div>
                    </div>
                    <app-switch
                      size="sm"
                      .checked="${selectedRole.allProjectsScope}"
                      ?disabled="${!canManage || selectedRole.isSystemAdmin}"
                      label="${ac.roleScopeLabel}"
                      @change="${(e: CustomEvent<{ checked: boolean }>) => {
                        store.updateApplicationRole({
                          ...selectedRole,
                          allProjectsScope: Boolean(e.detail?.checked),
                        });
                      }}"
                    ></app-switch>
                  </div>
                  <div class="role-item-desc">${ac.roleScopeHint}</div>
                </div>

                <div class="domain-groups">
                  ${DOMAIN_ORDER.map((domain) => {
                    const defs = PERMISSIONS_CATALOG.filter((p) => p.domain === domain);
                    const grantedCount = defs.filter((d) =>
                      selectedRole.isSystemAdmin ? true : selectedRole.permissions.includes(d.key)
                    ).length;
                    return html`
                      <div class="domain-block">
                        <div class="domain-block-head">
                          <div class="domain-block-title">
                            <span>${domainLabel(domain, t)}</span>
                            <app-badge variant="default" size="sm">
                              ${grantedCount}/${defs.length}
                            </app-badge>
                          </div>
                          ${canManage && !selectedRole.isSystemAdmin
                            ? html`
                                <div class="domain-block-actions">
                                  <app-button
                                    variant="ghost"
                                    size="sm"
                                    @click="${() => this.setDomainPermissionsForRole(selectedRole, domain, true)}"
                                  >
                                    ${ac.selectAllDomain}
                                  </app-button>
                                  <app-button
                                    variant="ghost"
                                    size="sm"
                                    @click="${() => this.setDomainPermissionsForRole(selectedRole, domain, false)}"
                                  >
                                    ${ac.clearDomain}
                                  </app-button>
                                </div>
                              `
                            : ''}
                        </div>
                        <div class="perm-grid">
                          ${defs.map((def) => {
                            const granted = selectedRole.isSystemAdmin || selectedRole.permissions.includes(def.key);
                            const effectiveScope = selectedRole.isSystemAdmin
                              ? 'any'
                              : getEffectiveRoleScope(def.key, selectedRole.permissionScopes);
                            return html`
                              <div class="perm-cell ${granted ? 'is-granted' : ''}">
                                <app-checkbox
                                  .checked="${granted}"
                                  ?disabled="${!canManage || selectedRole.isSystemAdmin}"
                                  label="${nounLabel(def.noun, t)} · ${verbLabel(def.verb, t)}"
                                  @change="${(e: CustomEvent<{ checked: boolean }>) =>
                                    this.toggleRolePermission(selectedRole, def.key, Boolean(e.detail?.checked))}"
                                ></app-checkbox>
                                <div class="perm-cell-sub">
                                  <span class="perm-key-mono">${def.key}</span>
                                  <div class="perm-sub-badges">
                                    ${def.projectFinance
                                      ? html`<app-badge variant="warning" size="sm">${ac.projectFinanceBadge}</app-badge>`
                                      : ''}
                                    ${granted && def.supportsOwnership && !selectedRole.isSystemAdmin
                                      ? html`
                                          <div class="scope-toggle" title="${ac.scopeOwnershipTooltip}">
                                            <button
                                              type="button"
                                              class="scope-btn ${effectiveScope === 'any' ? 'is-active' : ''}"
                                              ?disabled="${!canManage}"
                                              @click="${() => this.setRolePermissionScope(selectedRole, def.key, 'any')}"
                                            >
                                              ${ac.scopeAllRecords}
                                            </button>
                                            <button
                                              type="button"
                                              class="scope-btn is-own ${effectiveScope === 'own' ? 'is-active' : ''}"
                                              ?disabled="${!canManage}"
                                              @click="${() => this.setRolePermissionScope(selectedRole, def.key, 'own')}"
                                            >
                                              ${ac.scopeOwnRecords}
                                            </button>
                                          </div>
                                        `
                                      : ''}
                                  </div>
                                </div>
                              </div>
                            `;
                          })}
                        </div>
                      </div>
                    `;
                  })}
                </div>
              </app-section-card>
            `
          : ''}
      </div>

      ${this.renderRoleModal(t)}
      ${this.renderDeleteConfirm(t)}
    `;
  }

  private renderRoleModal(t: ReturnType<typeof getTranslation>) {
    const ac = t.viewTexts.accessControl;
    const editingRole = this.editingRoleId
      ? this.policy.applicationRoles.find((r) => r.id === this.editingRoleId)
      : null;

    return html`
      <app-modal
        ?open="${this.roleModalOpen}"
        size="lg"
        caption="${this.editingRoleId ? ac.modalRoleEdit : ac.modalRoleCreate}"
        @close="${() => (this.roleModalOpen = false)}"
      >
        <div class="modal-form-stack">
          ${this.formError ? html`<div class="form-error-box">${this.formError}</div>` : ''}
          <app-form-grid columns="2">
            <app-input
              label="${ac.roleCodeLabel}"
              .value="${this.formCode}"
              ?disabled="${Boolean(editingRole?.isSystem)}"
              @input="${(e: CustomEvent) => (this.formCode = eventValue(e))}"
            ></app-input>

            <app-switch
              size="md"
              frame="transparent"
              field-label-style="ghost"
              field-label="${ac.roleScopeLabel}"
              label="${ac.roleScopeLabel}"
              .checked="${this.formAllProjects}"
              ?disabled="${Boolean(editingRole?.isSystemAdmin)}"
              @change="${(e: CustomEvent<{ checked: boolean }>) => {
                this.formAllProjects = Boolean(e.detail?.checked);
              }}"
            ></app-switch>

            <app-input
              label="${ac.roleNameLabel}"
              .value="${this.formName}"
              @input="${(e: CustomEvent) => (this.formName = eventValue(e))}"
            ></app-input>

            <app-input
              label="${ac.roleNameEnLabel}"
              .value="${this.formNameEn}"
              @input="${(e: CustomEvent) => (this.formNameEn = eventValue(e))}"
            ></app-input>

            <div class="col-span-2">
              <app-textarea
                label="${ac.roleDescLabel}"
                rows="3"
                .value="${this.formDesc}"
                @input="${(e: CustomEvent) => (this.formDesc = eventValue(e))}"
              ></app-textarea>
            </div>
          </app-form-grid>
        </div>

        <div slot="footer">
          <app-button variant="ghost" @click="${() => (this.roleModalOpen = false)}">
            ${t.common.cancel}
          </app-button>
          <app-button variant="primary" @click="${() => this.saveRoleModal(t)}">
            ${t.common.save}
          </app-button>
        </div>
      </app-modal>
    `;
  }

  private renderDeleteConfirm(t: ReturnType<typeof getTranslation>) {
    const deleteRole = this.confirmDeleteRoleId
      ? this.policy.applicationRoles.find((r) => r.id === this.confirmDeleteRoleId)
      : null;
    const dlgDelete = t.viewTexts.confirmDialogs.rbacRoleDelete;
    const secLabels = t.viewTexts.confirmSectionLabels;

    return html`
      <app-confirm-dialog
        ?open="${Boolean(deleteRole)}"
        variant="danger"
        icon="trash"
        caption="${dlgDelete.title}"
        action="${deleteRole ? dlgDelete.action(roleLabel(deleteRole, t), deleteRole.code) : ''}"
        result="${dlgDelete.result}"
        actionLabel="${secLabels.action}"
        resultLabel="${secLabels.result}"
        cancelLabel="${t.common.cancel}"
        confirmLabel="${t.common.delete}"
        @confirm="${() => {
          if (this.confirmDeleteRoleId) {
            store.deleteApplicationRole(this.confirmDeleteRoleId);
          }
          this.confirmDeleteRoleId = null;
        }}"
        @cancel="${() => (this.confirmDeleteRoleId = null)}"
      ></app-confirm-dialog>
    `;
  }
}
