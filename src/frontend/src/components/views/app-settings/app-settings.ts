import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import {
  ActiveView,
  BackgroundPreset,
  WorkspaceBackupInspection,
} from '../../../types';
import { getTranslation } from '../../../i18n';
import {
  iconAlertTriangle,
  iconCheck,
  iconCpu,
  iconDashboard,
  iconDatabase,
  iconDownload,
  iconRefreshCw,
  iconSettings,
  iconTable,
  iconUpload,
  iconWallet,
} from '../../common/icons';
import { DEFAULT_AI_ENDPOINT, fetchAvailableModels, formatAiError } from '../../../services/openai-client';
import { eventValue } from '../../common/event-value';
import { CARD_GRID_PAGE_SIZE_OPTIONS, TABLE_PAGE_SIZE_OPTIONS } from '../../common/paginate';
import '../../common/app-button/app-button';
import '../../common/app-confirm-dialog/app-confirm-dialog';
import '../../common/app-input/app-input';
import '../../common/app-page-header/app-page-header';
import '../../common/app-section-card/app-section-card';
import styles from './app-settings.css';

@customElement('app-settings')
export class AppSettings extends LitElement {
  @state() private custom = { ...store.customization };
  @state() private currentLang = store.customization.language;
  @state() private aiTesting = false;
  @state() private detectedModels: string[] = [];
  @state() private aiStatusKind: 'none' | 'ok' | 'warn' | 'error' = 'none';
  @state() private aiStatusMessage = '';
  @state() private backupSummary = store.getWorkspaceBackupSummary();
  @state() private backupStatusKind: 'none' | 'ok' | 'error' = 'none';
  @state() private backupStatusMessage = '';
  @state() private pendingBackupImport:
    | Extract<WorkspaceBackupInspection, { ok: true }>
    | null = null;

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
    this.custom = { ...store.customization };
    this.currentLang = store.customization.language;
    this.backupSummary = store.getWorkspaceBackupSummary();
  }

  render() {
    const t = getTranslation(this.currentLang);
    const activeTheme = this.custom.theme;
    const isDark = activeTheme === 'dark';
    const isLight = activeTheme === 'light';

    const bgPresets: { key: BackgroundPreset; label: string; darkCanvas: string; darkSurface: string; lightCanvas: string; lightSurface: string }[] = [
      { key: 'default', label: t.settings.bgDefault, darkCanvas: '#090d16', darkSurface: '#111827', lightCanvas: '#f8fafc', lightSurface: '#ffffff' },
      { key: 'midnight', label: t.settings.bgMidnight, darkCanvas: '#030712', darkSurface: '#0a101f', lightCanvas: '#eef2f9', lightSurface: '#ffffff' },
      { key: 'obsidian', label: t.settings.bgObsidian, darkCanvas: '#121110', darkSurface: '#1b1917', lightCanvas: '#f5f4f1', lightSurface: '#fafaf8' },
      { key: 'nordic', label: t.settings.bgNordic, darkCanvas: '#0f172a', darkSurface: '#162033', lightCanvas: '#edf2f6', lightSurface: '#f8fbfd' },
      { key: 'forest', label: t.settings.bgForest, darkCanvas: '#071310', darkSurface: '#0d1d19', lightCanvas: '#f0f5f2', lightSurface: '#f8fbf9' },
    ];

    const customBgSwatches = isLight
      ? ['#f4f3ff', '#fdf2f8', '#ecfeff', '#fffbeb', '#f3f4f6']
      : ['#0d0b1a', '#140c16', '#09151c', '#18130c', '#101418'];

    const viewsList: { id: ActiveView; label: string }[] = [
      { id: 'dashboard', label: t.navigation.dashboard },
      { id: 'projects', label: t.navigation.projects },
      { id: 'kanban', label: t.navigation.kanban },
      { id: 'grid', label: t.navigation.grid },
      { id: 'calendar', label: t.navigation.calendar },
      { id: 'companies', label: t.navigation.companies },
      { id: 'employees', label: t.navigation.employees },
      { id: 'counterparties', label: t.navigation.counterparties },
      { id: 'contracts', label: t.navigation.contracts },
    ];

    return html`
      <div class="settings-container">
        <app-page-header caption="${t.settings.title}" subtitle="${t.settings.subtitle}">
          <span slot="icon">${iconSettings(28)}</span>
        </app-page-header>

        <!-- Background Theme Palette & Custom Color (Dark / Light) -->
        ${isDark || isLight
          ? html`
              <app-section-card variant="panel" caption="${t.settings.background}">
                <p class="section-desc">${t.settings.backgroundDesc}</p>

                <div class="bg-presets-grid">
                  ${bgPresets.map((bg) => {
                    const canvasCol = isLight ? bg.lightCanvas : bg.darkCanvas;
                    const surfaceCol = isLight ? bg.lightSurface : bg.darkSurface;
                    const active = this.custom.backgroundPreset === bg.key && !store.hasThemeOverrides(activeTheme);
                    return html`
                      <div
                        class="bg-preset-card ${active ? 'is-active' : ''}"
                        @click="${() => store.setBackgroundPreset(bg.key)}"
                      >
                        <div class="bg-preview-strip">
                          <div class="bg-preview-canvas" style="background: ${canvasCol};"></div>
                          <div class="bg-preview-surface" style="background: ${surfaceCol};"></div>
                        </div>
                        <div class="bg-preset-label">
                          <span>${bg.label}</span>
                          ${active ? html`<span style="color: var(--accent-primary);">✓</span>` : ''}
                        </div>
                      </div>
                    `;
                  })}
                </div>

                <div class="custom-bg-row">
                  <span style="font-size: 0.8125rem; color: var(--text-secondary); font-weight: 500;">
                    ${t.settings.customBgLabel}:
                  </span>
                  <label class="color-picker-wrap">
                    <input
                      type="color"
                      class="color-input"
                      .value="${this.custom.customBgColor || '#0c101d'}"
                      @input="${(e: Event) => store.setCustomBackgroundColor((e.target as HTMLInputElement).value)}"
                    />
                    <span class="color-hex">${(this.custom.customBgColor || '#0c101d').toUpperCase()}</span>
                  </label>

                  <div style="display: flex; gap: 0.45rem; flex-wrap: wrap;">
                    ${customBgSwatches.map(
                      (hex) => html`
                        <button
                          type="button"
                          title="${hex}"
                          style="width: 28px; height: 28px; border-radius: 6px; background: ${hex}; border: 2px solid ${this.custom.backgroundPreset === 'custom' && this.custom.customBgColor === hex ? 'var(--accent-primary)' : 'var(--border-strong)'}; cursor: pointer;"
                          @click="${() => store.setCustomBackgroundColor(hex)}"
                        ></button>
                      `
                    )}
                  </div>
                </div>
              </app-section-card>
            `
          : ''}

        <!-- Density Mode -->
        <app-section-card variant="panel" caption="${t.settings.density}">
          <div class="options-grid">
            <div
              class="option-card ${this.custom.density === 'comfortable' ? 'is-active' : ''}"
              @click="${() => store.setDensity('comfortable')}"
            >
              <div class="option-card-header">
                <span>${t.settings.densityComfortable}</span>
                ${this.custom.density === 'comfortable' ? '✓' : ''}
              </div>
              <p class="option-card-desc">
                ${t.viewTexts.settings.comfortableDesc}
              </p>
            </div>

            <div
              class="option-card ${this.custom.density === 'compact' ? 'is-active' : ''}"
              @click="${() => store.setDensity('compact')}"
            >
              <div class="option-card-header">
                <span>${t.settings.densityCompact}</span>
                ${this.custom.density === 'compact' ? '✓' : ''}
              </div>
              <p class="option-card-desc">
                ${t.viewTexts.settings.compactDesc}
              </p>
            </div>
          </div>
        </app-section-card>

        <!-- Default View -->
        <app-section-card variant="panel" caption="${t.settings.defaultView}">
          <div class="options-grid">
            ${viewsList.map(
              (v) => html`
                <div
                  class="option-card ${this.custom.defaultView === v.id ? 'is-active' : ''}"
                  @click="${() => store.updateCustomization({ defaultView: v.id })}"
                >
                  <div class="option-card-header">
                    <span>${v.label}</span>
                    ${this.custom.defaultView === v.id ? '✓' : ''}
                  </div>
                </div>
              `
            )}
          </div>
        </app-section-card>

        <!-- Sidebar Group Expand Mode -->
        <app-section-card variant="panel" caption="${t.settings.sidebarGroupMode}">
          <div class="options-grid">
            <div
              class="option-card ${this.custom.sidebarGroupMode === 'single' ? 'is-active' : ''}"
              @click="${() => store.setSidebarGroupMode('single')}"
            >
              <div class="option-card-header">
                <span>${t.settings.sidebarGroupSingle}</span>
                ${this.custom.sidebarGroupMode === 'single' ? '✓' : ''}
              </div>
              <p class="option-card-desc">${t.settings.sidebarGroupSingleDesc}</p>
            </div>

            <div
              class="option-card ${this.custom.sidebarGroupMode === 'multiple' ? 'is-active' : ''}"
              @click="${() => store.setSidebarGroupMode('multiple')}"
            >
              <div class="option-card-header">
                <span>${t.settings.sidebarGroupMultiple}</span>
                ${this.custom.sidebarGroupMode === 'multiple' ? '✓' : ''}
              </div>
              <p class="option-card-desc">${t.settings.sidebarGroupMultipleDesc}</p>
            </div>
          </div>
        </app-section-card>

        <!-- Pagination Defaults (Tables vs Card Grids) -->
        <app-section-card variant="panel" caption="${t.settings.paginationTitle}">
          <p class="section-desc">${t.settings.paginationDesc}</p>
          <div class="pagination-settings-grid">
            <div class="pagination-mode-box">
              <div class="pagination-mode-head">
                <span class="pagination-mode-icon">${iconTable(15)}</span>
                <span>${t.settings.paginationTableLabel}</span>
              </div>
              <p class="pagination-mode-desc">${t.settings.paginationTableDesc}</p>
              <div class="page-size-pills">
                ${TABLE_PAGE_SIZE_OPTIONS.map(
                  (size) => html`
                    <button
                      type="button"
                      class="page-size-pill ${this.custom.tablePageSize === size ? 'is-active' : ''}"
                      @click="${() => store.setTablePageSize(size)}"
                    >
                      ${size}
                    </button>
                  `
                )}
              </div>
            </div>

            <div class="pagination-mode-box">
              <div class="pagination-mode-head">
                <span class="pagination-mode-icon">${iconDashboard(15)}</span>
                <span>${t.settings.paginationCardsLabel}</span>
              </div>
              <p class="pagination-mode-desc">${t.settings.paginationCardsDesc}</p>
              <div class="page-size-pills">
                ${CARD_GRID_PAGE_SIZE_OPTIONS.map(
                  (size) => html`
                    <button
                      type="button"
                      class="page-size-pill ${this.custom.cardGridPageSize === size ? 'is-active' : ''}"
                      @click="${() => store.setCardGridPageSize(size)}"
                    >
                      ${size}
                    </button>
                  `
                )}
              </div>
            </div>
          </div>
        </app-section-card>

        <!-- OpenAI-compatible AI Endpoint Settings (no API key fields) -->
        <app-section-card variant="panel" caption="${t.viewTexts.ai.settingsTitle}">
          <span slot="icon">${iconCpu(17)}</span>
          <p class="section-desc">${t.viewTexts.ai.settingsDesc}</p>

          <div class="ai-settings-grid">
            <div class="ai-field-group">
              <app-input
                label="${t.viewTexts.ai.endpointLabel}"
                placeholder="${t.viewTexts.ai.endpointPlaceholder}"
                hint="${t.viewTexts.ai.endpointHint}"
                .value="${this.custom.aiEndpoint || DEFAULT_AI_ENDPOINT}"
                @input="${(e: CustomEvent<{ value: string }>) => {
                  store.updateCustomization({ aiEndpoint: eventValue(e) });
                  this.aiStatusKind = 'none';
                  this.aiStatusMessage = '';
                }}"
              ></app-input>
            </div>

            <div class="ai-field-group">
              <app-input
                label="${t.viewTexts.ai.modelLabel}"
                placeholder="${t.viewTexts.ai.modelPlaceholder}"
                hint="${t.viewTexts.ai.modelAutoHint}"
                .value="${this.custom.aiModel || ''}"
                @input="${(e: CustomEvent<{ value: string }>) => {
                  store.updateCustomization({ aiModel: eventValue(e) });
                }}"
              ></app-input>
            </div>
          </div>

          <div class="ai-actions-bar">
            <app-button
              size="sm"
              variant="secondary"
              ?disabled="${this.aiTesting}"
              @click="${this.handleDetectModels}"
            >
              <span slot="start">${iconRefreshCw(14)}</span>
              <span>
                ${this.aiTesting
                  ? t.viewTexts.ai.testingConnection
                  : t.viewTexts.ai.detectModelsBtn}
              </span>
            </app-button>

            <app-button
              size="sm"
              variant="ghost"
              @click="${() => {
                store.updateCustomization({ aiEndpoint: DEFAULT_AI_ENDPOINT, aiModel: '' });
                this.detectedModels = [];
                this.aiStatusKind = 'none';
                this.aiStatusMessage = '';
              }}"
            >
              ${t.viewTexts.ai.resetEndpointBtn}
            </app-button>
          </div>

          ${this.detectedModels.length > 0
            ? html`
                <div class="ai-models-row">
                  <span class="ai-models-label">${t.viewTexts.ai.availableModelsLabel}</span>
                  ${this.detectedModels.map(
                    (m) => html`
                      <button
                        type="button"
                        class="ai-model-chip ${this.custom.aiModel === m ? 'is-active' : ''}"
                        @click="${() => store.updateCustomization({ aiModel: m })}"
                      >
                        ${m}
                      </button>
                    `
                  )}
                </div>
              `
            : ''}

          ${this.aiStatusKind !== 'none'
            ? html`
                <div class="ai-status-banner is-${this.aiStatusKind}">
                  <span style="flex-shrink: 0; margin-top: 1px;">
                    ${this.aiStatusKind === 'ok' ? iconCheck(15) : iconAlertTriangle(15)}
                  </span>
                  <span>${this.aiStatusMessage}</span>
                </div>
              `
            : ''}
        </app-section-card>

        <!-- Daily AI Request Budget -->
        <app-section-card variant="panel" caption="${t.viewTexts.ai.budgetTitle}">
          <span slot="icon">${iconWallet(17)}</span>
          <p class="section-desc">${t.viewTexts.ai.budgetDesc}</p>

          <div class="ai-settings-grid">
            <div class="ai-field-group">
              <app-input
                type="number"
                label="${t.viewTexts.ai.reqLimitLabel}"
                hint="${t.viewTexts.ai.reqLimitHint}"
                .value="${String(this.custom.aiBudget.dailyRequests)}"
                @input="${(e: CustomEvent<{ value: string }>) => {
                  const n = Math.max(0, Math.floor(Number(eventValue(e)) || 0));
                  store.updateCustomization({
                    aiBudget: { ...this.custom.aiBudget, dailyRequests: n },
                  });
                }}"
              ></app-input>
            </div>

            <div class="ai-field-group">
              <app-input
                type="number"
                label="${t.viewTexts.ai.tokLimitLabel}"
                hint="${t.viewTexts.ai.tokLimitHint}"
                .value="${String(this.custom.aiBudget.dailyTokens)}"
                @input="${(e: CustomEvent<{ value: string }>) => {
                  const n = Math.max(0, Math.floor(Number(eventValue(e)) || 0));
                  store.updateCustomization({
                    aiBudget: { ...this.custom.aiBudget, dailyTokens: n },
                  });
                }}"
              ></app-input>
            </div>
          </div>

          <div class="budget-usage-row">
            <span class="budget-usage-text">${t.viewTexts.ai.usageToday(
              store.todayUsage().requests,
              store.todayUsage().tokens
            )}</span>
            ${store.aiBudgetExhausted()
              ? html`<span class="budget-exhausted-tag">${t.viewTexts.ai.budgetExhaustedTag}</span>`
              : ''}
          </div>
        </app-section-card>

        <!-- Full Workspace JSON Backup Export & Import -->
        ${store.can('system:backup:export') || store.can('system:backup:manage')
          ? html`
              <app-section-card variant="panel" caption="${t.viewTexts.settings.backupTitle}">
                <span slot="icon">${iconDatabase(17)}</span>
                <p class="section-desc">${t.viewTexts.settings.backupDesc}</p>

                ${this.renderBackupStatsGrid(t)}

                <div class="ai-actions-bar">
                  ${store.can('system:backup:export')
                    ? html`
                        <app-button
                          size="sm"
                          variant="primary"
                          @click="${() => this.handleExportBackup()}"
                        >
                          <span slot="start">${iconDownload(14)}</span>
                          <span>${t.viewTexts.settings.backupExportBtn}</span>
                        </app-button>
                      `
                    : ''}

                  ${store.can('system:backup:manage')
                    ? html`
                        <app-button
                          size="sm"
                          variant="outline"
                          @click="${() => this.triggerBackupFileSelect()}"
                        >
                          <span slot="start">${iconUpload(14)}</span>
                          <span>${t.viewTexts.settings.backupImportBtn}</span>
                        </app-button>

                        <input
                          id="workspace-backup-file"
                          class="backup-file-input"
                          type="file"
                          accept=".json,application/json"
                          @change="${(e: Event) => void this.handleBackupFileSelected(e)}"
                        />
                      `
                    : ''}
                </div>

                ${this.backupStatusKind !== 'none'
                  ? html`
                      <div class="ai-status-banner is-${this.backupStatusKind}">
                        <span class="status-banner-icon">
                          ${this.backupStatusKind === 'ok' ? iconCheck(15) : iconAlertTriangle(15)}
                        </span>
                        <span>${this.backupStatusMessage}</span>
                      </div>
                    `
                  : ''}
              </app-section-card>
            `
          : ''}

        <!-- Reset Actions -->
        <div class="actions-footer">
          <app-button variant="outline" @click="${() => store.resetCustomization()}">
            ${t.settings.resetDefaults}
          </app-button>
        </div>
      </div>

      <app-confirm-dialog
        .open="${Boolean(this.pendingBackupImport)}"
        size="sm"
        variant="warning"
        caption="${t.viewTexts.confirmDialogs.backupImport.title}"
        action="${this.pendingBackupImport
          ? t.viewTexts.confirmDialogs.backupImport.action(
              this.formatBackupTimestamp(this.pendingBackupImport.exportedAt, t.common.locale),
              this.pendingBackupImport.totalRecords
            )
          : ''}"
        result="${t.viewTexts.confirmDialogs.backupImport.result}"
        .actionLabel="${t.viewTexts.confirmSectionLabels.action}"
        .resultLabel="${t.viewTexts.confirmSectionLabels.result}"
        .cancelLabel="${t.common.cancel}"
        .confirmLabel="${t.viewTexts.settings.backupImportConfirmLabel}"
        @cancel="${() => (this.pendingBackupImport = null)}"
        @confirm="${() => this.confirmBackupImport()}"
      ></app-confirm-dialog>
    `;
  }

  private renderBackupStatsGrid(t: ReturnType<typeof getTranslation>) {
    const s = this.backupSummary;
    const total = Object.values(s).reduce((sum, n) => sum + n, 0);
    const cards = [
      { label: t.viewTexts.settings.backupStatProjects, value: String(s.projects) },
      { label: t.viewTexts.settings.backupStatTasks, value: String(s.tasks) },
      { label: t.viewTexts.settings.backupStatContracts, value: String(s.contracts) },
      { label: t.viewTexts.settings.backupStatDirectories, value: String(s.directories) },
      { label: t.viewTexts.settings.backupStatTotal, value: String(total) },
    ];

    return html`
      <div class="backup-stats-grid">
        ${cards.map(
          (card) => html`
            <div class="backup-stat-card">
              <span class="backup-stat-val">${card.value}</span>
              <span class="backup-stat-label">${card.label}</span>
            </div>
          `
        )}
      </div>
    `;
  }

  private formatBackupTimestamp(iso: string, locale: string): string {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private handleExportBackup() {
    if (!store.can('system:backup:export')) return;
    const t = getTranslation(this.currentLang);
    const payload = store.exportWorkspaceBackup();
    if (!payload) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `projectflow-backup-${dateStamp}.json`;
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    const summary = store.getWorkspaceBackupSummary();
    const total = Object.values(summary).reduce((sum, n) => sum + n, 0);
    this.backupStatusKind = 'ok';
    this.backupStatusMessage = t.viewTexts.settings.backupExportOk(filename, total);
  }

  private triggerBackupFileSelect() {
    if (!store.can('system:backup:manage')) return;
    const input = this.shadowRoot?.querySelector<HTMLInputElement>('#workspace-backup-file');
    input?.click();
  }

  private async handleBackupFileSelected(e: Event) {
    if (!store.can('system:backup:manage')) return;
    const t = getTranslation(this.currentLang);
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const inspected = store.inspectWorkspaceBackup(text);
      if (!inspected.ok) {
        this.backupStatusKind = 'error';
        this.backupStatusMessage =
          inspected.errorCode === 'invalid_json'
            ? t.viewTexts.settings.backupInvalidJson
            : inspected.errorCode === 'unsupported_version'
            ? t.viewTexts.settings.backupUnsupportedVersion
            : t.viewTexts.settings.backupInvalidSchema;
        return;
      }
      this.backupStatusKind = 'none';
      this.backupStatusMessage = '';
      this.pendingBackupImport = inspected;
    } catch {
      this.backupStatusKind = 'error';
      this.backupStatusMessage = t.viewTexts.settings.backupReadError;
    }
  }

  private confirmBackupImport() {
    if (!store.can('system:backup:manage')) return;
    const pending = this.pendingBackupImport;
    this.pendingBackupImport = null;
    if (!pending) return;

    const result = store.importWorkspaceBackup(pending.payload);
    const t = getTranslation(store.customization.language);
    if (!result.ok) {
      this.backupStatusKind = 'error';
      this.backupStatusMessage =
        result.errorCode === 'invalid_json'
          ? t.viewTexts.settings.backupInvalidJson
          : result.errorCode === 'unsupported_version'
          ? t.viewTexts.settings.backupUnsupportedVersion
          : t.viewTexts.settings.backupInvalidSchema;
      return;
    }

    this.backupStatusKind = 'ok';
    this.backupStatusMessage = t.viewTexts.settings.backupImportOk(result.totalRecords);
    store.addNotification(
      'success',
      t.navigation.settings,
      t.viewTexts.settings.backupImportOk(result.totalRecords)
    );
  }

  private async handleDetectModels() {
    const t = getTranslation(this.currentLang);
    const endpoint = this.custom.aiEndpoint || DEFAULT_AI_ENDPOINT;
    this.aiTesting = true;
    this.aiStatusKind = 'none';
    this.aiStatusMessage = '';

    try {
      const models = await fetchAvailableModels(endpoint);
      this.detectedModels = models;
      if (models.length > 0) {
        if (!this.custom.aiModel?.trim()) {
          store.updateCustomization({ aiModel: models[0] });
        }
        this.aiStatusKind = 'ok';
        this.aiStatusMessage = t.viewTexts.ai.connectionOk(models.length, this.custom.aiModel || models[0]);
      } else {
        this.aiStatusKind = 'warn';
        this.aiStatusMessage = t.viewTexts.ai.noModelsFound;
      }
    } catch (err) {
      this.detectedModels = [];
      this.aiStatusKind = 'error';
      this.aiStatusMessage = formatAiError(err, endpoint, t);
    } finally {
      this.aiTesting = false;
    }
  }
}
