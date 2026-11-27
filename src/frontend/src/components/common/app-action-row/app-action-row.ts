import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import styles from './app-action-row.css';

export type ActionRowSize = 'sm' | 'md' | 'lg';

/**
 * Canonical action row for sets of action controls (icon app-buttons) in table
 * rows, cards and grids. Three alignment zones: children assigned to the
 * `start` slot hug the left edge, the default slot is centered, the `end` slot
 * hugs the right edge; empty zones collapse, so a single filled zone
 * reproduces the historical flex-start / center / flex-end rows.
 *
 * The size property sets the canonical control scale once: on every size
 * change and slotchange the row translates its size into the `size` attribute
 * of its app-button children (the app-toolbar pattern), so every button
 * matches the row scale without consumer styles. The row also owns the
 * historical action-button chrome: the 6px radius pin and the subtle hover
 * border for buttons without a semantic action (accept / reject / submit /
 * delete keep the component-supplied action palettes).
 */
@customElement('app-action-row')
export class AppActionRow extends LitElement {
  @property({ type: String, reflect: true }) size: ActionRowSize = 'md';

  static styles = styles;

  render() {
    return html`
      <div class="action-row" role="group">
        <div class="zone zone-start">
          <slot name="start" @slotchange="${this.propagateSize}"></slot>
        </div>
        <div class="zone zone-default">
          <slot @slotchange="${this.propagateSize}"></slot>
        </div>
        <div class="zone zone-end">
          <slot name="end" @slotchange="${this.propagateSize}"></slot>
        </div>
      </div>
    `;
  }

  protected firstUpdated() {
    this.propagateSize();
  }

  protected updated(changed: Map<string, unknown>) {
    if (changed.has('size')) {
      this.propagateSize();
    }
  }

  private propagateSize() {
    for (const child of Array.from(this.querySelectorAll('app-button'))) {
      child.setAttribute('size', this.size);
    }
  }
}
