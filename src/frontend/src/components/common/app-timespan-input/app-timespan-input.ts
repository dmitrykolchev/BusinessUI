import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import styles from './app-timespan-input.css';

// detail of the `change` event (named event-detail interface, AGENTS.md §6)
export interface TimespanInputChangeDetail {
  value: number;
  formatted: string;
}

/** mouse-hold cadence, identical to keyboard auto-repeat: first delay 300ms, then 30 steps per second */
const REPEAT_FIRST_DELAY_MS = 300;
const REPEAT_INTERVAL_MS = 1000 / 30;

@customElement('app-timespan-input')
export class AppTimespanInput extends LitElement {
  @property({ type: String }) label: string = '';
  // the timespan in seconds; consumers keep numeric values, the field renders them in `format`
  @property({ type: Number }) value: number = 0;
  // no built-in limits: boundaries exist only when the consumer sets them
  @property({ type: Number }) minValue: number = -Infinity;
  @property({ type: Number }) maxValue: number = Infinity;
  // step of the +/- buttons in seconds (60 = one minute)
  @property({ type: Number }) step: number = 60;
  @property({ type: String }) format: 'hh:mm' | 'hh:mm:ss' | 'decimal' = 'hh:mm';
  @property({ type: String }) unit: string = '';
  // canonical control size scale (docs/ComponentApiSpecs.md, Priority E), md default = historical look
  @property({ type: String }) size: 'sm' | 'md' | 'lg' = 'md';
  // stepper placement: horizontal flanks the input (default), vertical stacks the buttons
  // in a column on the right side of the input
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
        ?disabled="${this.disabled || (increase ? this.value >= this.maxValue : this.value <= this.minValue)}"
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
        type="text"
        .value="${this.formatSeconds(this.value)}"
        ?disabled="${this.disabled}"
        @change="${this.handleInputChange}"
      />
    `;
  }

  private renderUnit() {
    return this.unit ? html`<span class="unit-tag">${this.unit}</span>` : '';
  }

  /** renders seconds in the selected display format: hh:mm, hh:mm:ss, or decimal hours */
  private formatSeconds(sec: number): string {
    const sign = sec < 0 ? '-' : '';
    const abs = Math.abs(sec);
    if (this.format === 'decimal') {
      return (sec / 3600).toFixed(4);
    }
    const h = Math.floor(abs / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const s = Math.round(abs % 60);
    const pad = (n: number) => String(n).padStart(2, '0');
    if (this.format === 'hh:mm:ss') {
      return `${sign}${h}:${pad(m)}:${pad(s)}`;
    }
    return `${sign}${h}:${pad(m)}`;
  }

  /** accepts hh:mm, hh:mm:ss and decimal hours ("1.25"), returns seconds */
  private parseTimespan(text: string): number | null {
    const t = text.trim();
    if (!t) return null;
    if (t.includes(':')) {
      const parts = t.split(':');
      if (parts.length < 2 || parts.length > 3) return null;
      const nums = parts.map((p) => Number(p));
      if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
      return nums[0] * 3600 + nums[1] * 60 + (parts.length === 3 ? nums[2] : 0);
    }
    const dec = Number(t.replace(',', '.'));
    if (!Number.isFinite(dec)) return null;
    return Math.round(dec * 3600);
  }

  private decrement() {
    const next = Math.max(this.minValue, this.value - this.step);
    if (next === this.value) {
      // boundary reached while the mouse is still held: stop the repeat
      this.stopRepeat();
      return;
    }
    this.setValue(next);
  }

  private increment() {
    const next = Math.min(this.maxValue, this.value + this.step);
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
    const parsed = this.parseTimespan(input.value);
    if (parsed !== null) {
      this.setValue(Math.min(this.maxValue, Math.max(this.minValue, parsed)));
    }
  }

  private setValue(newVal: number) {
    this.value = newVal;
    this.dispatchEvent(
      new CustomEvent<TimespanInputChangeDetail>('change', {
        detail: { value: this.value, formatted: this.formatSeconds(this.value) },
        bubbles: true,
        composed: true,
      })
    );
  }
}
