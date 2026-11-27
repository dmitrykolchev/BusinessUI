import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import styles from './app-number-input.css';

// detail of the `change` event (named event-detail interface, AGENTS.md §6)
export interface NumberInputChangeDetail {
  value: number;
}

/** mouse-hold cadence, identical to keyboard auto-repeat: first delay 300ms, then 30 steps per second */
const REPEAT_FIRST_DELAY_MS = 300;
const REPEAT_INTERVAL_MS = 1000 / 30;

@customElement('app-number-input')
export class AppNumberInput extends LitElement {
  @property({ type: String }) label: string = '';
  @property({ type: Number }) value: number = 0;
  @property({ type: Number }) min: number = 0;
  @property({ type: Number }) max: number = 1000;
  @property({ type: Number }) step: number = 1;
  @property({ type: String }) unit: string = '';
  // canonical control size scale (docs/ComponentApiSpecs.md, Priority E), md default = historical look
  @property({ type: String }) size: 'sm' | 'md' | 'lg' = 'md';
  // stepper placement: horizontal flanks the input (default, historical look), vertical stacks
  // the buttons in a column on the right side of the input
  @property({ type: String }) layout: 'horizontal' | 'vertical' = 'horizontal';
  @property({ type: Boolean }) disabled: boolean = false;

  static styles = styles;

  private repeatStartTimer: ReturnType<typeof setTimeout> | null = null;
  private repeatIntervalTimer: ReturnType<typeof setInterval> | null = null;

  render() {
    return html`
      <div class="form-group">
        ${this.label ? html`<label>${this.label}</label>` : ''}
        <div class="stepper-wrapper size-${this.size} layout-${this.layout}">
          ${this.layout === 'vertical'
            ? html`
                ${this.renderInput()}
                ${this.renderUnit()}
                <div class="step-column">
                  ${this.renderStepButton('increase')}
                  ${this.renderStepButton('decrease')}
                </div>
              `
            : html`
                ${this.renderStepButton('decrease')}
                ${this.renderInput()}
                ${this.renderUnit()}
                ${this.renderStepButton('increase')}
              `}
        </div>
      </div>
    `;
  }

  private renderStepButton(kind: 'decrease' | 'increase') {
    const increase = kind === 'increase';
    return html`
      <button
        type="button"
        class="step-btn"
        ?disabled="${this.disabled || (increase ? this.value >= this.max : this.value <= this.min)}"
        @click="${(e: MouseEvent) => (e.detail === 0 ? (increase ? this.increment() : this.decrement()) : null)}"
        @pointerdown="${() => this.startRepeat(() => (increase ? this.increment() : this.decrement()))}"
        @pointerup="${() => this.stopRepeat()}"
        @pointerleave="${() => this.stopRepeat()}"
        @pointercancel="${() => this.stopRepeat()}"
        aria-label="${increase ? 'Increase' : 'Decrease'}"
      >
        <span class="step-glyph">${increase ? '+' : '-'}</span>
      </button>
    `;
  }

  private renderInput() {
    return html`
      <input
        type="number"
        .value="${this.value.toString()}"
        min="${this.min}"
        max="${this.max}"
        step="${this.step}"
        ?disabled="${this.disabled}"
        @change="${this.handleInputChange}"
      />
    `;
  }

  private renderUnit() {
    return this.unit ? html`<span class="unit-tag">${this.unit}</span>` : '';
  }

  private decrement() {
    const next = Math.max(this.min, this.value - this.step);
    if (next === this.value) {
      // boundary reached while the mouse is still held: stop the repeat
      this.stopRepeat();
      return;
    }
    this.setValue(next);
  }

  private increment() {
    const next = Math.min(this.max, this.value + this.step);
    if (next === this.value) {
      this.stopRepeat();
      return;
    }
    this.setValue(next);
  }

  /** mouse-hold repeat: one step on pointerdown, then after REPEAT_FIRST_DELAY_MS a step
     every REPEAT_INTERVAL_MS — the keyboard auto-repeat cadence */
  private startRepeat(step: () => void) {
    this.stopRepeat();
    step();
    this.repeatStartTimer = setTimeout(() => {
      this.repeatIntervalTimer = setInterval(step, REPEAT_INTERVAL_MS);
    }, REPEAT_FIRST_DELAY_MS);
  }

  private stopRepeat() {
    if (this.repeatStartTimer !== null) {
      clearTimeout(this.repeatStartTimer);
      this.repeatStartTimer = null;
    }
    if (this.repeatIntervalTimer !== null) {
      clearInterval(this.repeatIntervalTimer);
      this.repeatIntervalTimer = null;
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopRepeat();
  }

  private handleInputChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const val = parseFloat(input.value);
    if (!isNaN(val)) {
      this.setValue(Math.min(this.max, Math.max(this.min, val)));
    }
  }

  private setValue(newVal: number) {
    this.value = newVal;
    this.dispatchEvent(
      new CustomEvent<NumberInputChangeDetail>('change', {
        detail: { value: this.value },
        bubbles: true,
        composed: true,
      })
    );
  }
}
