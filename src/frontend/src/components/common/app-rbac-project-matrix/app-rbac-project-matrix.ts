import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { RbacPolicyState, RecordOwnershipScope } from '../../../types';
import {
  PROJECT_CAPABLE_PERMISSION_KEYS,
  PERMISSIONS_CATALOG,
  ProjectRoleTemplateKind,
  getEffectiveRoleScope,
  getProjectRolePolicyEntry,
} from '../../../domain/rbac';
import { getTranslation } from '../../../i18n';
import { iconPlus, iconX } from '../icons';
import { eventValue } from '../event-value';
import {
  DOMAIN_ORDER,
  dirLabel,
  domainLabel,
  nounLabel,
  projectRoleRecords,
  projectTypeRecords,
  verbLabel,
} from '../rbac-labels';
import '../app-badge/app-badge';
import '../app-button/app-button';
import '../app-checkbox/app-checkbox';
import '../app-form-grid/app-form-grid';
import '../app-input/app-input';
import '../app-modal/app-modal';
import '../app-section-card/app-section-card';
import '../app-select/app-select';
import styles from './app-rbac-project-matrix.css';

/**
 * RBAC tab: Project Type × Project Role permission matrix. Type selector, copy
 * policies between types, add-role-to-type modal (existing role link or new role
 * from template), checkbox cells with ownership scope chips, and role column
 * removal. Self-subscribed to the store.
 */
@customElement('app-rbac-project-matrix')
export class AppRbacProjectMatrix extends LitElement {
  @state() private currentLang = store.customization.language;
  @state() private policy: RbacPolicyState = store.rbacPolicy;
  @state() private selectedProjectType: string = 'commercial';
  @state() private copySourceType: string = 'internal';

  // Add project role to project type modal state
  @state() private addTypeRoleModalOpen = false;
  @state() private addTypeRoleMode: 'existing' | 'new' = 'existing';
  @state() private addTypeExistingRoleCode = '';
  @state() private addTypeNewRoleCode = '';
  @state() private addTypeNewRoleName = '';
  @state() private addTypeNewRoleNameEn = '';
  @state() private addTypeNewRoleTemplate: ProjectRoleTemplateKind = 'specialist';
  @state() private addTypeRoleError = '';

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
    const projectTypes = projectTypeRecords().map((r) => r.code || r.id);
    if (projectTypes.length > 0 && !projectTypes.includes(this.selectedProjectType)) {
      this.selectedProjectType = projectTypes[0];
    }
  }

  private toggleProjectMatrixPermission(projectRoleCode: string, permKey: string, checked: boolean) {
    const entry = getProjectRolePolicyEntry(this.policy, this.selectedProjectType, projectRoleCode);
    const current = entry?.permissions || [];
    const next = checked
      ? Array.from(new Set([...current, permKey]))
      : current.filter((p) => p !== permKey);
    const nextScopes = { ...(entry?.permissionScopes || {}) };
    if (!checked) {
      delete nextScopes[permKey];
    }
    store.setProjectRolePermissions(this.selectedProjectType, projectRoleCode, next, nextScopes);
  }

  private toggleProjectMatrixScope(projectRoleCode: string, permKey: string) {
    const entry = getProjectRolePolicyEntry(this.policy, this.selectedProjectType, projectRoleCode);
    const currentPerms = entry?.permissions || [];
    if (!currentPerms.includes(permKey)) return;
    const currentScope = getEffectiveRoleScope(permKey, entry?.permissionScopes);
    const nextScope: RecordOwnershipScope = currentScope === 'own' ? 'any' : 'own';
    store.setProjectRolePermissions(this.selectedProjectType, projectRoleCode, currentPerms, {
      ...(entry?.permissionScopes || {}),
      [permKey]: nextScope,
    });
  }

  private openAddRoleToTypeModal() {
    const activeRoles = store.getProjectRolesForType(this.selectedProjectType);
    const unusedRoles = projectRoleRecords().filter((r) => !activeRoles.includes(r.code || r.id));
    this.addTypeRoleMode = unusedRoles.length > 0 ? 'existing' : 'new';
    this.addTypeExistingRoleCode = unusedRoles[0] ? unusedRoles[0].code || unusedRoles[0].id : '';
    this.addTypeNewRoleCode = '';
    this.addTypeNewRoleName = '';
    this.addTypeNewRoleNameEn = '';
    this.addTypeNewRoleTemplate = 'specialist';
    this.addTypeRoleError = '';
    this.addTypeRoleModalOpen = true;
  }

  private saveAddRoleToTypeModal(t: ReturnType<typeof getTranslation>) {
    if (this.addTypeRoleMode === 'existing') {
      if (!this.addTypeExistingRoleCode) {
        this.addTypeRoleError = t.common.required;
        return;
      }
      const res = store.addProjectRoleToType(this.selectedProjectType, {
        existingRoleCode: this.addTypeExistingRoleCode,
        template: this.addTypeNewRoleTemplate,
      });
      if (res.ok) {
        this.addTypeRoleModalOpen = false;
      }
      return;
    }

    if (!this.addTypeNewRoleCode.trim() || !this.addTypeNewRoleName.trim()) {
      this.addTypeRoleError = t.common.required;
      return;
    }
    const res = store.addProjectRoleToType(this.selectedProjectType, {
      code: this.addTypeNewRoleCode,
      name: this.addTypeNewRoleName,
      nameEn: this.addTypeNewRoleNameEn,
      template: this.addTypeNewRoleTemplate,
    });
    if (res.ok) {
      this.addTypeRoleModalOpen = false;
    }
  }

  render() {
    const t = getTranslation(this.currentLang);
    const ac = t.viewTexts.accessControl;
    const canManage = store.can('system:rbac:manage');
    const projectTypes = projectTypeRecords();
    const rolesForType = store.getProjectRolesForType(this.selectedProjectType);
    const typeOptions = projectTypes.map((pt) => {
      const code = pt.code || pt.id;
      return {
        value: code,
        label: dirLabel(code, 'project_types', t),
      };
    });
    const otherTypeOptions = typeOptions.filter((o) => o.value !== this.selectedProjectType);
    const copySource = otherTypeOptions.some((o) => o.value === this.copySourceType)
      ? this.copySourceType
      : otherTypeOptions[0]?.value || '';

    const capableDefs = PERMISSIONS_CATALOG.filter((p) => PROJECT_CAPABLE_PERMISSION_KEYS.includes(p.key));

    return html`
      <app-section-card
        caption="${ac.tabProjectRoles}"
        subtitle="${dirLabel(this.selectedProjectType, 'project_types', t)}"
      >
        <div class="matrix-controls">
          <div class="matrix-control-group">
            <div class="matrix-select-box">
              <app-select
                label="${ac.projectTypeSelectLabel}"
                .options="${typeOptions}"
                .value="${this.selectedProjectType}"
                @change="${(e: CustomEvent<{ value: string }>) => {
                  this.selectedProjectType = eventValue(e);
                }}"
              ></app-select>
            </div>
            <app-badge variant="info" size="md">
              ${ac.typeRolesCountBadge(rolesForType.length)}
            </app-badge>
            ${canManage
              ? html`
                  <app-button
                    variant="primary"
                    size="md"
                    @click="${() => this.openAddRoleToTypeModal()}"
                  >
                    <span slot="icon-start">${iconPlus(15)}</span>
                    <span>${ac.btnAddRoleToType}</span>
                  </app-button>
                `
              : ''}
          </div>

          ${canManage && otherTypeOptions.length > 0
            ? html`
                <div class="matrix-control-group">
                  <div class="matrix-select-box">
                    <app-select
                      label="${ac.copyFromTypeLabel}"
                      .options="${otherTypeOptions}"
                      .value="${copySource}"
                      @change="${(e: CustomEvent<{ value: string }>) => {
                        this.copySourceType = eventValue(e);
                      }}"
                    ></app-select>
                  </div>
                  <app-button
                    variant="secondary"
                    size="md"
                    @click="${() => store.copyProjectTypePolicies(copySource, this.selectedProjectType)}"
                  >
                    ${ac.applyCopyBtn}
                  </app-button>
                </div>
              `
            : ''}
        </div>

        <div class="matrix-hint">${ac.projectMatrixHint}</div>

        <div class="matrix-scroll">
          <table class="matrix-table">
            <thead>
              <tr>
                <th class="col-perm">${ac.thPermissionKey}</th>
                ${rolesForType.map((prCode) => {
                  const roleColor = store.getProjectRoleColor(prCode);
                  return html`
                    <th>
                      <div class="matrix-role-head">
                        <span
                          class="matrix-role-dot"
                          style="--role-dot-color: ${roleColor};"
                        ></span>
                        <span>${store.getProjectRoleLabel(prCode, t)}</span>
                        ${canManage && rolesForType.length > 1
                          ? html`
                              <button
                                type="button"
                                class="matrix-role-remove"
                                title="${ac.removeRoleFromTypeTitle}"
                                @click="${() => store.removeProjectRoleFromType(this.selectedProjectType, prCode)}"
                              >
                                ${iconX(12)}
                              </button>
                            `
                          : ''}
                      </div>
                    </th>
                  `;
                })}
              </tr>
            </thead>
            <tbody>
              ${DOMAIN_ORDER.map((domain) => {
                const domainDefs = capableDefs.filter((d) => d.domain === domain);
                if (domainDefs.length === 0) return '';
                return html`
                  <tr class="domain-divider">
                    <td colspan="${rolesForType.length + 1}">${domainLabel(domain, t)}</td>
                  </tr>
                  ${domainDefs.map(
                    (def) => html`
                      <tr>
                        <td class="col-perm">
                          <div class="matrix-perm-title">
                            <span>${nounLabel(def.noun, t)} · ${verbLabel(def.verb, t)}</span>
                            <div class="perm-sub-badges">
                              ${def.projectFinance
                                ? html`<app-badge variant="warning" size="sm">${ac.projectFinanceBadge}</app-badge>`
                                : ''}
                              ${def.supportsOwnership
                                ? html`<app-badge variant="default" size="sm">${ac.supportsOwnershipBadge}</app-badge>`
                                : ''}
                            </div>
                          </div>
                          <div class="perm-key-mono">${def.key}</div>
                        </td>
                        ${rolesForType.map((prCode) => {
                          const entry = getProjectRolePolicyEntry(
                            this.policy,
                            this.selectedProjectType,
                            prCode
                          );
                          const perms = entry?.permissions || [];
                          const checked = perms.includes(def.key);
                          const scope = getEffectiveRoleScope(def.key, entry?.permissionScopes);
                          return html`
                            <td class="matrix-check-cell">
                              <div class="matrix-check-wrap">
                                <app-checkbox
                                  .checked="${checked}"
                                  ?disabled="${!canManage}"
                                  @change="${(e: CustomEvent<{ checked: boolean }>) =>
                                    this.toggleProjectMatrixPermission(
                                      prCode,
                                      def.key,
                                      Boolean(e.detail?.checked)
                                    )}"
                                ></app-checkbox>
                                ${checked && def.supportsOwnership
                                  ? html`
                                      <button
                                        type="button"
                                        class="matrix-scope-chip ${scope === 'own' ? 'is-own' : ''}"
                                        title="${ac.scopeOwnershipTooltip}"
                                        ?disabled="${!canManage}"
                                        @click="${() => this.toggleProjectMatrixScope(prCode, def.key)}"
                                      >
                                        ${scope === 'own' ? ac.scopeOwnRecords : ac.scopeAllRecords}
                                      </button>
                                    `
                                  : ''}
                              </div>
                            </td>
                          `;
                        })}
                      </tr>
                    `
                  )}
                `;
              })}
            </tbody>
          </table>
        </div>
      </app-section-card>

      ${this.renderAddTypeRoleModal(t)}
    `;
  }

  private renderAddTypeRoleModal(t: ReturnType<typeof getTranslation>) {
    const ac = t.viewTexts.accessControl;
    const typeLabel = dirLabel(this.selectedProjectType, 'project_types', t);
    const activeRoles = store.getProjectRolesForType(this.selectedProjectType);
    const unusedRoles = projectRoleRecords().filter(
      (r) => !activeRoles.includes(r.code || r.id)
    );
    const existingOptions = unusedRoles.map((r) => {
      const code = r.code || r.id;
      return {
        value: code,
        label: `${store.getProjectRoleLabel(code, t)} (${code})`,
      };
    });
    const templateOptions = [
      { value: 'manager', label: ac.templateManager },
      { value: 'lead', label: ac.templateLead },
      { value: 'specialist', label: ac.templateSpecialist },
      { value: 'viewer', label: ac.templateViewer },
    ];

    return html`
      <app-modal
        ?open="${this.addTypeRoleModalOpen}"
        size="md"
        caption="${ac.modalAddProjectRoleTitle(typeLabel)}"
        @close="${() => (this.addTypeRoleModalOpen = false)}"
      >
        <div class="modal-form-stack">
          ${this.addTypeRoleError ? html`<div class="form-error-box">${this.addTypeRoleError}</div>` : ''}

          <div class="mode-switcher">
            <button
              type="button"
              class="mode-btn ${this.addTypeRoleMode === 'existing' ? 'is-active' : ''}"
              @click="${() => {
                this.addTypeRoleMode = 'existing';
                this.addTypeRoleError = '';
              }}"
            >
              ${ac.roleLinkModeExisting}
            </button>
            <button
              type="button"
              class="mode-btn ${this.addTypeRoleMode === 'new' ? 'is-active' : ''}"
              @click="${() => {
                this.addTypeRoleMode = 'new';
                this.addTypeRoleError = '';
              }}"
            >
              ${ac.roleLinkModeNew}
            </button>
          </div>

          ${this.addTypeRoleMode === 'existing'
            ? unusedRoles.length === 0
              ? html`<div class="mode-hint-box">${ac.noUnusedRolesHint}</div>`
              : html`
                  <app-form-grid columns="1">
                    <app-select
                      label="${ac.selectExistingRoleLabel}"
                      .options="${existingOptions}"
                      .value="${this.addTypeExistingRoleCode}"
                      @change="${(e: CustomEvent) => (this.addTypeExistingRoleCode = eventValue(e))}"
                    ></app-select>

                    <app-select
                      label="${ac.newRoleTemplateLabel}"
                      .options="${templateOptions}"
                      .value="${this.addTypeNewRoleTemplate}"
                      @change="${(e: CustomEvent) => {
                        this.addTypeNewRoleTemplate = (eventValue(e) as ProjectRoleTemplateKind) || 'specialist';
                      }}"
                    ></app-select>
                  </app-form-grid>
                `
            : html`
                <app-form-grid columns="2">
                  <app-input
                    label="${ac.newRoleCodeLabel}"
                    placeholder="foreman"
                    .value="${this.addTypeNewRoleCode}"
                    @input="${(e: CustomEvent) => (this.addTypeNewRoleCode = eventValue(e))}"
                  ></app-input>

                  <app-select
                    label="${ac.newRoleTemplateLabel}"
                    .options="${templateOptions}"
                    .value="${this.addTypeNewRoleTemplate}"
                    @change="${(e: CustomEvent) => {
                      this.addTypeNewRoleTemplate = (eventValue(e) as ProjectRoleTemplateKind) || 'specialist';
                    }}"
                  ></app-select>

                  <app-input
                    label="${ac.newRoleNameRuLabel}"
                    .value="${this.addTypeNewRoleName}"
                    @input="${(e: CustomEvent) => (this.addTypeNewRoleName = eventValue(e))}"
                  ></app-input>

                  <app-input
                    label="${ac.newRoleNameEnLabel}"
                    .value="${this.addTypeNewRoleNameEn}"
                    @input="${(e: CustomEvent) => (this.addTypeNewRoleNameEn = eventValue(e))}"
                  ></app-input>
                </app-form-grid>
              `}
        </div>

        <div slot="footer">
          <app-button variant="ghost" @click="${() => (this.addTypeRoleModalOpen = false)}">
            ${t.common.cancel}
          </app-button>
          <app-button
            variant="primary"
            ?disabled="${this.addTypeRoleMode === 'existing' && unusedRoles.length === 0}"
            @click="${() => this.saveAddRoleToTypeModal(t)}"
          >
            ${t.common.save}
          </app-button>
        </div>
      </app-modal>
    `;
  }
}
