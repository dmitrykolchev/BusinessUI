import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { RbacPolicyState, User } from '../../../types';
import { PERMISSIONS_CATALOG, generateAspNetPolicyConstantsCSharp, isUserSystemAdmin } from '../../../domain/rbac';
import { getTranslation } from '../../../i18n';
import {
  iconCopy,
  iconDownload,
  iconLayers,
  iconLock,
  iconRefreshCw,
  iconShieldCheck,
  iconUsers,
} from '../../common/icons';
import { copyTextToClipboard } from '../../common/rbac-labels';
import '../../common/app-button/app-button';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-kpi-strip/app-kpi-strip';
import '../../common/app-page-header/app-page-header';
import '../../common/app-rbac-roles/app-rbac-roles';
import '../../common/app-rbac-project-matrix/app-rbac-project-matrix';
import '../../common/app-rbac-permissions/app-rbac-permissions';
import '../../common/app-rbac-users-inspector/app-rbac-users-inspector';
import '../../common/app-tab-item/app-tab-item';
import '../../common/app-tabs/app-tabs';
import '../../dashboard/app-metric-card/app-metric-card';
import styles from './app-access-control.css';

type RbacTab = 'roles' | 'project-matrix' | 'permissions' | 'users-inspector';

@customElement('app-access-control')
export class AppAccessControl extends LitElement {
  @state() private currentLang = store.customization.language;
  @state() private policy: RbacPolicyState = store.rbacPolicy;
  @state() private users: User[] = store.users;
  @state() private activeTab: RbacTab = 'roles';

  // Confirm dialogs
  @state() private confirmResetOpen = false;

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
  }

  private exportRbacPolicyJson(t: ReturnType<typeof getTranslation>) {
    const payload = JSON.stringify(this.policy, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `projectflow-rbac-policy-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    store.addNotification('success', t.viewTexts.accessControl.exportedToastTitle, a.download);
  }

  render() {
    const t = getTranslation(this.currentLang);
    const ac = t.viewTexts.accessControl;
    const canManage = store.can('system:rbac:manage');
    const adminsCount = this.users.filter((u) => isUserSystemAdmin(u, this.policy)).length;

    return html`
      <app-page-header
        caption="${t.navigation.accessControl}"
        subtitle="${t.viewTexts.pageSubtitles.accessControl}"
      >
        <span slot="icon">${iconShieldCheck(28)}</span>
        <div slot="actions" class="header-actions">
          <app-button
            variant="secondary"
            size="md"
            @click="${() => this.exportRbacPolicyJson(t)}"
          >
            <span slot="icon-start">${iconDownload(15)}</span>
            <span>${ac.btnExportPolicy}</span>
          </app-button>

          <app-button
            variant="secondary"
            size="md"
            @click="${() => copyTextToClipboard(generateAspNetPolicyConstantsCSharp(), t)}"
          >
            <span slot="icon-start">${iconCopy(15)}</span>
            <span>${ac.btnCopyCSharp}</span>
          </app-button>

          ${canManage
            ? html`
                <app-button
                  variant="ghost"
                  size="md"
                  @click="${() => (this.confirmResetOpen = true)}"
                >
                  <span slot="icon-start">${iconRefreshCw(15)}</span>
                  <span>${ac.btnResetPolicy}</span>
                </app-button>
              `
            : ''}
        </div>
      </app-page-header>

      <app-kpi-strip columns="4">
        <app-metric-card
          size="compact"
          label="${ac.kpiPermissions}"
          value="${String(PERMISSIONS_CATALOG.length)}"
          hint="${ac.kpiPermissionsHint}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${ac.kpiAppRoles}"
          value="${String(this.policy.applicationRoles.length)}"
          hint="${ac.kpiAppRolesHint}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${ac.kpiProjectPolicies}"
          value="${String(this.policy.projectRolePolicies.length)}"
          hint="${ac.kpiProjectPoliciesHint}"
        ></app-metric-card>
        <app-metric-card
          size="compact"
          label="${ac.kpiAdminsCount}"
          value="${String(adminsCount)}"
          hint="${ac.kpiAdminsHint}"
          valueColor="#22c55e"
        ></app-metric-card>
      </app-kpi-strip>

      <div class="tabs-row">
        <app-tabs
          size="md"
          .active="${this.activeTab}"
          @tab-change="${(e: CustomEvent<{ value: string }>) => {
            this.activeTab = e.detail.value as RbacTab;
          }}"
        >
          <app-tab-item value="roles"><span>${ac.tabAppRoles}</span>
            <span slot="start">${iconShieldCheck(15)}</span>
          </app-tab-item>
          <app-tab-item value="project-matrix"><span>${ac.tabProjectRoles}</span>
            <span slot="start">${iconLayers(15)}</span>
          </app-tab-item>
          <app-tab-item value="permissions"><span>${ac.tabPermissions}</span>
            <span slot="start">${iconLock(15)}</span>
          </app-tab-item>
          <app-tab-item value="users-inspector"><span>${ac.tabUsersInspector}</span>
            <span slot="start">${iconUsers(15)}</span>
          </app-tab-item>
        </app-tabs>
      </div>

      ${this.activeTab === 'roles'
        ? html`<app-rbac-roles></app-rbac-roles>`
        : this.activeTab === 'project-matrix'
        ? html`<app-rbac-project-matrix></app-rbac-project-matrix>`
        : this.activeTab === 'permissions'
        ? html`<app-rbac-permissions></app-rbac-permissions>`
        : html`<app-rbac-users-inspector></app-rbac-users-inspector>`}

      ${this.renderConfirmDialogs(t)}
    `;
  }

  private renderConfirmDialogs(t: ReturnType<typeof getTranslation>) {
    const dlgReset = t.viewTexts.confirmDialogs.rbacReset;
    const secLabels = t.viewTexts.confirmSectionLabels;

    return html`
      <app-confirm-dialog
        ?open="${this.confirmResetOpen}"
        variant="warning"
        caption="${dlgReset.title}"
        action="${dlgReset.action}"
        result="${dlgReset.result}"
        actionLabel="${secLabels.action}"
        resultLabel="${secLabels.result}"
        cancelLabel="${t.common.cancel}"
        confirmLabel="${t.viewTexts.accessControl.btnResetPolicy}"
        @confirm="${() => {
          store.resetRbacPolicyToDefaults();
          this.confirmResetOpen = false;
        }}"
        @cancel="${() => (this.confirmResetOpen = false)}"
      ></app-confirm-dialog>
    `;
  }
}
