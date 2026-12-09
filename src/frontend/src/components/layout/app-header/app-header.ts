import { LitElement, html, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import styles from './app-header.css';
import { eventValue } from '../../common/event-value';
import {
  iconBell,
  iconCommand,
  iconContrast,
  iconHeart,
  iconMenu,
  iconMoon,
  iconRefreshCw,
  iconSearch,
  iconShieldCheck,
  iconSun,
  iconTerminal,
  iconZap,
} from '../../common/icons';
import '../../common/app-button/app-button';
import '../../common/app-split-button/app-split-button';
import '../../common/app-search-input/app-search-input';
import { MenuItem } from '../../common/app-menu/app-menu';
import type { ThemeMode } from '../../../types';
import type { ButtonSize } from '../../common/app-button/app-button';
import '../../common/app-entity-emblem/app-entity-emblem';
import type { EntityEmblemKind } from '../../common/app-entity-emblem/app-entity-emblem';

const THEME_ORDER: ThemeMode[] = ['dark', 'light', 'cyberpunk', 'matrix', 'barbie', 'high-contrast'];

/** The graphic identity of a theme (the same icons the header button uses). */
function themeGlyph(theme: ThemeMode, px: number): TemplateResult {
  switch (theme) {
    case 'dark':
      return iconMoon(px);
    case 'light':
      return iconSun(px);
    case 'cyberpunk':
      return iconZap(px);
    case 'matrix':
      return iconTerminal(px);
    case 'barbie':
      return iconHeart(px);
    default:
      return iconContrast(px);
  }
}

const DETAIL_ENTITY_MAP: Record<string, EntityEmblemKind> = {
  'project-detail': 'project',
  'task-detail': 'task',
  'company-detail': 'company',
  'counterparty-detail': 'counterparty',
  'contract-detail': 'contract',
  'employee-detail': 'employee',
  'reminder-detail': 'reminder',
};

@customElement('app-header')
export class AppHeader extends LitElement {
  // canonical control scale for every control in the header; md default keeps the
  // historical 38px controls pixel-identical. Reflected so :host.size-* rules apply
  @property({ type: String, reflect: true }) size: ButtonSize = 'md';

  @state() private activeView = store.activeView;
  @state() private selectedProjectId = store.selectedProjectId;
  @state() private detailProjectId = store.detailProjectId;
  @state() private detailContractId = store.detailContractId;
  @state() private detailTaskId = store.detailTaskId;
  @state() private detailCompanyId = store.detailCompanyId;
  @state() private detailCounterpartyId = store.detailCounterpartyId;
  @state() private detailEmployeeId = store.detailEmployeeId;
  @state() private detailReminderId = store.detailReminderId;
  @state() private searchQuery = store.searchQuery;
  @state() private currentLang = store.customization.language;
  @state() private theme = store.customization.theme;
  @state() private activityCount = store.activityLog.length;
  @state() private aiBusyCount = store.aiBusyCount;
  @state() private impersonatingFromUserId = store.impersonatingFromUserId;

  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.syncState();
    this.unsubscribe = store.subscribe(() => {
      this.syncState();
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  private syncState() {
    this.activeView = store.activeView;
    this.selectedProjectId = store.selectedProjectId;
    this.detailProjectId = store.detailProjectId;
    this.detailContractId = store.detailContractId;
    this.detailTaskId = store.detailTaskId;
    this.detailCompanyId = store.detailCompanyId;
    this.detailCounterpartyId = store.detailCounterpartyId;
    this.detailEmployeeId = store.detailEmployeeId;
    this.detailReminderId = store.detailReminderId;
    this.searchQuery = store.searchQuery;
    this.currentLang = store.customization.language;
    this.theme = store.customization.theme;
    this.activityCount = store.activityLog.length;
    this.aiBusyCount = store.aiBusyCount;
    this.impersonatingFromUserId = store.impersonatingFromUserId;
  }

  private openCommandPalette() {
    window.dispatchEvent(new CustomEvent('pf-open-command-palette'));
  }

  private handleThemeSelect(e: CustomEvent) {
    e.stopPropagation();
    const id = String((e.detail as { id?: string })?.id || '');
    if (id === 'interface-settings') {
      store.setActiveView('interface-settings');
      return;
    }
    if (id) store.setTheme(id as ThemeMode);
  }

  private handleLangSelect(e: CustomEvent) {
    e.stopPropagation();
    const id = String((e.detail as { id?: string })?.id || '');
    if (id === 'ru' || id === 'en') store.setLanguage(id);
  }

  render() {
    const t = getTranslation(this.currentLang);
    const activeProject = store.projects.find((p) => p.id === this.selectedProjectId);
    const projectName = activeProject ? activeProject.name : t.common.all;
    const detailProject =
      this.activeView === 'project-detail'
        ? store.projects.find((p) => p.id === this.detailProjectId)
        : undefined;
    const detailContract =
      this.activeView === 'contract-detail'
        ? store.contracts.find((c) => c.id === this.detailContractId)
        : undefined;
    const detailTask =
      this.activeView === 'task-detail'
        ? store.tasks.find((tk) => tk.id === this.detailTaskId)
        : undefined;
    const detailCompany =
      this.activeView === 'company-detail'
        ? store.companies.find((c) => c.id === this.detailCompanyId)
        : undefined;
    const detailCounterparty =
      this.activeView === 'counterparty-detail'
        ? store.counterparties.find((c) => c.id === this.detailCounterpartyId)
        : undefined;
    const detailEmployee =
      this.activeView === 'employee-detail'
        ? store.users.find((u) => u.id === this.detailEmployeeId)
        : undefined;
    const detailReminder =
      this.activeView === 'reminder-detail'
        ? store.reminders.find((r) => r.id === this.detailReminderId)
        : undefined;

    const viewNames: Record<string, string> = {
      dashboard: t.navigation.dashboard,
      projects: t.navigation.projects,
      'project-detail': detailProject ? `${detailProject.key} · ${detailProject.name}` : t.navigation.projects,
      kanban: t.navigation.kanban,
      'task-detail': detailTask ? `${detailTask.id} · ${detailTask.title}` : t.navigation.kanban,
      'knowledge-base': t.navigation.knowledgeBase,
      blog: t.navigation.blog,
      documents: t.navigation.documents,
      reminders: t.navigation.reminders,
      'reminder-detail': detailReminder ? detailReminder.title : t.navigation.reminders,
      directories: t.navigation.directories,
      'project-chat': t.navigation.projectChat,
      grid: t.navigation.grid,
      calendar: t.navigation.calendar,
      companies: t.navigation.companies,
      'company-detail': detailCompany ? detailCompany.name : t.navigation.companies,
      employees: t.navigation.employees,
      'employee-detail': detailEmployee ? detailEmployee.name : t.navigation.employees,
      counterparties: t.navigation.counterparties,
      'counterparty-detail': detailCounterparty
        ? detailCounterparty.name
        : t.navigation.counterparties,
      contacts: t.viewTexts.contacts.pageTitle,
      contracts: t.navigation.contracts,
      'contract-detail': detailContract ? `${detailContract.number} · ${detailContract.title}` : t.navigation.contracts,
      settings: t.navigation.settings,
      'interface-settings': t.navigation.interfaceSettings,
      'profile-settings': t.profileSettings.crumbLabel,
      'access-control': t.navigation.accessControl,
      storybook: t.navigation.storybook,
      'design-tokens': t.navigation.designTokens,
      'material-icons': t.navigation.materialIcons,
    };

    const detailEntity = DETAIL_ENTITY_MAP[this.activeView];

    const langItems: MenuItem[] = (['ru', 'en'] as const).map((lg) => ({
      id: lg,
      label: t.viewTexts.header.langNames[lg],
      checked: lg === this.currentLang,
    }));

    const themeItems: MenuItem[] = [
      ...THEME_ORDER.map((th) => ({
        id: th,
        label: t.viewTexts.header.themeNames[th],
        icon: themeGlyph(th, 16),
        checked: th === this.theme,
      })),
      { id: 'theme-menu-divider', label: '', divider: true },
      {
        id: 'interface-settings',
        label: t.viewTexts.header.interfaceSettingsMenu,
      },
    ];
    const themeIcon = this.theme === 'high-contrast'
      ? iconContrast(16)
      : this.theme === 'barbie'
      ? iconHeart(16)
      : this.theme === 'matrix'
      ? iconTerminal(16)
      : this.theme === 'cyberpunk'
      ? iconZap(16)
      : this.theme === 'dark'
      ? iconSun(16)
      : iconMoon(16);

    return html`
      <header class="header-container">
        <div class="left-zone">
          <button
            class="mobile-menu-btn"
            @click="${() => store.toggleSidebar()}"
            aria-label="Toggle Navigation"
          >
            ${iconMenu(18)}
          </button>
          <div class="breadcrumbs">
            <span class="crumb-root">${t.navigation.projects}</span>
            <span class="crumb-separator">/</span>
            <span class="crumb-root">${projectName}</span>
            <span class="crumb-separator">/</span>
            <span class="crumb-current">
              ${detailEntity
                ? html`<app-entity-emblem
                    entity="${detailEntity}"
                    size="xs"
                    .color="${detailProject?.color || ''}"
                  ></app-entity-emblem>`
                : ''}
              <span class="crumb-current-text">${viewNames[this.activeView] || this.activeView}</span>
            </span>
          </div>
        </div>

        <div class="right-zone">
          <app-search-input
            size="${this.size}"
            placeholder="${t.common.search}"
            .value="${this.searchQuery}"
            @input="${(e: CustomEvent) => store.setSearchQuery(eventValue(e))}"
          >
            <span slot="icon">${iconSearch(14)}</span>
          </app-search-input>

          <button
            type="button"
            class="cmd-k-btn"
            title="${t.viewTexts.header.searchPlaceholder}"
            @click="${() => this.openCommandPalette()}"
          >
            ${iconCommand(14)}
            <span class="cmd-k-kbd">${t.viewTexts.header.searchShortcutHint}</span>
          </button>

          ${this.aiBusyCount > 0
            ? html`
                <div class="ai-busy-chip" title="${t.viewTexts.ai.busyLabel(this.aiBusyCount)}">
                  <span class="ai-busy-spin">${iconRefreshCw(14)}</span>
                  <span>${t.viewTexts.ai.busyLabel(this.aiBusyCount)}</span>
                </div>
              `
            : ''}

          <!-- Theme split button: the main button cycles the themes sequentially as
             before (icon only), the chevron menu picks a theme directly — icon plus
             its name, the current one checked. -->
          <app-split-button
            variant="secondary"
            size="${this.size}"
            icon-only
            .label="${''}"
            .items="${themeItems}"
            @primary-click="${() => store.toggleTheme()}"
            @select="${this.handleThemeSelect}"
          >
            <span slot="start">${themeIcon}</span>
          </app-split-button>

          <!-- Language split button: the main button cycles languages sequentially as
             before (the current code), the chevron menu picks a language directly. -->
          <app-split-button
            variant="secondary"
            size="${this.size}"
            .label="${this.currentLang.toUpperCase()}"
            .items="${langItems}"
            @primary-click="${() =>
              store.setLanguage(getTranslation(this.currentLang).common.otherLang as 'en' | 'ru')}"
            @select="${this.handleLangSelect}"
          >
          </app-split-button>

          <!-- Activity log toggle as a canonical icon-only secondary control; the badge
               dot indicator rides in the end slot, positioned off the button host -->
          <app-button
            class="activity-btn"
            variant="secondary"
            size="${this.size}"
            icon-only
            title="${t.activity.title}"
            aria-label="Activity Log"
            @click="${() => store.toggleActivityPanel()}"
          >
            <span slot="start">${iconBell(16)}</span>
            ${this.activityCount > 0 ? html`<span slot="end" class="badge-dot"></span>` : ''}
          </app-button>

          ${this.impersonatingFromUserId
            ? html`
                <app-button
                  variant="secondary"
                  size="${this.size}"
                  @click="${() => store.returnToOriginalUser()}"
                >
                  <span slot="start">${iconShieldCheck(15)}</span>
                  <span>${t.viewTexts.sidebar.returnAdminBadge}</span>
                </app-button>
              `
            : ''}
        </div>
      </header>
    `;
  }
}
