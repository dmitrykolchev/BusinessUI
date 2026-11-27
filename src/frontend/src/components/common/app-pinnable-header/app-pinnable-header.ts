import { LitElement, html } from 'lit';
import type { PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { getTranslation } from '../../../i18n';
import { iconChevronDown, iconPin } from '../icons';
import styles from './app-pinnable-header.css';

export interface PinnableHeaderChangeDetail {
  pinned: boolean;
}

export interface PinnableHeaderDrawerDetail {
  open: boolean;
}

type DrawerOpenReason = 'none' | 'hover' | 'manual';

@customElement('app-pinnable-header')
export class AppPinnableHeader extends LitElement {
  @property({ type: Boolean, reflect: true }) pinned: boolean = true;
  // Header caption — a custom property, NOT the native `title` attribute (AGENTS.md §4).
  @property({ type: String }) caption: string = '';
  @property({ type: String }) subtitle: string = '';
  @property({ type: String, attribute: 'pin-label' }) pinLabel: string = '';
  @property({ type: String, attribute: 'unpin-label' }) unpinLabel: string = '';
  @property({ type: String, attribute: 'expand-label' }) expandLabel: string = '';
  @property({ type: String, attribute: 'collapse-label' }) collapseLabel: string = '';
  @property({ type: String, attribute: 'unpinned-hint' }) unpinnedHint: string = '';
  @property({ type: Number, attribute: 'hover-delay' }) hoverDelay: number = 110;
  @property({ type: Number, attribute: 'close-delay' }) closeDelay: number = 240;

  @state() private drawerOpen: boolean = false;
  @state() private openReason: DrawerOpenReason = 'none';
  @state() private hasSummaryContent: boolean = false;
  @state() private currentLang = store.customization.language;

  private isPointerInside: boolean = false;
  private waitForPointerLeaveToReenableHover: boolean = false;
  private hoverTimer?: number;
  private closeTimer?: number;
  private focusTimer?: number;
  private portalObserver?: MutationObserver;
  private unsubscribe?: () => void;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.currentLang = store.customization.language;
    this.unsubscribe = store.subscribe(() => {
      if (this.currentLang !== store.customization.language) {
        this.currentLang = store.customization.language;
      }
    });
    document.addEventListener('pointerdown', this.handleDocumentPointerDown, true);
    window.addEventListener('keydown', this.handleWindowKeyDown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.unsubscribe?.();
    this.clearAllTimers();
    this.disconnectPortalObserver();
    document.removeEventListener('pointerdown', this.handleDocumentPointerDown, true);
    window.removeEventListener('keydown', this.handleWindowKeyDown);
  }

  protected willUpdate(changed: PropertyValues) {
    if (changed.has('pinned') && this.pinned) {
      this.clearAllTimers();
      this.disconnectPortalObserver();
      this.drawerOpen = false;
      this.openReason = 'none';
      this.waitForPointerLeaveToReenableHover = false;
    }
  }

  private clearHoverTimer() {
    if (this.hoverTimer !== undefined) {
      clearTimeout(this.hoverTimer);
      this.hoverTimer = undefined;
    }
  }

  private clearCloseTimer() {
    if (this.closeTimer !== undefined) {
      clearTimeout(this.closeTimer);
      this.closeTimer = undefined;
    }
  }

  private clearFocusTimer() {
    if (this.focusTimer !== undefined) {
      clearTimeout(this.focusTimer);
      this.focusTimer = undefined;
    }
  }

  private clearAllTimers() {
    this.clearHoverTimer();
    this.clearCloseTimer();
    this.clearFocusTimer();
  }

  private disconnectPortalObserver() {
    if (this.portalObserver) {
      this.portalObserver.disconnect();
      this.portalObserver = undefined;
    }
  }

  private hasOpenPortal(): boolean {
    return document.documentElement.classList.contains('has-open-portal');
  }

  private hasFocusInside(): boolean {
    const active = document.activeElement;
    if (!active) return false;
    return this === active || this.contains(active) || Boolean(this.shadowRoot?.activeElement);
  }

  private watchPortalClose() {
    if (this.portalObserver) return;
    this.portalObserver = new MutationObserver(() => {
      if (!this.hasOpenPortal()) {
        this.disconnectPortalObserver();
        if (
          !this.pinned &&
          this.drawerOpen &&
          this.openReason === 'hover' &&
          !this.isPointerInside &&
          !this.hasFocusInside()
        ) {
          this.scheduleHoverClose();
        }
      }
    });
    this.portalObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
  }

  private setDrawerState(open: boolean, reason: DrawerOpenReason) {
    if (this.drawerOpen === open && this.openReason === reason) return;
    this.drawerOpen = open;
    this.openReason = open ? reason : 'none';
    if (!open) {
      this.disconnectPortalObserver();
    }
    this.dispatchEvent(
      new CustomEvent<PinnableHeaderDrawerDetail>('drawer-change', {
        detail: { open },
        bubbles: true,
        composed: true,
      })
    );
  }

  private closeDrawer(suppressHoverUntilLeave: boolean = false) {
    this.clearAllTimers();
    if (suppressHoverUntilLeave && this.isPointerInside) {
      this.waitForPointerLeaveToReenableHover = true;
    }
    this.setDrawerState(false, 'none');
  }

  private handlePointerEnter = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    this.isPointerInside = true;
    this.clearCloseTimer();
    if (this.pinned || this.drawerOpen || this.waitForPointerLeaveToReenableHover) return;

    this.clearHoverTimer();
    this.hoverTimer = window.setTimeout(() => {
      this.hoverTimer = undefined;
      if (
        !this.pinned &&
        this.isPointerInside &&
        !this.drawerOpen &&
        !this.waitForPointerLeaveToReenableHover
      ) {
        this.setDrawerState(true, 'hover');
      }
    }, Math.max(0, this.hoverDelay));
  };

  private handlePointerLeave = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    this.isPointerInside = false;
    this.waitForPointerLeaveToReenableHover = false;
    this.clearHoverTimer();
    if (this.pinned || !this.drawerOpen || this.openReason !== 'hover') return;
    this.scheduleHoverClose();
  };

  private scheduleHoverClose() {
    this.clearCloseTimer();
    this.closeTimer = window.setTimeout(() => {
      this.closeTimer = undefined;
      if (this.pinned || !this.drawerOpen || this.openReason !== 'hover') return;
      if (this.isPointerInside || this.hasFocusInside()) return;
      if (this.hasOpenPortal()) {
        this.watchPortalClose();
        return;
      }
      this.setDrawerState(false, 'none');
    }, Math.max(80, this.closeDelay));
  }

  private handleFocusIn = () => {
    this.clearCloseTimer();
  };

  private handleFocusOut = () => {
    if (this.pinned || !this.drawerOpen || this.openReason !== 'hover') return;
    this.clearFocusTimer();
    this.focusTimer = window.setTimeout(() => {
      this.focusTimer = undefined;
      if (this.pinned || !this.drawerOpen || this.openReason !== 'hover') return;
      if (this.isPointerInside || this.hasFocusInside()) return;
      if (this.hasOpenPortal()) {
        this.watchPortalClose();
        return;
      }
      this.scheduleHoverClose();
    }, 120);
  };

  private handleDocumentPointerDown = (e: PointerEvent) => {
    if (this.pinned || !this.drawerOpen) return;
    const path = e.composedPath();
    if (path.includes(this)) return;
    const inPortal = path.some(
      (node) => node instanceof HTMLElement && node.tagName === 'APP-MODAL-PORTAL'
    );
    if (inPortal) return;
    this.closeDrawer(false);
  };

  private handleWindowKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    if (this.pinned || !this.drawerOpen) return;
    if (this.hasOpenPortal()) return;
    e.preventDefault();
    this.closeDrawer(true);
  };

  private handleCollapsedBarClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, app-button, app-link')) {
      return;
    }
    this.toggleDrawerManual();
  };

  private handleToggleDrawerClick = (e: MouseEvent) => {
    e.stopPropagation();
    this.toggleDrawerManual();
  };

  private toggleDrawerManual() {
    if (this.pinned) return;
    if (this.drawerOpen) {
      this.closeDrawer(true);
    } else {
      this.clearAllTimers();
      this.waitForPointerLeaveToReenableHover = false;
      this.setDrawerState(true, 'manual');
    }
  }

  private handleTogglePin = (e: MouseEvent) => {
    e.stopPropagation();
    const nextPinned = !this.pinned;
    this.clearAllTimers();
    this.disconnectPortalObserver();
    this.drawerOpen = false;
    this.openReason = 'none';
    this.waitForPointerLeaveToReenableHover = !nextPinned && this.isPointerInside;
    this.pinned = nextPinned;
    this.dispatchEvent(
      new CustomEvent<PinnableHeaderChangeDetail>('pin-change', {
        detail: { pinned: nextPinned },
        bubbles: true,
        composed: true,
      })
    );
  };

  private handleSummarySlotChange = (e: Event) => {
    const slot = e.target as HTMLSlotElement;
    const assigned = slot.assignedNodes({ flatten: true }).filter((n) => {
      if (n.nodeType === Node.ELEMENT_NODE) return true;
      return n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '';
    });
    this.hasSummaryContent = assigned.length > 0;
  };

  render() {
    const t = getTranslation(this.currentLang);
    const pt = t.pinnableHeader;
    const pinTooltip = this.pinLabel || pt.pinHeader;
    const unpinTooltip = this.unpinLabel || pt.unpinHeader;
    const expandTooltip = this.expandLabel || pt.expandDrawer;
    const collapseTooltip = this.collapseLabel || pt.collapseDrawer;
    const hintText = this.unpinnedHint || pt.unpinnedHint;

    const shellClasses = [
      'shell',
      this.pinned ? 'is-pinned' : 'is-unpinned',
      !this.pinned && this.drawerOpen ? 'is-drawer-open' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return html`
      <div class="${shellClasses}">
        ${!this.pinned
          ? html`
              <div
                class="hot-zone"
                aria-hidden="true"
                @pointerenter="${this.handlePointerEnter}"
                @pointerleave="${this.handlePointerLeave}"
              ></div>
            `
          : ''}
        ${!this.pinned && this.drawerOpen && this.openReason === 'manual'
          ? html`<div class="drawer-backdrop" @click="${() => this.closeDrawer(true)}"></div>`
          : ''}

        <div
          class="surface-region"
          @pointerenter="${this.handlePointerEnter}"
          @pointerleave="${this.handlePointerLeave}"
          @focusin="${this.handleFocusIn}"
          @focusout="${this.handleFocusOut}"
        >
          <div class="header-chrome">
            ${this.pinned
              ? html`
                  <div class="pinned-rail">
                    <slot name="pinned-actions"></slot>
                    <button
                      type="button"
                      class="chrome-btn is-pin is-active"
                      aria-pressed="true"
                      title="${unpinTooltip}"
                      aria-label="${unpinTooltip}"
                      @click="${this.handleTogglePin}"
                    >
                      <span class="pin-glyph">${iconPin(14)}</span>
                    </button>
                  </div>
                `
              : html`
                  <div
                    class="collapsed-bar"
                    title="${this.subtitle || hintText}"
                    @click="${this.handleCollapsedBarClick}"
                  >
                    <div class="collapsed-left">
                      <span class="collapsed-grip" aria-hidden="true"></span>
                      <span class="collapsed-icon"><slot name="icon"></slot></span>
                      ${this.caption ? html`<span class="collapsed-title">${this.caption}</span>` : ''}
                      <div class="collapsed-summary">
                        <slot name="summary" @slotchange="${this.handleSummarySlotChange}"></slot>
                        ${!this.hasSummaryContent
                          ? html`<span class="collapsed-hint">${hintText}</span>`
                          : ''}
                      </div>
                    </div>

                    <div class="collapsed-right">
                      <div class="collapsed-actions">
                        <slot name="collapsed-actions"></slot>
                      </div>
                      <button
                        type="button"
                        class="chrome-btn is-expand ${this.drawerOpen ? 'is-open' : ''}"
                        aria-expanded="${this.drawerOpen ? 'true' : 'false'}"
                        title="${this.drawerOpen ? collapseTooltip : expandTooltip}"
                        aria-label="${this.drawerOpen ? collapseTooltip : expandTooltip}"
                        @click="${this.handleToggleDrawerClick}"
                      >
                        <span class="chevron-glyph">${iconChevronDown(15)}</span>
                      </button>
                      <button
                        type="button"
                        class="chrome-btn is-pin"
                        aria-pressed="false"
                        title="${pinTooltip}"
                        aria-label="${pinTooltip}"
                        @click="${this.handleTogglePin}"
                      >
                        <span class="pin-glyph">${iconPin(14)}</span>
                      </button>
                    </div>
                  </div>
                `}
          </div>

          <div
            class="panel-viewport"
            aria-hidden="${!this.pinned && !this.drawerOpen ? 'true' : 'false'}"
            ?inert="${!this.pinned && !this.drawerOpen}"
          >
            <div class="panel-body">
              <slot></slot>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-pinnable-header': AppPinnableHeader;
  }
}
