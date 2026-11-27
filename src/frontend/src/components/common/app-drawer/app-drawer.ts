import { LitElement, html, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { getTranslation } from '../../../i18n';
import { store } from '../../../state/store';
import { SupportedLang } from '../../../types';
import { PortalHandle, portalManager } from '../app-modal-portal/app-modal-portal';
import { iconX } from '../icons';
import '../app-button/app-button';
import styles from './app-drawer.css';

export type DrawerPlacement = 'start' | 'end' | 'top' | 'bottom';

/**
 * Side drawer overlay with three regions: header (caption + header-actions slot +
 * close button), body (default slot) and footer (footer slot, rendered only when
 * filled). `placement` docks the panel to the start / end / top / bottom edge of
 * the viewport; `--drawer-size` sets the cross-axis dimension (width for
 * start/end, height for top/bottom, default 380px). Opens as a portal layer like
 * app-modal — backdrop click and Escape close it and fire `close`. `inline`
 * renders the backdrop + panel in place without mounting to the portal, for
 * consumers that already own their portal layer (activity panel).
 */
@customElement('app-drawer')
export class AppDrawer extends LitElement {
  @property({ type: Boolean, reflect: true }) open: boolean = false;
  @property({ type: String }) placement: DrawerPlacement = 'end';
  @property({ type: String }) caption: string = '';
  @property({ type: Boolean }) hideClose: boolean = false;
  /** Optional header icon rendered before the caption */
  @property({ type: Object, attribute: false }) headerIcon: TemplateResult | null = null;
  /** Render in place without mounting to the portal layer (portal-owning consumers) */
  @property({ type: Boolean }) inline: boolean = false;

  @state() private isVisualOpen: boolean = false;
  @state() private footerFilled: boolean = false;
  @state() private currentLang: SupportedLang = store.customization.language;

  private portalHandle: PortalHandle | null = null;
  private anchorComment: Comment | null = null;
  private closeTimer: number | null = null;
  private isMovingPortal: boolean = false;
  private unsubscribe: (() => void) | null = null;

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
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    if (this.isMovingPortal) return;

    if (this.closeTimer !== null) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }
    if (this.portalHandle) {
      this.portalHandle.close();
      this.portalHandle = null;
    }
    if (this.anchorComment) {
      this.anchorComment.remove();
      this.anchorComment = null;
    }
  }

  protected updated(changed: Map<PropertyKey, unknown>) {
    if (this.inline) return;
    if (changed.has('open')) {
      if (this.open) {
        this.mountInPortal();
      } else {
        this.scheduleRestoreFromPortal();
      }
    }
  }

  private mountInPortal() {
    if (this.closeTimer !== null) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }

    if (!this.portalHandle) {
      if (!this.anchorComment && this.parentNode) {
        this.anchorComment = document.createComment('app-drawer-anchor');
        this.parentNode.insertBefore(this.anchorComment, this);
      }
      this.isMovingPortal = true;
      try {
        this.portalHandle = portalManager.mountElement({
          kind: 'modal',
          element: this,
          closeOnBackdrop: false,
          onClose: () => this.close(),
        });
      } finally {
        this.isMovingPortal = false;
      }
    }

    this.portalHandle.setActive(true);
    requestAnimationFrame(() => {
      if (this.open) {
        this.isVisualOpen = true;
      }
    });
  }

  private scheduleRestoreFromPortal() {
    // Снимать визуальное состояние вне цикла обновления: сет @state внутри
    // updated() планирует второй цикл (lit dev-mode «change-in-update»).
    queueMicrotask(() => {
      if (!this.open) {
        this.isVisualOpen = false;
      }
    });
    this.portalHandle?.setActive(false);

    if (this.closeTimer !== null) {
      window.clearTimeout(this.closeTimer);
    }
    // the panel slide-out runs 200ms; restore to the anchor after it finishes
    this.closeTimer = window.setTimeout(() => {
      this.closeTimer = null;
      if (!this.open) {
        this.restoreFromPortal();
      }
    }, 220);
  }

  private restoreFromPortal() {
    if (!this.portalHandle && !this.anchorComment) return;
    this.isMovingPortal = true;
    try {
      if (this.portalHandle) {
        this.portalHandle.close();
        this.portalHandle = null;
      }
      if (this.anchorComment?.parentNode) {
        this.anchorComment.parentNode.insertBefore(this, this.anchorComment);
        this.anchorComment.remove();
      }
      this.anchorComment = null;
    } finally {
      this.isMovingPortal = false;
    }
  }

  private handleFooterSlotChange(e: Event) {
    const slot = e.target as HTMLSlotElement;
    this.footerFilled = slot.assignedNodes({ flatten: true }).some(
      (n) => n.nodeType === Node.ELEMENT_NODE || (n.textContent || '').trim() !== ''
    );
  }

  render() {
    const visualOpen = this.inline ? this.open : this.isVisualOpen;

    return html`
      <div
        class="drawer-backdrop ${visualOpen ? 'is-open' : ''}"
        @click="${this.close}"
      >
        <div
          class="drawer-panel placement-${this.placement}"
          role="dialog"
          aria-modal="true"
          aria-label="${this.caption || getTranslation(this.currentLang).common.close}"
          @click="${(e: MouseEvent) => e.stopPropagation()}"
        >
          <div class="drawer-header">
            <div class="drawer-title">
              ${this.headerIcon ? html`<span class="title-icon">${this.headerIcon}</span>` : ''}
              ${this.caption || html`<slot name="title"></slot>`}
            </div>
            <div class="header-actions">
              <slot name="header-actions"></slot>
              ${this.hideClose
                ? ''
                : html`
                    <app-button
                      class="close-btn"
                      size="sm"
                      variant="icon"
                      aria-label="${getTranslation(this.currentLang).common.close}"
                      @click="${this.close}"
                    >
                      <span slot="start">${iconX(16)}</span>
                    </app-button>
                  `}
            </div>
          </div>
          <div class="drawer-body">
            <slot></slot>
          </div>
          ${this.footerFilled
            ? html`
                <div class="drawer-footer">
                  <slot name="footer" @slotchange="${this.handleFooterSlotChange}"></slot>
                </div>
              `
            : html`<slot name="footer" @slotchange="${this.handleFooterSlotChange}" hidden></slot>`}
        </div>
      </div>
    `;
  }

  private close() {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new CustomEvent('close', { bubbles: true, composed: true }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-drawer': AppDrawer;
  }
}
