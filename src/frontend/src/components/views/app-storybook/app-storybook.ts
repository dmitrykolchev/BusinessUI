import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { ComponentStoryMeta } from '../../../types/storybook';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { buildSnippet, getComponentProps, getComponentSlots } from '../../../domain/component-meta';
import { iconCode, iconCopy, iconRefreshCw } from '../../common/icons';
import '../../common/app-button/app-button';
import styles from './app-storybook.css';

// Import all component story definitions
import buttonMeta from '../../common/app-button/app-button.story';
import buttonGroupMeta from '../../common/app-button-group/app-button-group.story';
import toggleButtonMeta from '../../common/app-toggle-button/app-toggle-button.story';
import dropdownButtonMeta from '../../common/app-dropdown-button/app-dropdown-button.story';
import splitButtonMeta from '../../common/app-split-button/app-split-button.story';
import toolbarMeta from '../../common/app-toolbar/app-toolbar.story';
import actionRowMeta from '../../common/app-action-row/app-action-row.story';
import toolbarButtonMeta from '../../common/app-toolbar-button/app-toolbar-button.story';
import toolbarSeparatorMeta from '../../common/app-toolbar-separator/app-toolbar-separator.story';
import tabsMeta from '../../common/app-tabs/app-tabs.story';
import tabItemMeta from '../../common/app-tab-item/app-tab-item.story';
import codeEditorMeta from '../../common/app-code-editor/app-code-editor.story';
import menuMeta from '../../common/app-menu/app-menu.story';
import menuItemMeta from '../../common/app-menu-item/app-menu-item.story';
import menuHeaderMeta from '../../common/app-menu-header/app-menu-header.story';
import menuDividerMeta from '../../common/app-menu-divider/app-menu-divider.story';
import badgeMeta from '../../common/app-badge/app-badge.story';
import entityEmblemMeta from '../../common/app-entity-emblem/app-entity-emblem.story';
import materialIconMeta from '../../common/app-material-icon/app-material-icon.story';
import materialIconGalleryMeta from '../../common/app-material-icon-gallery/app-material-icon-gallery.story';
import materialIconsViewMeta from '../app-material-icons/app-material-icons.story';
import segmentedSwitchMeta from '../../common/app-segmented-switch/app-segmented-switch.story';
import radioGroupMeta from '../../common/app-radio-group/app-radio-group.story';
import optionMeta from '../../common/app-option/app-option.story';
import metaItemMeta from '../../common/app-meta-item/app-meta-item.story';
import cardFooterMeta from '../../common/app-card-footer/app-card-footer.story';
import linkMeta from '../../common/app-link/app-link.story';
import inputMeta from '../../common/app-input/app-input.story';
import otpInputMeta from '../../common/app-otp-input/app-otp-input.story';
import textareaMeta from '../../common/app-textarea/app-textarea.story';
import numberMeta from '../../common/app-number-input/app-number-input.story';
import dateMeta from '../../common/app-date-input/app-date-input.story';
import selectMeta from '../../common/app-select/app-select.story';
import entitySelectorMeta from '../../common/app-entity-selector/app-entity-selector.story';
import entityLookupMeta from '../../common/app-entity-lookup/app-entity-lookup.story';
import comboboxMeta from '../../common/app-combobox/app-combobox.story';
import checkboxMeta from '../../common/app-checkbox/app-checkbox.story';
import switchMeta from '../../common/app-switch/app-switch.story';
import modalMeta from '../../common/app-modal/app-modal.story';
import drawerMeta from '../../common/app-drawer/app-drawer.story';
import modalPortalMeta from '../../common/app-modal-portal/app-modal-portal.story';
import toastMeta from '../../common/app-toast/app-toast.story';
import activityMeta from '../../common/app-activity-panel/app-activity-panel.story';
import taskModalMeta from '../../common/app-task-modal/app-task-modal.story';
import emptyStateMeta from '../../common/app-empty-state/app-empty-state.story';
import kpiStripMeta from '../../common/app-kpi-strip/app-kpi-strip.story';
import sectionCardMeta from '../../common/app-section-card/app-section-card.story';
import statusChipMeta from '../../common/app-status-chip/app-status-chip.story';
import filterBarMeta from '../../common/app-filter-bar/app-filter-bar.story';
import formGridMeta from '../../common/app-form-grid/app-form-grid.story';
import contractFormMeta from '../../common/app-contract-form/app-contract-form.story';
import companyFormMeta from '../../common/app-company-form/app-company-form.story';
import counterpartyFormMeta from '../../common/app-counterparty-form/app-counterparty-form.story';
import employeeFormMeta from '../../common/app-employee-form/app-employee-form.story';
import absenceFormMeta from '../../common/app-absence-form/app-absence-form.story';
import projectFormMeta from '../../common/app-project-form/app-project-form.story';
import documentFormMeta from '../../common/app-document-form/app-document-form.story';
import tagsRowMeta from '../../common/app-tags-row/app-tags-row.story';
import colorSwatchesMeta from '../../common/app-color-swatches/app-color-swatches.story';
import confirmDialogMeta from '../../common/app-confirm-dialog/app-confirm-dialog.story';
import metaGridMeta from '../../common/app-meta-grid/app-meta-grid.story';
import progressBarMeta from '../../common/app-progress-bar/app-progress-bar.story';
import avatarMeta from '../../common/app-avatar/app-avatar.story';
import personaMeta from '../../common/app-persona/app-persona.story';
import presenceIconMeta from '../../common/app-presence-icon/app-presence-icon.story';
import moneyMeta from '../../common/app-money/app-money.story';
import paginationMeta from '../../common/app-pagination/app-pagination.story';
import fileDropzoneMeta from '../../common/app-file-dropzone/app-file-dropzone.story';
import documentPreviewerMeta from '../../common/app-document-previewer/app-document-previewer.story';
import taskAiPanelMeta from '../../common/app-task-ai-panel/app-task-ai-panel.story';
import appDataGridColumnMeta from '../../common/app-data-grid-column/app-data-grid-column.story';
import bankAccountCardMeta from '../../common/app-bank-account-card/app-bank-account-card.story';
import bankAccountFormMeta from '../../common/app-bank-account-form/app-bank-account-form.story';
import bankRequisitesMeta from '../../common/app-bank-requisites/app-bank-requisites.story';
import contactCardMeta from '../../common/app-contact-card/app-contact-card.story';
import contactFormMeta from '../../common/app-contact-form/app-contact-form.story';
import counterpartyContactsMeta from '../../common/app-counterparty-contacts/app-counterparty-contacts.story';
import ganttMeta from '../../common/app-gantt/app-gantt.story';
import projectAttachmentsMeta from '../../common/app-project-attachments/app-project-attachments.story';
import bankSummaryMeta from '../../common/app-bank-summary/app-bank-summary.story';
import analysisSummaryMeta from '../../common/app-analysis-summary/app-analysis-summary.story';
import markdownMeta from '../../common/app-markdown/app-markdown.story';
import contextChipMeta from '../../common/app-context-chip/app-context-chip.story';
import contextChipsListMeta from '../../common/app-context-chips-list/app-context-chips-list.story';
import draggableListItemMeta from '../../common/app-draggable-list-item/app-draggable-list-item.story';
import draggableListMeta from '../../common/app-draggable-list/app-draggable-list.story';
import directoryRecordModalMeta from '../../common/app-directory-record-modal/app-directory-record-modal.story';
import reminderFormMeta from '../../common/app-reminder-form/app-reminder-form.story';
import recurrenceEditorMeta from '../../common/app-recurrence-editor/app-recurrence-editor.story';
import entityRemindersMeta from '../../common/app-entity-reminders/app-entity-reminders.story';
import reminderCardMeta from '../../common/app-reminder-card/app-reminder-card.story';
import tableScrollMeta from '../../common/app-table-scroll/app-table-scroll.story';
import tableColumnMeta from '../../common/app-table-column/app-table-column.story';
import dataTableMeta from '../../common/app-data-table/app-data-table.story';
import cardsTableMeta from '../../common/app-cards-table/app-cards-table.story';
import commandPaletteMeta from '../../common/app-command-palette/app-command-palette.story';

import headerMeta from '../../layout/app-header/app-header.story';
import sidebarMeta from '../../layout/app-sidebar/app-sidebar.story';
import sidebarGroupMeta from '../../layout/app-sidebar-group/app-sidebar-group.story';
import sidebarItemMeta from '../../layout/app-sidebar-item/app-sidebar-item.story';
import pageHeaderMeta from '../../common/app-page-header/app-page-header.story';
import pinnableHeaderMeta from '../../common/app-pinnable-header/app-pinnable-header.story';
import detailShellMeta from '../../common/app-detail-shell/app-detail-shell.story';

import metricCardMeta from '../../dashboard/app-metric-card/app-metric-card.story';
import chartCardMeta from '../../dashboard/app-chart-card/app-chart-card.story';
import projectProgressMeta from '../../dashboard/app-project-progress/app-project-progress.story';

import dashboardMeta from '../app-dashboard/app-dashboard.story';
import kanbanMeta from '../app-kanban/app-kanban.story';
import taskDetailMeta from '../app-task-detail/app-task-detail.story';
import dataGridMeta from '../app-data-grid/app-data-grid.story';
import taskGridMeta from '../app-task-grid/app-task-grid.story';
import calendarMeta from '../app-calendar/app-calendar.story';
import projectsMeta from '../app-projects/app-projects.story';
import projectDetailMeta from '../app-project-detail/app-project-detail.story';
import projectChatMeta from '../app-project-chat/app-project-chat.story';
import knowledgeBaseMeta from '../app-knowledge-base/app-knowledge-base.story';
import blogMeta from '../app-blog/app-blog.story';
import documentsMeta from '../app-documents/app-documents.story';
import companiesMeta from '../app-companies/app-companies.story';
import companyDetailMeta from '../app-company-detail/app-company-detail.story';
import employeesMeta from '../app-employees/app-employees.story';
import employeeDetailMeta from '../app-employee-detail/app-employee-detail.story';
import counterpartiesMeta from '../app-counterparties/app-counterparties.story';
import counterpartyDetailMeta from '../app-counterparty-detail/app-counterparty-detail.story';
import contactsMeta from '../app-contacts/app-contacts.story';
import contractsMeta from '../app-contracts/app-contracts.story';
import contractDetailMeta from '../app-contract-detail/app-contract-detail.story';
import settingsMeta from '../app-settings/app-settings.story';
import profileSettingsMeta from '../app-profile-settings/app-profile-settings.story';
import directoriesMeta from '../app-directories/app-directories.story';
import remindersMeta from '../app-reminders/app-reminders.story';
import reminderDetailMeta from '../app-reminder-detail/app-reminder-detail.story';
import authMeta from '../app-auth/app-auth.story';
import designTokensMeta from '../app-design-tokens/app-design-tokens.story';
import accessControlMeta from '../app-access-control/app-access-control.story';
import rbacRolesMeta from '../../common/app-rbac-roles/app-rbac-roles.story';
import rbacProjectMatrixMeta from '../../common/app-rbac-project-matrix/app-rbac-project-matrix.story';
import rbacPermissionsMeta from '../../common/app-rbac-permissions/app-rbac-permissions.story';
import rbacUsersInspectorMeta from '../../common/app-rbac-users-inspector/app-rbac-users-inspector.story';

const ALL_STORIES: ComponentStoryMeta[] = [
  buttonMeta,
  buttonGroupMeta,
  toggleButtonMeta,
  dropdownButtonMeta,
  splitButtonMeta,
  toolbarMeta,
  actionRowMeta,
  toolbarButtonMeta,
  toolbarSeparatorMeta,
  tabsMeta,
  tabItemMeta,
  codeEditorMeta,
  menuMeta,
  menuItemMeta,
  menuHeaderMeta,
  menuDividerMeta,
  badgeMeta,
  entityEmblemMeta,
  materialIconMeta,
  materialIconGalleryMeta,
  materialIconsViewMeta,
  linkMeta,
  segmentedSwitchMeta,
  radioGroupMeta,
  optionMeta,
  metaItemMeta,
  cardFooterMeta,
  checkboxMeta,
  switchMeta,
  inputMeta,
  otpInputMeta,
  textareaMeta,
  numberMeta,
  dateMeta,
  selectMeta,
  entitySelectorMeta,
  entityLookupMeta,
  comboboxMeta,
  modalMeta,
  drawerMeta,
  modalPortalMeta,
  taskModalMeta,
  contractFormMeta,
  companyFormMeta,
  counterpartyFormMeta,
  employeeFormMeta,
  absenceFormMeta,
  projectFormMeta,
  documentFormMeta,
  reminderFormMeta,
  recurrenceEditorMeta,
  tagsRowMeta,
  colorSwatchesMeta,
  emptyStateMeta,
  kpiStripMeta,
  sectionCardMeta,
  statusChipMeta,
  filterBarMeta,
  formGridMeta,
  confirmDialogMeta,
  metaGridMeta,
  progressBarMeta,
  avatarMeta,
  personaMeta,
  presenceIconMeta,
  moneyMeta,
  paginationMeta,
  fileDropzoneMeta,
  documentPreviewerMeta,
  taskAiPanelMeta,
  appDataGridColumnMeta,
  bankAccountCardMeta,
  bankAccountFormMeta,
  bankRequisitesMeta,
  contactCardMeta,
  contactFormMeta,
  counterpartyContactsMeta,
  ganttMeta,
  projectAttachmentsMeta,
  bankSummaryMeta,
  analysisSummaryMeta,
  markdownMeta,
  contextChipMeta,
  contextChipsListMeta,
  draggableListItemMeta,
  draggableListMeta,
  directoryRecordModalMeta,
  entityRemindersMeta,
  reminderCardMeta,
  tableScrollMeta,
  tableColumnMeta,
  dataTableMeta,
  cardsTableMeta,
  commandPaletteMeta,
  toastMeta,
  activityMeta,
  headerMeta,
  sidebarMeta,
  sidebarGroupMeta,
  sidebarItemMeta,
  pageHeaderMeta,
  pinnableHeaderMeta,
  detailShellMeta,
  metricCardMeta,
  chartCardMeta,
  projectProgressMeta,
  dashboardMeta,
  kanbanMeta,
  taskDetailMeta,
  dataGridMeta,
  taskGridMeta,
  calendarMeta,
  projectsMeta,
  projectDetailMeta,
  projectChatMeta,
  knowledgeBaseMeta,
  blogMeta,
  documentsMeta,
  companiesMeta,
  companyDetailMeta,
  employeesMeta,
  employeeDetailMeta,
  counterpartiesMeta,
  counterpartyDetailMeta,
  contactsMeta,
  contractsMeta,
  contractDetailMeta,
  directoriesMeta,
  remindersMeta,
  reminderDetailMeta,
  settingsMeta,
  profileSettingsMeta,
  accessControlMeta,
  rbacRolesMeta,
  rbacProjectMatrixMeta,
  rbacPermissionsMeta,
  rbacUsersInspectorMeta,
  designTokensMeta,
  authMeta,
];

@customElement('app-storybook')
export class AppStorybook extends LitElement {
  @state() private selectedComponentName: string = 'app-button';
  @state() private searchQuery: string = '';
  @state() private viewportWidth: 'full' | 'tablet' | 'mobile' = 'full';
  @state() private playgroundCode: string = buildSnippet('app-button');
  // story cards with the example source panel expanded (keyed by story name)
  @state() private openStoryCode: Set<string> = new Set();

  /** User edits per component, preserved while browsing the storybook. */
  private playgroundEdits: Map<string, string> = new Map();

  static styles = styles;

  private get selectedMeta(): ComponentStoryMeta {
    return (
      ALL_STORIES.find((s) => s.component === this.selectedComponentName) ||
      ALL_STORIES[0]
    );
  }

  private selectComponent(name: string) {
    this.selectedComponentName = name;
    this.playgroundCode = this.playgroundEdits.get(name) ?? buildSnippet(name);
  }

  private handleEditorInput(value: string) {
    this.playgroundCode = value;
    this.playgroundEdits.set(this.selectedComponentName, value);
  }

  private resetPlayground() {
    const tag = this.selectedComponentName;
    this.playgroundEdits.delete(tag);
    this.playgroundCode = buildSnippet(tag);
  }

  private async copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback for contexts where the async clipboard API is unavailable.
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      document.body.removeChild(ta);
      return ok;
    }
  }

  private toggleStoryCode(name: string) {
    const next = new Set(this.openStoryCode);
    if (next.has(name)) {
      next.delete(name);
    } else {
      next.add(name);
    }
    this.openStoryCode = next;
  }

  private async copyStoryCode(code: string) {
    const t = getTranslation(store.customization.language);
    const ok = await this.copyText(code);
    store.addNotification(
      ok ? 'success' : 'warning',
      t.viewTexts.storybook.copyBtn,
      ok ? t.viewTexts.storybook.storyCodeCopiedToast : t.viewTexts.storybook.storyCodeCopyFailedToast,
    );
  }

  private async copyPlayground() {
    const t = getTranslation(store.customization.language);
    const ok = await this.copyText(this.playgroundCode);
    store.addNotification(
      ok ? 'success' : 'warning',
      t.viewTexts.storybook.copyBtn,
      ok ? t.viewTexts.storybook.copiedToast : t.viewTexts.storybook.copyFailedToast,
    );
  }

  render() {
    const t = getTranslation(store.customization.language);
    const meta = this.selectedMeta;
    const query = this.searchQuery.toLowerCase().trim();

    const filteredStories = ALL_STORIES.filter((s) => {
      if (!query) return true;
      return (
        s.title.toLowerCase().includes(query) ||
        s.component.toLowerCase().includes(query) ||
        s.description.toLowerCase().includes(query)
      );
    });

    const categories = Array.from(new Set(filteredStories.map((s) => s.category || 'General')));

    const viewportMaxWidth =
      this.viewportWidth === 'mobile'
        ? '375px'
        : this.viewportWidth === 'tablet'
        ? '768px'
        : '100%';

    return html`
      <div class="storybook-layout">
        <!-- Sidebar -->
        <aside class="sb-sidebar">
          <div class="sb-header">
            <div class="sb-brand">
              <span class="sb-logo-badge">STORYBOOK</span>
              <span class="sb-title">Lit Components (${ALL_STORIES.length})</span>
            </div>
            <input
              type="text"
              class="sb-search-box"
              placeholder="${t.viewTexts.storybook.searchPlaceholder}"
              .value="${this.searchQuery}"
              @input="${(e: InputEvent) => {
                this.searchQuery = (e.target as HTMLInputElement).value;
              }}"
            />
          </div>

          <div class="sb-nav">
            ${categories.map((cat) => {
              const catStories = filteredStories.filter((s) => (s.category || 'General') === cat);
              return html`
                <div class="sb-group">
                  <span class="sb-group-title">${cat}</span>
                  ${catStories.map((story) => {
                    const isSelected = story.component === this.selectedComponentName;
                    return html`
                      <div
                        class="sb-item ${isSelected ? 'is-selected' : ''}"
                        @click="${() => this.selectComponent(story.component)}"
                      >
                        <span>${story.title.split('/')[1] || story.title}</span>
                        <span class="sb-item-count">${story.stories.length}</span>
                      </div>
                    `;
                  })}
                </div>
              `;
            })}
          </div>
        </aside>

        <!-- Canvas Area -->
        <main class="sb-canvas-area">
          <header class="sb-canvas-toolbar">
            <div class="sb-meta-header">
              <div class="sb-component-title">
                <span>${meta.title}</span>
                <span class="sb-tag">&lt;${meta.component}&gt;</span>
              </div>
              <div class="sb-component-desc">${meta.description}</div>
            </div>

            <div class="sb-viewports-controls">
              <button
                class="sb-tool-btn ${this.viewportWidth === 'full' ? 'is-active' : ''}"
                @click="${() => (this.viewportWidth = 'full')}"
                title="Desktop 100%"
              >
                100%
              </button>
              <button
                class="sb-tool-btn ${this.viewportWidth === 'tablet' ? 'is-active' : ''}"
                @click="${() => (this.viewportWidth = 'tablet')}"
                title="Tablet 768px"
              >
                768px
              </button>
              <button
                class="sb-tool-btn ${this.viewportWidth === 'mobile' ? 'is-active' : ''}"
                @click="${() => (this.viewportWidth = 'mobile')}"
                title="Mobile 375px"
              >
                375px
              </button>
            </div>
          </header>

          <div class="sb-canvas-body">
            <div class="sb-viewport-wrapper" style="max-width: ${viewportMaxWidth};">
              <!-- Stories -->
              <section class="sb-section">
                <h3 class="sb-section-title">${t.viewTexts.storybook.storiesSection(meta.stories.length)}</h3>
                <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                  ${meta.stories.map(
                    (story) => html`
                      <div class="sb-story-card">
                        <div class="sb-story-header">
                          <div>
                            <span class="sb-story-name">${story.name}</span>
                            ${story.description
                              ? html`<div class="sb-story-desc">${story.description}</div>`
                              : ''}
                          </div>
                          <button
                            class="sb-tool-btn ${this.openStoryCode.has(story.name) ? 'is-active' : ''}"
                            @click="${() => this.toggleStoryCode(story.name)}"
                            title="${this.openStoryCode.has(story.name)
                              ? t.viewTexts.storybook.hideCode
                              : t.viewTexts.storybook.showCode}"
                          >
                            ${iconCode(14)}
                            <span>${this.openStoryCode.has(story.name)
                              ? t.viewTexts.storybook.hideCode
                              : t.viewTexts.storybook.showCode}</span>
                          </button>
                        </div>
                        <div class="sb-story-stage">
                          ${story.render()}
                        </div>
                        ${this.openStoryCode.has(story.name)
                          ? html`
                              <div class="sb-story-code-wrap">
                                <div class="sb-story-code-actions">
                                  <button
                                    class="sb-tool-btn"
                                    @click="${() => this.copyStoryCode(story.render.toString())}"
                                  >
                                    ${iconCopy(14)}
                                    <span>${t.viewTexts.storybook.copyBtn}</span>
                                  </button>
                                </div>
                                <pre class="sb-story-code">${story.render.toString()}</pre>
                              </div>
                            `
                          : ''}
                      </div>
                    `
                  )}
                </div>
              </section>

              <!-- Live Playground -->
              <section class="sb-section">
                <h3 class="sb-section-title">${t.viewTexts.storybook.playgroundTitle}</h3>
                <pre class="sb-import-line">${this.buildImportLine(meta)}</pre>
                <div class="sb-playground-grid">
                  <div class="sb-editor-col">
                    <span class="sb-col-label">${t.viewTexts.storybook.editorLabel}</span>
                    <div class="sb-editor-box">
                      <div class="sb-editor-actions">
                        <app-button
                          class="sb-icon-btn"
                          size="xs"
                          variant="icon"
                          title="${t.viewTexts.storybook.resetBtn}"
                          aria-label="${t.viewTexts.storybook.resetBtn}"
                          @click="${() => this.resetPlayground()}"
                        >
                          <span slot="start">${iconRefreshCw(15)}</span>
                        </app-button>
                        <app-button
                          class="sb-icon-btn"
                          size="xs"
                          variant="icon"
                          title="${t.viewTexts.storybook.copyBtn}"
                          aria-label="${t.viewTexts.storybook.copyBtn}"
                          @click="${() => this.copyPlayground()}"
                        >
                          <span slot="start">${iconCopy(14)}</span>
                        </app-button>
                      </div>
                      <textarea
                        class="sb-code-editor"
                        spellcheck="false"
                        .value="${this.playgroundCode}"
                        @input="${(e: InputEvent) =>
                          this.handleEditorInput((e.target as HTMLTextAreaElement).value)}"
                      ></textarea>
                    </div>
                  </div>
                  <div class="sb-preview-col">
                    <span class="sb-col-label">${t.viewTexts.storybook.previewLabel}</span>
                    <div class="sb-preview-stage" .innerHTML="${this.playgroundCode}"></div>
                  </div>
                </div>
              </section>

              <!-- API Specification -->
              ${this.renderApiSpec(meta, t)}
            </div>
          </div>
        </main>
      </div>
    `;
  }

  private buildImportLine(meta: ComponentStoryMeta): string {
    const pascalName = meta.component
      .split('-')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join('');

    const isCommon =
      meta.category !== 'Dashboard' &&
      meta.category !== 'Layout' &&
      meta.category !== 'Views';

    return isCommon
      ? `import { ${pascalName} } from '@/src/components/common';`
      : `import '@/src/components/${
          meta.category === 'Dashboard'
            ? 'dashboard'
            : meta.category === 'Layout'
              ? 'layout'
              : 'views'
        }/${meta.component}/${meta.component}';`;
  }

  private renderApiSpec(meta: ComponentStoryMeta, t: ReturnType<typeof getTranslation>) {
    const props = getComponentProps(meta.component);
    const doc = meta.propsDoc || {};

    return html`
      <section class="sb-section">
        <h3 class="sb-section-title">${t.viewTexts.storybook.apiSpecTitle(meta.component)}</h3>

        ${props.length === 0
          ? html`<p class="sb-no-props">${t.viewTexts.storybook.noProps}</p>`
          : html`
              <table class="sb-props-table">
                <thead>
                  <tr>
                    <th>${t.viewTexts.storybook.thProp}</th>
                    <th>${t.viewTexts.storybook.thAttr}</th>
                    <th>${t.viewTexts.storybook.thType}</th>
                    <th>${t.viewTexts.storybook.thDefault}</th>
                    <th>${t.viewTexts.storybook.thDescription}</th>
                  </tr>
                </thead>
                <tbody>
                  ${props.map(
                    (p) => html`
                      <tr>
                        <td><span class="sb-prop-name">${p.prop}</span></td>
                        <td>
                          ${p.attribute
                            ? html`<code class="sb-prop-attr">${p.attribute}</code>`
                            : html`<span class="sb-prop-only">.prop</span>`}
                        </td>
                        <td><span class="sb-prop-type">${p.type}</span></td>
                        <td><code class="sb-prop-default">${p.defaultValue || '—'}</code></td>
                        <td>${doc[p.prop] || ''}</td>
                      </tr>
                    `
                  )}
                </tbody>
              </table>
            `}

        ${meta.eventsDoc && Object.keys(meta.eventsDoc).length > 0
          ? html`
              <h4 class="sb-subsection-title">${t.viewTexts.storybook.eventsTitle}</h4>
              <table class="sb-props-table">
                <thead>
                  <tr>
                    <th>${t.viewTexts.storybook.thEvent}</th>
                    <th>${t.viewTexts.storybook.thDetail}</th>
                    <th>${t.viewTexts.storybook.thDescription}</th>
                  </tr>
                </thead>
                <tbody>
                  ${Object.entries(meta.eventsDoc).map(
                    ([name, ev]) => html`
                      <tr>
                        <td><span class="sb-prop-name">${name}</span></td>
                        <td><code class="sb-prop-default">${ev.detail}</code></td>
                        <td>${ev.description}</td>
                      </tr>
                    `,
                  )}
                </tbody>
              </table>
            `
          : ''}

        ${meta.typesDoc && meta.typesDoc.length > 0
          ? meta.typesDoc.map(
              (td) => html`
                <h4 class="sb-subsection-title">${t.viewTexts.storybook.typesTitle}</h4>
                <div class="sb-type-block">
                  <div class="sb-type-header">
                    <code class="sb-prop-default">${td.name}</code>
                    <span>— ${td.description}</span>
                  </div>
                  <table class="sb-props-table">
                    <thead>
                      <tr>
                        <th>${t.viewTexts.storybook.thField}</th>
                        <th>${t.viewTexts.storybook.thDescription}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${Object.entries(td.fields).map(
                        ([field, note]) => html`
                          <tr>
                            <td><span class="sb-prop-name">${field}</span></td>
                            <td>${note}</td>
                          </tr>
                        `,
                      )}
                    </tbody>
                  </table>
                </div>
              `
            )
          : ''}

        ${(() => {
          const slots = getComponentSlots(meta.component);
          const slotDoc = meta.slotsDoc || {};
          if (slots.length === 0) return html`<p class="sb-no-props">${t.viewTexts.storybook.noSlots}</p>`;
          return html`
            <h4 class="sb-subsection-title">${t.viewTexts.storybook.slotsTitle}</h4>
            <table class="sb-props-table">
              <thead>
                <tr>
                  <th>${t.viewTexts.storybook.thSlot}</th>
                  <th>${t.viewTexts.storybook.thDescription}</th>
                </tr>
              </thead>
              <tbody>
                ${slots.map(
                  (slot) => html`
                    <tr>
                      <td><span class="sb-prop-name">${slot === '(default)' ? slot : `"${slot}"`}</span></td>
                      <td>${slotDoc[slot] || ''}</td>
                    </tr>
                  `
                )}
              </tbody>
            </table>
          `;
        })()}

        ${meta.childrenDoc
          ? html`
              <h4 class="sb-subsection-title">${t.viewTexts.storybook.childrenTitle}</h4>
              <table class="sb-props-table">
                <thead>
                  <tr>
                    <th>${t.viewTexts.storybook.thChild}</th>
                    <th>${t.viewTexts.storybook.thDescription}</th>
                  </tr>
                </thead>
                <tbody>
                  ${Object.entries(meta.childrenDoc).map(
                    ([tag, desc]) => html`
                      <tr>
                        <td><span class="sb-prop-name">&lt;${tag}&gt;</span></td>
                        <td>${desc}</td>
                      </tr>
                    `
                  )}
                </tbody>
              </table>
            `
          : ''}
      </section>
    `;
  }
}
