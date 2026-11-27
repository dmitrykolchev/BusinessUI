import { LitElement, html, TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { ActiveView, SupportedLang } from '../../../types';
import {
  iconAnalytics,
  iconBell,
  iconBookOpen,
  iconBuilding,
  iconCalculator,
  iconCalendar,
  iconClock,
  iconCreditCard,
  iconDashboard,
  iconDatabase,
  iconFeather,
  iconFileText,
  iconFolder,
  iconFolderOpen,
  iconGantt,
  iconGlobe,
  iconHandshake,
  iconKanban,
  iconLayers,
  iconMessageSquare,
  iconMoon,
  iconPlay,
  iconPlus,
  iconReceipt,
  iconSearch,
  iconSettings,
  iconShieldCheck,
  iconSquare,
  iconStorybook,
  iconTable,
  iconUser,
  iconUsers,
  iconX,
} from '../icons';
import { formatMoney } from '../app-money/app-money';
import styles from './app-command-palette.css';

export type PaletteGroupFilter =
  | 'all'
  | 'actions'
  | 'tasks'
  | 'projects'
  | 'finance'
  | 'directory'
  | 'docs';

export interface CommandPaletteCloseDetail {
  selectedId?: string;
}

interface PaletteItem {
  id: string;
  group: Exclude<PaletteGroupFilter, 'all'>;
  kindKey: keyof ReturnType<typeof getTranslation>['viewTexts']['commandPalette']['categoryLabels'];
  title: string;
  subtitle: string;
  searchBlob: string;
  icon: TemplateResult;
  onSelect: () => void;
}

@customElement('app-command-palette')
export class AppCommandPalette extends LitElement {
  @property({ type: Boolean, reflect: true }) open = false;

  @state() private query = '';
  @state() private groupFilter: PaletteGroupFilter = 'all';
  @state() private activeIndex = 0;
  @state() private currentLang = store.customization.language;

  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.currentLang = store.customization.language;
    this.unsubscribe = store.subscribe(() => {
      this.currentLang = store.customization.language;
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
  }

  protected updated(changed: Map<string, unknown>) {
    if (changed.has('open') && this.open) {
      this.query = '';
      this.activeIndex = 0;
      this.groupFilter = 'all';
      requestAnimationFrame(() => {
        const input = this.shadowRoot?.querySelector<HTMLInputElement>('.search-input');
        input?.focus();
      });
    }
  }

  private emitClose(selectedId?: string) {
    this.dispatchEvent(
      new CustomEvent<CommandPaletteCloseDetail>('close', {
        detail: { selectedId },
        bubbles: true,
        composed: true,
      })
    );
  }

  private buildAllItems(t: ReturnType<typeof getTranslation>): PaletteItem[] {
    const cp = t.viewTexts.commandPalette;
    const items: PaletteItem[] = [];

    // 1. Quick Actions
    if (store.canInAnyProject('tasks:task:create')) {
      items.push({
        id: 'act-create-task',
        group: 'actions',
        kindKey: 'action',
        title: cp.actionCreateTask,
        subtitle: t.taskModal.createTitle,
        searchBlob: `${cp.actionCreateTask} ${t.taskModal.createTitle} task create`,
        icon: iconPlus(15),
        onSelect: () => store.openCreateTaskModal(),
      });
    }

    if (store.activeTimer) {
      if (store.canInProject('time_expenses:time_entry:create', store.activeTimer.projectId)) {
        items.push({
          id: 'act-stop-timer',
          group: 'actions',
          kindKey: 'action',
          title: cp.actionStopTimer,
          subtitle: store.activeTimer.taskId,
          searchBlob: `${cp.actionStopTimer} timer stop`,
          icon: iconSquare(13),
          onSelect: () => store.stopAndLogTimer(),
        });
      }
    } else {
      const topTask = store.tasks.find((tk) =>
        store.canInProject('time_expenses:time_entry:create', tk.projectId)
      );
      if (topTask) {
        items.push({
          id: 'act-start-timer',
          group: 'actions',
          kindKey: 'action',
          title: cp.actionStartTimer,
          subtitle: `${topTask.id} · ${topTask.title}`,
          searchBlob: `${cp.actionStartTimer} timer start`,
          icon: iconPlay(14),
          onSelect: () => store.startTimer({ taskId: topTask.id, projectId: topTask.projectId }),
        });
      }
    }

    items.push({
      id: 'act-theme',
      group: 'actions',
      kindKey: 'action',
      title: cp.actionToggleTheme,
      subtitle: t.viewTexts.header.themeNames[store.customization.theme],
      searchBlob: `${cp.actionToggleTheme} theme dark light cyberpunk matrix barbie`,
      icon: iconMoon(15),
      onSelect: () => {
        const themes = ['dark', 'light', 'cyberpunk', 'matrix', 'barbie', 'high-contrast'] as const;
        const idx = themes.indexOf(store.customization.theme);
        store.setTheme(themes[(idx + 1) % themes.length]);
      },
    });

    items.push({
      id: 'act-lang',
      group: 'actions',
      kindKey: 'action',
      title: cp.actionSwitchLang,
      subtitle: t.viewTexts.header.langNames[this.currentLang],
      searchBlob: `${cp.actionSwitchLang} language ru en`,
      icon: iconGlobe(15),
      onSelect: () => store.setLanguage(t.common.otherLang as SupportedLang),
    });

    // 2. Navigation Views
    const viewItems: { view: ActiveView; label: string; group: Exclude<PaletteGroupFilter, 'all'>; icon: TemplateResult }[] = [
      { view: 'dashboard', label: t.navigation.dashboard, group: 'projects', icon: iconDashboard(15) },
      { view: 'projects', label: t.navigation.projects, group: 'projects', icon: iconFolder(15) },
      { view: 'kanban', label: t.navigation.kanban, group: 'tasks', icon: iconKanban(15) },
      { view: 'grid', label: t.navigation.grid, group: 'tasks', icon: iconTable(15) },
      { view: 'calendar', label: t.navigation.calendar, group: 'tasks', icon: iconCalendar() },
      { view: 'contracts', label: t.navigation.contracts, group: 'finance', icon: iconFileText(15) },
      { view: 'companies', label: t.navigation.companies, group: 'directory', icon: iconBuilding(15) },
      { view: 'counterparties', label: t.navigation.counterparties, group: 'directory', icon: iconHandshake(15) },
      { view: 'contacts', label: t.navigation.contacts, group: 'directory', icon: iconUser(15) },
      { view: 'employees', label: t.navigation.employees, group: 'directory', icon: iconUsers(15) },
      { view: 'project-chat', label: t.navigation.projectChat, group: 'docs', icon: iconMessageSquare(15) },
      { view: 'knowledge-base', label: t.navigation.knowledgeBase, group: 'docs', icon: iconBookOpen(15) },
      { view: 'blog', label: t.navigation.blog, group: 'docs', icon: iconFeather(15) },
      { view: 'documents', label: t.navigation.documents, group: 'docs', icon: iconFolderOpen(15) },
      { view: 'reminders', label: t.navigation.reminders, group: 'docs', icon: iconBell(15) },
      { view: 'directories', label: t.navigation.directories, group: 'directory', icon: iconDatabase(15) },
      { view: 'access-control', label: t.navigation.accessControl, group: 'actions', icon: iconShieldCheck(15) },
      { view: 'settings', label: t.navigation.settings, group: 'actions', icon: iconSettings(15) },
      { view: 'storybook', label: t.navigation.storybook, group: 'actions', icon: iconStorybook(15) },
    ];

    for (const v of viewItems) {
      if (!store.canView(v.view)) continue;
      items.push({
        id: `view-${v.view}`,
        group: v.group,
        kindKey: 'view',
        title: v.label,
        subtitle: `/${v.view}`,
        searchBlob: `${v.label} ${v.view}`,
        icon: v.icon,
        onSelect: () => store.setActiveView(v.view),
      });
    }

    // calendar-mode shortcuts: open app-calendar directly in the absences / production sections
    if (store.canView('calendar')) {
      items.push({
        id: 'view-absence-calendar',
        group: 'tasks',
        kindKey: 'view',
        title: t.navigation.absenceCalendar,
        subtitle: '/calendar?mode=absences',
        searchBlob: `${t.navigation.absenceCalendar} absences calendar`,
        icon: iconCalendar(),
        onSelect: () => {
          store.setViewMode('calendar', 'absences');
          store.setActiveView('calendar');
        },
      });
    }
    if (store.canView('calendar')) {
      items.push({
        id: 'view-production-calendar',
        group: 'tasks',
        kindKey: 'view',
        title: t.navigation.productionCalendar,
        subtitle: '/calendar?mode=production',
        searchBlob: `${t.navigation.productionCalendar} production calendar`,
        icon: iconCalendar(),
        onSelect: () => {
          store.setViewMode('calendar', 'production');
          store.setActiveView('calendar');
        },
      });
    }

    // 3. Projects
    for (const p of store.projects) {
      if (!store.canAccessProject(p.id)) continue;
      items.push({
        id: `proj-${p.id}`,
        group: 'projects',
        kindKey: 'project',
        title: `${p.key} · ${p.name}`,
        subtitle: p.description || '',
        searchBlob: `${p.key} ${p.name} ${p.description || ''}`,
        icon: iconFolder(15),
        onSelect: () => store.openProjectDetail(p.id),
      });
    }

    // 4. Tasks
    for (const tk of store.tasks) {
      if (!store.canInProject('tasks:task:view', tk.projectId)) continue;
      const proj = store.projects.find((p) => p.id === tk.projectId);
      items.push({
        id: `task-${tk.id}`,
        group: 'tasks',
        kindKey: 'task',
        title: `${tk.id} · ${tk.title}`,
        subtitle: `${proj?.name || tk.projectId} · ${tk.startDate} → ${tk.dueDate}`,
        searchBlob: `${tk.id} ${tk.title} ${tk.tags.join(' ')} ${proj?.name || ''}`,
        icon: iconKanban(15),
        onSelect: () => store.openTaskDetail(tk.id),
      });
    }

    // 5. Invoices, Contracts, Calculations, Payments
    for (const inv of store.invoices) {
      const ctr = inv.contractId ? store.contracts.find((c) => c.id === inv.contractId) : undefined;
      const projId = inv.projectId || ctr?.projectId;
      if (!(projId ? store.canInProject('finance:invoice:view', projId) : store.can('finance:invoice:view'))) continue;
      const cpEnt = store.counterparties.find((c) => c.id === inv.counterpartyId);
      items.push({
        id: `inv-${inv.id}`,
        group: 'finance',
        kindKey: 'invoice',
        title: `${inv.number} · ${formatMoney(inv.totalAmount, inv.currency)}`,
        subtitle: `${cpEnt?.name || ''} · ${inv.dueDate}`,
        searchBlob: `${inv.number} ${cpEnt?.name || ''} ${inv.notes || ''}`,
        icon: iconReceipt(15),
        onSelect: () => store.openInvoiceDetail(inv.id),
      });
    }

    for (const ctr of store.contracts) {
      if (
        !(ctr.projectId
          ? store.canInProject('finance:contract:view', ctr.projectId, { ownerId: ctr.ownerId })
          : store.can('finance:contract:view', ctr.ownerId))
      ) {
        continue;
      }
      const cpEnt = store.counterparties.find((c) => c.id === ctr.counterpartyId);
      items.push({
        id: `ctr-${ctr.id}`,
        group: 'finance',
        kindKey: 'contract',
        title: `${ctr.number} · ${ctr.title}`,
        subtitle: `${cpEnt?.name || ''} · ${formatMoney(ctr.amount, ctr.currency)}`,
        searchBlob: `${ctr.number} ${ctr.title} ${cpEnt?.name || ''}`,
        icon: iconFileText(15),
        onSelect: () => store.openContractDetail(ctr.id),
      });
    }

    for (const calc of store.calculations) {
      if (!(calc.projectId ? store.canInProject('finance:calculation:view', calc.projectId) : store.can('finance:calculation:view'))) continue;
      items.push({
        id: `calc-${calc.id}`,
        group: 'finance',
        kindKey: 'calculation',
        title: `${calc.number} · ${formatMoney(calc.billableAmount, calc.currency)}`,
        subtitle: `${calc.periodStart} → ${calc.periodEnd}`,
        searchBlob: `${calc.number} ${calc.notes || ''}`,
        icon: iconCalculator(15),
        onSelect: () => store.openCalculationDetail(calc.id),
      });
    }

    for (const pay of store.payments) {
      const linkedInv = pay.invoiceId ? store.invoices.find((i) => i.id === pay.invoiceId) : undefined;
      const linkedCtr = pay.contractId ? store.contracts.find((c) => c.id === pay.contractId) : undefined;
      const payProjId = linkedInv?.projectId || linkedCtr?.projectId;
      if (!(payProjId ? store.canInProject('finance:payment:view', payProjId) : store.can('finance:payment:view'))) continue;
      items.push({
        id: `pay-${pay.id}`,
        group: 'finance',
        kindKey: 'payment',
        title: `${pay.documentNumber || pay.id} · ${formatMoney(pay.amount, pay.currency)}`,
        subtitle: `${pay.paymentDate} · ${pay.notes || ''}`,
        searchBlob: `${pay.documentNumber || ''} ${pay.notes || ''}`,
        icon: iconCreditCard(15),
        onSelect: () => store.openPaymentDetail(pay.id),
      });
    }

    // 6. Companies, Counterparties, Contacts, Employees
    if (store.can('crm:company:view')) {
      for (const comp of store.companies) {
        items.push({
          id: `comp-${comp.id}`,
          group: 'directory',
          kindKey: 'company',
          title: comp.name,
          subtitle: `${comp.legalName} · ${comp.inn}`,
          searchBlob: `${comp.name} ${comp.legalName} ${comp.inn}`,
          icon: iconBuilding(15),
          onSelect: () => store.openCompanyDetail(comp.id),
        });
      }
    }

    if (store.can('crm:counterparty:view')) {
      for (const counter of store.counterparties) {
        items.push({
          id: `cp-${counter.id}`,
          group: 'directory',
          kindKey: 'counterparty',
          title: counter.name,
          subtitle: `${counter.legalName} · ${counter.inn}`,
          searchBlob: `${counter.name} ${counter.legalName} ${counter.inn}`,
          icon: iconHandshake(15),
          onSelect: () => store.openCounterpartyDetail(counter.id),
        });
        for (const cnt of counter.contacts || []) {
          items.push({
            id: `cnt-${cnt.id}`,
            group: 'directory',
            kindKey: 'contact',
            title: cnt.fullName,
            subtitle: `${cnt.position} · ${counter.name}`,
            searchBlob: `${cnt.fullName} ${cnt.position} ${cnt.email || ''} ${counter.name}`,
            icon: iconUser(15),
            onSelect: () => store.openCounterpartyDetail(counter.id),
          });
        }
      }
    }

    if (store.can('crm:employee:view')) {
      for (const emp of store.users) {
        items.push({
          id: `emp-${emp.id}`,
          group: 'directory',
          kindKey: 'employee',
          title: emp.name,
          subtitle: `${emp.role} · ${emp.department || emp.email}`,
          searchBlob: `${emp.name} ${emp.role} ${emp.department || ''} ${emp.email}`,
          icon: iconUsers(15),
          onSelect: () => store.openEmployeeDetail(emp.id),
        });
      }
    }

    // 7. Knowledge Base, Blog, Documents, Reminders
    for (const kb of store.knowledgeArticles) {
      if (!(kb.projectId ? store.canInProject('knowledge:article:view', kb.projectId) : store.can('knowledge:article:view'))) continue;
      items.push({
        id: `kb-${kb.id}`,
        group: 'docs',
        kindKey: 'knowledge',
        title: kb.title,
        subtitle: kb.category,
        searchBlob: `${kb.title} ${kb.category} ${kb.tags.join(' ')}`,
        icon: iconBookOpen(15),
        onSelect: () => store.openKnowledgeBase({ articleId: kb.id }),
      });
    }

    if (store.can('knowledge:blog:view')) {
      for (const post of store.blogPosts) {
        items.push({
          id: `blog-${post.id}`,
          group: 'docs',
          kindKey: 'blog',
          title: post.title,
          subtitle: post.subtitle || post.category,
          searchBlob: `${post.title} ${post.subtitle} ${post.tags.join(' ')}`,
          icon: iconFeather(15),
          onSelect: () => store.openBlogPost(post.id),
        });
      }
    }

    for (const rem of store.reminders) {
      if (!store.can('workspace:reminder:view', rem.ownerId)) continue;
      items.push({
        id: `rem-${rem.id}`,
        group: 'docs',
        kindKey: 'reminder',
        title: rem.title,
        subtitle: rem.dueAt.replace('T', ' '),
        searchBlob: `${rem.title} ${rem.description || ''} ${rem.tags.join(' ')}`,
        icon: iconBell(15),
        onSelect: () => store.openReminderDetail(rem.id),
      });
    }

    for (const doc of store.documents) {
      if (!(doc.projectId ? store.canInProject('knowledge:document:view', doc.projectId) : store.can('knowledge:document:view'))) continue;
      items.push({
        id: `doc-${doc.id}`,
        group: 'docs',
        kindKey: 'document',
        title: doc.title,
        subtitle: `${doc.category} · ${doc.fileName || ''}`,
        searchBlob: `${doc.title} ${doc.category} ${doc.fileName || ''}`,
        icon: iconFolderOpen(15),
        onSelect: () => store.setActiveView('documents'),
      });
    }

    return items;
  }

  private getFilteredItems(t: ReturnType<typeof getTranslation>): PaletteItem[] {
    const all = this.buildAllItems(t);
    const byGroup =
      this.groupFilter === 'all' ? all : all.filter((i) => i.group === this.groupFilter);

    const q = this.query.trim().toLowerCase();
    if (!q) {
      // Show quick actions, top views & featured entities cleanly when query is empty
      const priority = byGroup.filter(
        (i) => i.kindKey === 'action' || i.kindKey === 'view' || i.kindKey === 'project'
      );
      const rest = byGroup.filter(
        (i) => i.kindKey !== 'action' && i.kindKey !== 'view' && i.kindKey !== 'project'
      );
      return [...priority, ...rest].slice(0, 40);
    }

    const terms = q.split(/\s+/).filter(Boolean);
    const scored: { item: PaletteItem; score: number }[] = [];
    for (const item of byGroup) {
      const hay = item.searchBlob.toLowerCase();
      if (!terms.every((term) => hay.includes(term))) continue;
      const titleLower = item.title.toLowerCase();
      let score = 1;
      if (titleLower === q) score += 100;
      else if (titleLower.startsWith(q)) score += 50;
      else if (titleLower.includes(q)) score += 20;
      if (item.kindKey === 'action' || item.kindKey === 'view') score += 5;
      scored.push({ item, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 60).map((s) => s.item);
  }

  private handleKeyDown(e: KeyboardEvent, items: PaletteItem[]) {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.emitClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length > 0) {
        this.activeIndex = (this.activeIndex + 1) % items.length;
        this.scrollActiveIntoView();
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length > 0) {
        this.activeIndex = (this.activeIndex - 1 + items.length) % items.length;
        this.scrollActiveIntoView();
      }
      return;
    }
    if (e.key === 'Enter') {
      // Enter selects the active result only from the search input; buttons
      // (group chips, result rows) handle their own Enter natively
      if (!(e.target as HTMLElement).classList.contains('search-input')) return;
      e.preventDefault();
      const target = items[this.activeIndex];
      if (target) {
        this.selectItem(target);
      }
    }
  }

  private scrollActiveIntoView() {
    requestAnimationFrame(() => {
      const el = this.shadowRoot?.querySelector('.result-item.is-selected');
      el?.scrollIntoView({ block: 'nearest' });
    });
  }

  private selectItem(item: PaletteItem) {
    item.onSelect();
    this.emitClose(item.id);
  }

  render() {
    if (!this.open) return html``;

    const t = getTranslation(this.currentLang);
    const cp = t.viewTexts.commandPalette;
    const filtered = this.getFilteredItems(t);
    if (this.activeIndex >= filtered.length) {
      this.activeIndex = Math.max(0, filtered.length - 1);
    }

    const groups: { id: PaletteGroupFilter; label: string }[] = [
      { id: 'all', label: cp.groupAll },
      { id: 'actions', label: cp.groupActions },
      { id: 'tasks', label: cp.groupTasks },
      { id: 'projects', label: cp.groupProjects },
      { id: 'finance', label: cp.groupFinance },
      { id: 'directory', label: cp.groupDirectory },
      { id: 'docs', label: cp.groupDocs },
    ];

    return html`
      <div
        class="palette-shell"
        role="dialog"
        aria-modal="true"
        @click="${(e: Event) => e.stopPropagation()}"
        @keydown="${(e: KeyboardEvent) => this.handleKeyDown(e, filtered)}"
      >
        <div class="search-row">
          <span class="search-icon">${iconSearch(18)}</span>
          <input
            class="search-input"
            type="text"
            .value="${this.query}"
            placeholder="${cp.placeholder}"
            @input="${(e: Event) => {
              this.query = (e.target as HTMLInputElement).value;
              this.activeIndex = 0;
            }}"
          />
          ${this.query
            ? html`
                <button
                  type="button"
                  class="clear-btn"
                  title="${t.common.clear}"
                  @click="${() => {
                    this.query = '';
                    this.activeIndex = 0;
                  }}"
                >
                  ${iconX(14)}
                </button>
              `
            : ''}
          <span class="esc-kbd">ESC</span>
        </div>

        <div class="groups-bar">
          ${groups.map(
            (g) => html`
              <button
                type="button"
                class="group-chip ${this.groupFilter === g.id ? 'is-active' : ''}"
                @click="${() => {
                  this.groupFilter = g.id;
                  this.activeIndex = 0;
                }}"
              >
                ${g.label}
              </button>
            `
          )}
        </div>

        <div class="results-list">
          ${filtered.length === 0
            ? html`
                <div class="empty-box">
                  <div class="empty-title">${cp.emptyTitle}</div>
                  <div class="empty-sub">${cp.emptySubtitle}</div>
                </div>
              `
            : filtered.map(
                (item, idx) => html`
                  <button
                    type="button"
                    class="result-item ${idx === this.activeIndex ? 'is-selected' : ''}"
                    @mouseenter="${() => (this.activeIndex = idx)}"
                    @click="${() => this.selectItem(item)}"
                  >
                    <div class="result-left">
                      <span class="result-icon">${item.icon}</span>
                      <div class="result-text">
                        <span class="result-title">${item.title}</span>
                        ${item.subtitle
                          ? html`<span class="result-sub">${item.subtitle}</span>`
                          : ''}
                      </div>
                    </div>
                    <span class="result-kind">${cp.categoryLabels[item.kindKey]}</span>
                  </button>
                `
              )}
        </div>

        <div class="footer-hints">
          <div class="hints-group">
            <span>${cp.hintNavigate}</span>
            <span>${cp.hintOpen}</span>
            <span>${cp.hintClose}</span>
          </div>
          <span>${cp.resultsCount(filtered.length)}</span>
        </div>
      </div>
    `;
  }

  firstUpdated() {
    this.addEventListener('click', (e) => {
      if (e.target === this) {
        this.emitClose();
      }
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-command-palette': AppCommandPalette;
  }
}
