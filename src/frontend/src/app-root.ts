import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from './state/store';
import { ActiveView } from './types';
import { getTranslation } from './i18n';
import {
  iconDashboard,
  iconKanban,
  iconTable,
  iconCalendar,
  iconAbsence,
  iconEventRepeat,
  iconActivity,
  iconStorybook,
  iconLayers,
  iconSettings,
  iconFolder,
  iconBuilding,
  iconUsers,
  iconHandshake,
  iconFileText,
  iconMessageSquare,
  iconBookOpen,
  iconFolderOpen,
  iconGrid,
  iconDatabase,
  iconBell,
  iconUser,
  iconFeather,
  iconShieldCheck,
} from './components/common/icons';
import './components/layout/app-sidebar/app-sidebar';
import './components/layout/app-sidebar-group/app-sidebar-group';
import './components/layout/app-sidebar-item/app-sidebar-item';
import './components/layout/app-header/app-header';
import './components/common/app-toast/app-toast';
import './components/common/app-activity-panel/app-activity-panel';
import './components/common/app-task-modal/app-task-modal';
import './components/common/app-command-palette/app-command-palette';
import './components/common/app-button/app-button';
import './components/views/app-auth/app-auth';
import './components/views/app-dashboard/app-dashboard';
import { eventValue } from './components/common/event-value';

const VIEW_LOADERS: Record<ActiveView, () => Promise<unknown>> = {
  dashboard: () => Promise.resolve(),
  kanban: () => import('./components/views/app-kanban/app-kanban'),
  'task-detail': () => import('./components/views/app-task-detail/app-task-detail'),
  grid: () =>
    Promise.all([
      import('./components/views/app-task-grid/app-task-grid'),
      import('./components/views/app-data-grid/app-data-grid'),
      import('./components/common/app-data-grid-column/app-data-grid-column'),
    ]),
  calendar: () => import('./components/views/app-calendar/app-calendar'),
  // sidebar entries for absence/production modes open app-calendar in the matching section
  projects: () => import('./components/views/app-projects/app-projects'),
  'project-detail': () => import('./components/views/app-project-detail/app-project-detail'),
  'project-chat': () => import('./components/views/app-project-chat/app-project-chat'),
  'knowledge-base': () => import('./components/views/app-knowledge-base/app-knowledge-base'),
  blog: () => import('./components/views/app-blog/app-blog'),
  documents: () => import('./components/views/app-documents/app-documents'),
  reminders: () => import('./components/views/app-reminders/app-reminders'),
  'reminder-detail': () => import('./components/views/app-reminder-detail/app-reminder-detail'),
  companies: () => import('./components/views/app-companies/app-companies'),
  'company-detail': () => import('./components/views/app-company-detail/app-company-detail'),
  employees: () => import('./components/views/app-employees/app-employees'),
  'employee-detail': () => import('./components/views/app-employee-detail/app-employee-detail'),
  counterparties: () => import('./components/views/app-counterparties/app-counterparties'),
  'counterparty-detail': () =>
    import('./components/views/app-counterparty-detail/app-counterparty-detail'),
  contacts: () => import('./components/views/app-contacts/app-contacts'),
  contracts: () => import('./components/views/app-contracts/app-contracts'),
  'contract-detail': () => import('./components/views/app-contract-detail/app-contract-detail'),
  directories: () => import('./components/views/app-directories/app-directories'),
  settings: () => import('./components/views/app-settings/app-settings'),
  'profile-settings': () => import('./components/views/app-profile-settings/app-profile-settings'),
  'access-control': () => import('./components/views/app-access-control/app-access-control'),
  storybook: () => import('./components/views/app-storybook/app-storybook'),
  'design-tokens': () => import('./components/views/app-design-tokens/app-design-tokens'),
  'material-icons': () => import('./components/views/app-material-icons/app-material-icons'),
  // finance & planning views are not part of this template: keep the Record exhaustive,
  // they are never routed to (sidebar items and render cases removed)
  analytics: () => Promise.resolve(),
  calculations: () => Promise.resolve(),
  'calculation-detail': () => Promise.resolve(),
  invoices: () => Promise.resolve(),
  'invoice-detail': () => Promise.resolve(),
  payments: () => Promise.resolve(),
  'payment-detail': () => Promise.resolve(),
  expenses: () => Promise.resolve(),
  'expense-detail': () => Promise.resolve(),
  'time-tracking': () => Promise.resolve(),
  'timeentry-detail': () => Promise.resolve(),
  requirements: () => Promise.resolve(),
  'requirement-detail': () => Promise.resolve(),
  gantt: () => Promise.resolve(),
};

@customElement('app-root')
export class AppRoot extends LitElement {
  @state() private activeView: ActiveView = store.activeView;
  @state() private sidebarCollapsed: boolean = store.customization.sidebarCollapsed;
  @state() private currentLang = store.customization.language;
  @state() private taskCount = store.tasks.length;
  @state() private requirementsCount = store.requirements.length;
  @state() private chatCount = store.chatMessages.length;
  @state() private knowledgeCount = store.knowledgeArticles.length;
  @state() private blogCount = store.blogPosts.length;
  @state() private documentCount = store.documents.length;
  @state() private dueRemindersCount = store.getDueRemindersCount();
  @state() private isAuthenticated = store.isAuthenticated;
  @state() private currentUserId = store.currentUserId;
  @state() private rbacPolicy = store.rbacPolicy;
  @state() private loadedViews: Set<ActiveView> = new Set(['dashboard']);
  @state() private failedView: ActiveView | null = null;
  @state() private commandPaletteOpen = false;

  private loadingViews: Set<ActiveView> = new Set();
  private unsubscribe?: () => void;

  private handleGlobalKeyDown = (e: KeyboardEvent) => {
    if (!this.isAuthenticated) return;
    if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      this.commandPaletteOpen = !this.commandPaletteOpen;
    }
  };

  private handleOpenCommandPalette = () => {
    if (!this.isAuthenticated) return;
    this.commandPaletteOpen = true;
  };

  connectedCallback() {
    super.connectedCallback();
    this.syncState();

    this.unsubscribe = store.subscribe(() => {
      this.syncState();
    });
    window.addEventListener('keydown', this.handleGlobalKeyDown);
    window.addEventListener('pf-open-command-palette', this.handleOpenCommandPalette);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
    window.removeEventListener('keydown', this.handleGlobalKeyDown);
    window.removeEventListener('pf-open-command-palette', this.handleOpenCommandPalette);
  }

  private syncState() {
    this.activeView = store.activeView;
    this.sidebarCollapsed = store.customization.sidebarCollapsed;
    this.currentLang = store.customization.language;
    this.taskCount = store.tasks.length;
    this.requirementsCount = store.requirements.length;
    this.chatCount = store.chatMessages.length;
    this.knowledgeCount = store.knowledgeArticles.length;
    this.blogCount = store.blogPosts.length;
    this.documentCount = store.documents.length;
    this.dueRemindersCount = store.getDueRemindersCount();
    this.isAuthenticated = store.isAuthenticated;
    this.currentUserId = store.currentUserId;
    this.rbacPolicy = store.rbacPolicy;
    if (this.isAuthenticated) {
      this.ensureViewLoaded(this.activeView);
    }
  }

  private async ensureViewLoaded(view: ActiveView) {
    if (this.loadedViews.has(view) || this.loadingViews.has(view)) return;
    const loader = VIEW_LOADERS[view];
    if (!loader) return;
    this.loadingViews.add(view);
    if (this.failedView === view) {
      this.failedView = null;
    }
    const delays = [350, 900];
    try {
      let lastError: unknown;
      for (let attempt = 0; attempt <= delays.length; attempt++) {
        try {
          await loader();
          const next = new Set(this.loadedViews);
          next.add(view);
          this.loadedViews = next;
          if (this.failedView === view) {
            this.failedView = null;
          }
          return;
        } catch (err) {
          lastError = err;
          if (attempt < delays.length) {
            await new Promise((r) => setTimeout(r, delays[attempt]));
          }
        }
      }
      console.warn(`View "${view}" failed to load after retries:`, lastError);
      this.failedView = view;
    } finally {
      this.loadingViews.delete(view);
    }
  }

  private retryLoadView(view: ActiveView) {
    this.failedView = null;
    void this.ensureViewLoaded(view);
  }

  static styles = css`
    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    :host {
      box-sizing: border-box;
      display: flex;
      width: 100%;
      max-width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: var(--bg-canvas, #090d16);
      color: var(--text-primary, #f8fafc);
    }

    .main-layout {
      flex: 1;
      display: flex;
      flex-direction: column;
      height: 100%;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
    }

    .content-area {
      flex: 1;
      position: relative;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      min-width: 0;
      width: 100%;
    }

    .view-loader {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.75rem;
      color: var(--text-muted, #64748b);
      font-size: 0.875rem;
    }

    .view-loader-actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .spinner {
      width: 28px;
      height: 28px;
      border: 2.5px solid var(--border-subtle, #1e293b);
      border-top-color: var(--accent-primary, #6366f1);
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
    }

    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
  
:host([hidden]) {
  display: none;
}
`;

  render() {
    if (!this.isAuthenticated) {
      return html`
        <app-auth></app-auth>
        <app-toast></app-toast>
      `;
    }

    const t = getTranslation(this.currentLang);
    const isViewReady = this.loadedViews.has(this.activeView);

    void this.currentUserId;
    void this.rbacPolicy;

    const showPlanningGroup =
      store.canView('grid') || store.canView('calendar');
    const showDirectoryGroup =
      store.canView('companies') ||
      store.canView('employees') ||
      store.canView('counterparties') ||
      store.canView('contacts') ||
      store.canView('contracts') ||
      store.canView('directories');
    const showActivity = store.canView('settings') || store.canView('access-control') || store.canInAnyProject('workspace:project:view');
    const showSystemGroup =
      showActivity ||
      store.canView('access-control') ||
      store.canView('storybook') ||
      store.canView('material-icons') ||
      store.canView('design-tokens') ||
      store.canView('settings');

    return html`
      <app-sidebar
        ?collapsed="${this.sidebarCollapsed}"
        .activeValue="${this.activeView === 'project-detail'
          ? 'projects'
          : this.activeView === 'task-detail'
          ? 'kanban'
          : this.activeView === 'contract-detail'
          ? 'contracts'
          : this.activeView === 'counterparty-detail'
          ? 'counterparties'
          : this.activeView === 'employee-detail'
          ? 'employees'
          : this.activeView === 'company-detail'
          ? 'companies'
          : this.activeView === 'reminder-detail'
          ? 'reminders'
          : this.activeView}"
        @sidebar-select="${this.handleSidebarSelect}"
      >
        <app-sidebar-group group-id="workspace" label="${t.navigation.groupWorkspace}">
          <app-sidebar-item
            value="dashboard"
            label="${t.navigation.dashboard}"
            .icon="${iconDashboard()}"
          ></app-sidebar-item>

          ${store.canView('projects')
            ? html`
                <app-sidebar-item
                  value="projects"
                  label="${t.navigation.projects}"
                  .icon="${iconFolder()}"
                ></app-sidebar-item>
              `
            : ''}

          ${store.canView('kanban')
            ? html`
                <app-sidebar-item
                  value="kanban"
                  label="${t.navigation.kanban}"
                  badge="${String(this.taskCount)}"
                  .icon="${iconKanban()}"
                ></app-sidebar-item>
              `
            : ''}

          ${store.canView('project-chat')
            ? html`
                <app-sidebar-item
                  value="project-chat"
                  label="${t.navigation.projectChat}"
                  badge="${String(this.chatCount)}"
                  .icon="${iconMessageSquare()}"
                ></app-sidebar-item>
              `
            : ''}

          ${store.canView('knowledge-base')
            ? html`
                <app-sidebar-item
                  value="knowledge-base"
                  label="${t.navigation.knowledgeBase}"
                  badge="${String(this.knowledgeCount)}"
                  .icon="${iconBookOpen()}"
                ></app-sidebar-item>
              `
            : ''}

          ${store.canView('blog')
            ? html`
                <app-sidebar-item
                  value="blog"
                  label="${t.navigation.blog}"
                  badge="${String(this.blogCount)}"
                  .icon="${iconFeather()}"
                ></app-sidebar-item>
              `
            : ''}

          ${store.canView('documents')
            ? html`
                <app-sidebar-item
                  value="documents"
                  label="${t.navigation.documents}"
                  badge="${String(this.documentCount)}"
                  .icon="${iconFolderOpen()}"
                ></app-sidebar-item>
              `
            : ''}

          ${store.canView('reminders')
            ? html`
                <app-sidebar-item
                  value="reminders"
                  label="${t.navigation.reminders}"
                  badge="${this.dueRemindersCount > 0 ? String(this.dueRemindersCount) : ''}"
                  .icon="${iconBell()}"
                ></app-sidebar-item>
              `
            : ''}
        </app-sidebar-group>

        ${showPlanningGroup
          ? html`
              <app-sidebar-group group-id="views" label="${t.navigation.groupPlanning}">
                ${store.canView('grid')
                  ? html`
                      <app-sidebar-item
                        value="grid"
                        label="${t.navigation.grid}"
                        .icon="${iconTable()}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('calendar')
                  ? html`
                      <app-sidebar-item
                        value="calendar"
                        label="${t.navigation.calendar}"
                        .icon="${iconCalendar()}"
                      ></app-sidebar-item>
                    `
                  : ''}

              </app-sidebar-group>
            `
          : ''}

        ${showDirectoryGroup
          ? html`
              <app-sidebar-group group-id="directory" label="${t.navigation.groupDirectory}">
                ${store.canView('companies')
                  ? html`
                      <app-sidebar-item
                        value="companies"
                        label="${t.navigation.companies}"
                        .icon="${iconBuilding()}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('employees')
                  ? html`
                      <app-sidebar-item
                        value="employees"
                        label="${t.navigation.employees}"
                        .icon="${iconUsers()}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('counterparties')
                  ? html`
                      <app-sidebar-item
                        value="counterparties"
                        label="${t.navigation.counterparties}"
                        .icon="${iconHandshake()}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('contacts')
                  ? html`
                      <app-sidebar-item
                        value="contacts"
                        label="${t.navigation.contacts}"
                        .icon="${iconUser()}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('contracts')
                  ? html`
                      <app-sidebar-item
                        value="contracts"
                        label="${t.navigation.contracts}"
                        .icon="${iconFileText()}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('directories')
                  ? html`
                      <app-sidebar-item
                        value="directories"
                        label="${t.navigation.directories}"
                        .icon="${iconDatabase()}"
                      ></app-sidebar-item>
                    `
                  : ''}
              </app-sidebar-group>
            `
          : ''}

        ${showSystemGroup
          ? html`
              <app-sidebar-group group-id="system" label="${t.navigation.groupSystem}">
                ${showActivity
                  ? html`
                      <app-sidebar-item
                        value="activity"
                        label="${t.navigation.activity}"
                        .icon="${iconActivity()}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('access-control')
                  ? html`
                      <app-sidebar-item
                        value="access-control"
                        label="${t.navigation.accessControl}"
                        .icon="${iconShieldCheck()}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('storybook')
                  ? html`
                      <app-sidebar-item
                        value="storybook"
                        label="${t.navigation.storybook}"
                        .icon="${iconStorybook()}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('material-icons')
                  ? html`
                      <app-sidebar-item
                        value="material-icons"
                        label="${t.navigation.materialIcons}"
                        .icon="${iconGrid(18)}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('design-tokens')
                  ? html`
                      <app-sidebar-item
                        value="design-tokens"
                        label="${t.navigation.designTokens}"
                        .icon="${iconLayers()}"
                      ></app-sidebar-item>
                    `
                  : ''}

                ${store.canView('settings')
                  ? html`
                      <app-sidebar-item
                        value="settings"
                        label="${t.navigation.settings}"
                        .icon="${iconSettings()}"
                      ></app-sidebar-item>
                    `
                  : ''}
              </app-sidebar-group>
            `
          : ''}
      </app-sidebar>

      <div class="main-layout">
        <app-header></app-header>

        <main class="content-area">
          ${!isViewReady
            ? this.failedView === this.activeView
              ? html`
                  <div class="view-loader">
                    <span>${t.common.viewLoadFailed}</span>
                    <div class="view-loader-actions">
                      <app-button variant="primary" size="sm" @click="${() => this.retryLoadView(this.activeView)}">
                        ${t.common.retry}
                      </app-button>
                      <app-button variant="outline" size="sm" @click="${() => window.location.reload()}">
                        ${t.common.reloadPage}
                      </app-button>
                    </div>
                  </div>
                `
              : html`
                  <div class="view-loader">
                    <div class="spinner"></div>
                    <span>${t.common.loading}</span>
                  </div>
                `
            : this.renderActiveView(t)}
        </main>
      </div>

      <!-- Modals and Overlays -->
      <app-task-modal></app-task-modal>
      <app-activity-panel></app-activity-panel>
      <app-command-palette
        .open="${this.commandPaletteOpen}"
        @close="${() => (this.commandPaletteOpen = false)}"
      ></app-command-palette>
      <app-toast></app-toast>
    `;
  }

  private renderActiveView(t: ReturnType<typeof getTranslation>) {
    switch (this.activeView) {
      case 'dashboard':
        return html`<app-dashboard></app-dashboard>`;
      case 'kanban':
        return html`<app-kanban></app-kanban>`;
      case 'task-detail':
        return html`<app-task-detail></app-task-detail>`;
      case 'gantt':
        return html`<app-gantt></app-gantt>`;
      case 'grid':
        return html`<app-task-grid></app-task-grid>`;
      case 'calendar':
        return html`<app-calendar></app-calendar>`;
      case 'projects':
        return html`<app-projects></app-projects>`;
      case 'project-detail':
        return html`<app-project-detail></app-project-detail>`;
      case 'project-chat':
        return html`<app-project-chat></app-project-chat>`;
      case 'knowledge-base':
        return html`<app-knowledge-base></app-knowledge-base>`;
      case 'blog':
        return html`<app-blog></app-blog>`;
      case 'documents':
        return html`<app-documents></app-documents>`;
      case 'reminders':
        return html`<app-reminders></app-reminders>`;
      case 'reminder-detail':
        return html`<app-reminder-detail></app-reminder-detail>`;
      case 'companies':
        return html`<app-companies></app-companies>`;
      case 'company-detail':
        return html`<app-company-detail></app-company-detail>`;
      case 'employees':
        return html`<app-employees></app-employees>`;
      case 'employee-detail':
        return html`<app-employee-detail></app-employee-detail>`;
      case 'counterparties':
        return html`<app-counterparties></app-counterparties>`;
      case 'counterparty-detail':
        return html`<app-counterparty-detail></app-counterparty-detail>`;
      case 'contacts':
        return html`<app-contacts></app-contacts>`;
      case 'contracts':
        return html`<app-contracts></app-contracts>`;
      case 'contract-detail':
        return html`<app-contract-detail></app-contract-detail>`;
      case 'directories':
        return html`<app-directories></app-directories>`;
      case 'settings':
        return html`<app-settings></app-settings>`;
      case 'profile-settings':
        return html`<app-profile-settings></app-profile-settings>`;
      case 'access-control':
        return html`<app-access-control></app-access-control>`;
      case 'storybook':
        return html`<app-storybook></app-storybook>`;
      case 'design-tokens':
        return html`<app-design-tokens></app-design-tokens>`;
      case 'material-icons':
        return html`<app-material-icons></app-material-icons>`;
      default:
        return html`<app-dashboard></app-dashboard>`;
    }
  }

  private handleSidebarSelect(e: CustomEvent<{ value: string }>) {
    const val = eventValue(e);
    if (val === 'activity') {
      store.toggleActivityPanel();
      return;
    }
    store.setActiveView(val as ActiveView);
  }
}