import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import styles from './app-page-header.css';

@customElement('app-page-header')
export class AppPageHeader extends LitElement {
  // Header caption — a custom property, NOT the native `title` attribute (AGENTS.md §4).
  @property({ type: String }) caption: string = '';
  @property({ type: String }) subtitle: string = '';

  static styles = styles;

  render() {
    return html`
      <div class="page-header">
        <div class="header-left">
          <slot name="icon"></slot>
          <div class="header-titles">
            ${this.caption ? html`<h1 class="title">${this.caption}</h1>` : ''}
            ${this.subtitle ? html`<p class="subtitle">${this.subtitle}</p>` : ''}
            <slot></slot>
          </div>
        </div>
        <div class="header-actions">
          <slot name="actions"></slot>
        </div>
      </div>
    `;
  }
}
