import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { PermissionDefinition, RbacDomain, RbacPolicyState } from '../../../types';
import { PERMISSIONS_CATALOG } from '../../../domain/rbac';
import { getTranslation } from '../../../i18n';
import { eventValue } from '../event-value';
import { DOMAIN_ORDER, domainLabel, nounLabel, verbLabel } from '../rbac-labels';
import '../app-badge/app-badge';
import '../app-empty-state/app-empty-state';
import '../app-filter-bar/app-filter-bar';
import '../app-section-card/app-section-card';
import styles from './app-rbac-permissions.css';

/**
 * RBAC tab: read-only permissions catalog. Search, domain and scope filters, and
 * the table of permission keys with ASP.NET policy constants and granting roles.
 * Self-subscribed to the store.
 */
@customElement('app-rbac-permissions')
export class AppRbacPermissions extends LitElement {
  @state() private currentLang = store.customization.language;
  @state() private policy: RbacPolicyState = store.rbacPolicy;
  @state() private permSearch: string = '';
  @state() private permDomainFilter: string = 'all';
  @state() private permScopeFilter: string = 'all';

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
  }

  render() {
    const t = getTranslation(this.currentLang);
    const ac = t.viewTexts.accessControl;
    const q = this.permSearch.trim().toLowerCase();
    const filtered = PERMISSIONS_CATALOG.filter((p) => {
      if (this.permDomainFilter !== 'all' && p.domain !== this.permDomainFilter) return false;
      if (this.permScopeFilter !== 'all' && p.scopeSupport !== this.permScopeFilter) return false;
      if (!q) return true;
      const hay = `${p.key} ${p.aspNetConstant} ${domainLabel(p.domain, t)} ${nounLabel(p.noun, t)} ${verbLabel(p.verb, t)}`.toLowerCase();
      return hay.includes(q);
    });

    const scopeLabel = (s: PermissionDefinition['scopeSupport']) =>
      s === 'global' ? ac.scopeGlobal : s === 'project' ? ac.scopeProject : ac.scopeBoth;

    return html`
      <app-section-card caption="${ac.tabPermissions}">
        <div class="catalog-toolbar">
          <app-filter-bar
            style="--filter-search-min: 280px; --filter-search-max: 320px;"
            placeholder="${ac.searchPermissionsPlaceholder}"
            .searchValue="${this.permSearch}"
            .filters="${[
              {
                key: 'domain',
                value: this.permDomainFilter,
                options: [
                  { value: 'all', label: ac.filterAllDomains },
                  ...DOMAIN_ORDER.map((d) => ({ value: d, label: domainLabel(d, t) })),
                ],
              },
              {
                key: 'scope',
                value: this.permScopeFilter,
                options: [
                  { value: 'all', label: ac.filterAllScopes },
                  { value: 'global', label: ac.scopeGlobal },
                  { value: 'project', label: ac.scopeProject },
                  { value: 'both', label: ac.scopeBoth },
                ],
              },
            ]}"
            @search-change="${(e: CustomEvent<{ value: string }>) => {
              this.permSearch = eventValue(e);
            }}"
            @filter-change="${(e: CustomEvent<{ key: string; value: string }>) => {
              if (e.detail.key === 'domain') this.permDomainFilter = e.detail.value;
              if (e.detail.key === 'scope') this.permScopeFilter = e.detail.value;
            }}"
          ></app-filter-bar>
        </div>

        ${filtered.length === 0
          ? html`<app-empty-state caption="${t.common.empty}"></app-empty-state>`
          : html`
              <div class="matrix-scroll">
                <table class="matrix-table">
                  <thead>
                    <tr>
                      <th class="col-perm">${ac.thPermissionKey}</th>
                      <th>${ac.thDomainNoun}</th>
                      <th>${ac.thVerb}</th>
                      <th>${ac.thScope}</th>
                      <th>${ac.thAspNetPolicy}</th>
                      <th>${ac.thGrantedIn}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered.map((def) => {
                      const grantedRoles = this.policy.applicationRoles.filter(
                        (r) => r.isSystemAdmin || r.permissions.includes(def.key)
                      );
                      return html`
                        <tr>
                          <td class="col-perm">
                            <span class="mono-cell">${def.key}</span>
                          </td>
                          <td>
                            ${domainLabel(def.domain, t)} · ${nounLabel(def.noun, t)}
                          </td>
                          <td>${verbLabel(def.verb, t)}</td>
                          <td>
                            <app-badge
                              variant="${def.scopeSupport === 'both' ? 'accent' : def.scopeSupport === 'project' ? 'info' : 'default'}"
                              size="sm"
                            >
                              ${scopeLabel(def.scopeSupport)}
                            </app-badge>
                          </td>
                          <td>
                            <span class="mono-cell">${def.aspNetConstant}</span>
                          </td>
                          <td>
                            <div class="roles-chip-list">
                              ${grantedRoles.map(
                                (r) => html`<app-badge variant="default" size="sm">${r.code}</app-badge>`
                              )}
                            </div>
                          </td>
                        </tr>
                      `;
                    })}
                  </tbody>
                </table>
              </div>
            `}
      </app-section-card>
    `;
  }
}
