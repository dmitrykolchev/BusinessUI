import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { AccentColor, ThemeBaseColors, ThemeMode } from '../../../types';
import { getTranslation } from '../../../i18n';
import { iconContrast } from '../../common/icons';
import '../../common/app-button/app-button';
import '../../common/app-page-header/app-page-header';
import '../../common/app-section-card/app-section-card';
import styles from './app-interface-settings.css';

interface BasePaletteOption {
  nameKey:
    | 'deepIndigo'
    | 'emeraldNight'
    | 'amberGraphite'
    | 'crystalSlate'
    | 'warmIvory'
    | 'arcticTeal'
    | 'nightCityNeon'
    | 'acidLime'
    | 'laserCyan'
    | 'zionMainframe'
    | 'codeRain'
    | 'redPill'
    | 'malibuDream'
    | 'bubblegumPop'
    | 'strawberryCream'
    | 'wcagYellowBlack'
    | 'wcagCyanBlack'
    | 'wcagPaperInk';
  colors: ThemeBaseColors;
}

const CURATED_BASE_PALETTES: Record<ThemeMode, BasePaletteOption[]> = {
  dark: [
    {
      nameKey: 'deepIndigo',
      colors: { bgCanvas: '#090d16', bgSurface: '#111827', textPrimary: '#f8fafc', accentPrimary: '#6366f1', borderSubtle: '#1e293b' },
    },
    {
      nameKey: 'emeraldNight',
      colors: { bgCanvas: '#06120f', bgSurface: '#0c1c18', textPrimary: '#ecfdf5', accentPrimary: '#10b981', borderSubtle: '#193830' },
    },
    {
      nameKey: 'amberGraphite',
      colors: { bgCanvas: '#111014', bgSurface: '#1b181f', textPrimary: '#faf8f5', accentPrimary: '#f59e0b', borderSubtle: '#2f2936' },
    },
  ],
  light: [
    {
      nameKey: 'crystalSlate',
      colors: { bgCanvas: '#f8fafc', bgSurface: '#ffffff', textPrimary: '#0f172a', accentPrimary: '#6366f1', borderSubtle: '#e2e8f0' },
    },
    {
      nameKey: 'warmIvory',
      colors: { bgCanvas: '#f6f3ec', bgSurface: '#fdfcf9', textPrimary: '#241f18', accentPrimary: '#d97706', borderSubtle: '#e3dccf' },
    },
    {
      nameKey: 'arcticTeal',
      colors: { bgCanvas: '#eef7f9', bgSurface: '#ffffff', textPrimary: '#0b2530', accentPrimary: '#0891b2', borderSubtle: '#cde3ea' },
    },
  ],
  cyberpunk: [
    {
      nameKey: 'nightCityNeon',
      colors: { bgCanvas: '#06040f', bgSurface: '#0d0a1f', textPrimary: '#f4f6ff', accentPrimary: '#ff2a85', borderSubtle: '#1e2d5e' },
    },
    {
      nameKey: 'acidLime',
      colors: { bgCanvas: '#040d09', bgSurface: '#081812', textPrimary: '#eafff3', accentPrimary: '#00ffa3', borderSubtle: '#144734' },
    },
    {
      nameKey: 'laserCyan',
      colors: { bgCanvas: '#030816', bgSurface: '#081129', textPrimary: '#eefaff', accentPrimary: '#00d9ff', borderSubtle: '#173866' },
    },
  ],
  matrix: [
    {
      nameKey: 'zionMainframe',
      colors: { bgCanvas: '#020603', bgSurface: '#050e08', textPrimary: '#dcfce7', accentPrimary: '#00ff41', borderSubtle: '#11331d' },
    },
    {
      nameKey: 'codeRain',
      colors: { bgCanvas: '#030906', bgSurface: '#07160e', textPrimary: '#d1fae5', accentPrimary: '#22c55e', borderSubtle: '#134029' },
    },
    {
      nameKey: 'redPill',
      colors: { bgCanvas: '#080305', bgSurface: '#13080c', textPrimary: '#ffe4e6', accentPrimary: '#f43f5e', borderSubtle: '#451422' },
    },
  ],
  barbie: [
    {
      nameKey: 'malibuDream',
      colors: { bgCanvas: '#fff1f7', bgSurface: '#ffffff', textPrimary: '#4a0729', accentPrimary: '#d61f77', borderSubtle: '#fbcfe8' },
    },
    {
      nameKey: 'bubblegumPop',
      colors: { bgCanvas: '#fdf4ff', bgSurface: '#ffffff', textPrimary: '#4a044e', accentPrimary: '#c026d3', borderSubtle: '#f5d0fe' },
    },
    {
      nameKey: 'strawberryCream',
      colors: { bgCanvas: '#fff5f7', bgSurface: '#ffffff', textPrimary: '#4c0519', accentPrimary: '#e11d48', borderSubtle: '#fecdd3' },
    },
  ],
  'high-contrast': [
    {
      nameKey: 'wcagYellowBlack',
      colors: { bgCanvas: '#000000', bgSurface: '#0a0a0a', textPrimary: '#ffffff', accentPrimary: '#fde047', borderSubtle: '#737373' },
    },
    {
      nameKey: 'wcagCyanBlack',
      colors: { bgCanvas: '#000000', bgSurface: '#0a0a0a', textPrimary: '#ffffff', accentPrimary: '#22d3ee', borderSubtle: '#737373' },
    },
    {
      nameKey: 'wcagPaperInk',
      colors: { bgCanvas: '#ffffff', bgSurface: '#ffffff', textPrimary: '#000000', accentPrimary: '#0033cc', borderSubtle: '#000000' },
    },
  ],
};

@customElement('app-interface-settings')
export class AppInterfaceSettings extends LitElement {
  @state() private custom = { ...store.customization };
  @state() private currentLang = store.customization.language;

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
  }

  render() {
    const t = getTranslation(this.currentLang);
    const activeTheme = this.custom.theme;
    const isDark = activeTheme === 'dark';
    const isLight = activeTheme === 'light';
    const isCyberpunk = activeTheme === 'cyberpunk';
    const isMatrix = activeTheme === 'matrix';
    const isBarbie = activeTheme === 'barbie';
    const isHighContrast = activeTheme === 'high-contrast';

    const effectiveBase = store.getEffectiveBaseColors(activeTheme);
    const hasOverrides =
      store.hasThemeOverrides(activeTheme) || this.custom.backgroundPreset === 'custom';

    const baseColorFields: { key: keyof ThemeBaseColors; label: string; token: string }[] = [
      { key: 'bgCanvas', label: t.settings.colorCanvas, token: '--bg-canvas' },
      { key: 'bgSurface', label: t.settings.colorSurface, token: '--bg-surface' },
      { key: 'textPrimary', label: t.settings.colorText, token: '--text-primary' },
      { key: 'accentPrimary', label: t.settings.colorAccent, token: '--accent-primary' },
      { key: 'borderSubtle', label: t.settings.colorBorder, token: '--border-subtle' },
    ];

    const accentOptions: { key: AccentColor; name: string; color: string }[] = [
      { key: 'indigo', name: 'Indigo', color: '#6366f1' },
      { key: 'emerald', name: 'Emerald', color: '#10b981' },
      { key: 'cyan', name: 'Cyan', color: '#06b6d4' },
      { key: 'violet', name: 'Violet', color: '#8b5cf6' },
      { key: 'amber', name: 'Amber', color: '#f59e0b' },
    ];

    const curatedPalettes = CURATED_BASE_PALETTES[activeTheme];

    return html`
      <div class="interface-settings-container">
        <app-page-header
          caption="${t.settings.interfaceTitle}"
          subtitle="${t.settings.interfaceSubtitle}"
        >
          <span slot="icon">${iconContrast(28)}</span>
        </app-page-header>

        <!-- Theme Mode -->
        <app-section-card variant="panel" caption="${t.settings.theme}">
          <div class="options-grid">
            <div
              class="option-card ${isDark ? 'is-active' : ''}"
              @click="${() => store.setTheme('dark')}"
            >
              <div class="theme-mini-strip">
                <span style="background: #090d16;"></span>
                <span style="background: #111827;"></span>
                <span style="background: #6366f1;"></span>
              </div>
              <div class="option-card-header">
                <span>${t.settings.themeDark}</span>
                ${isDark ? '✓' : ''}
              </div>
              <p class="option-card-desc">
                ${t.viewTexts.settings.darkDesc}
              </p>
            </div>

            <div
              class="option-card ${isLight ? 'is-active' : ''}"
              @click="${() => store.setTheme('light')}"
            >
              <div class="theme-mini-strip">
                <span style="background: #f8fafc;"></span>
                <span style="background: #ffffff;"></span>
                <span style="background: #6366f1;"></span>
              </div>
              <div class="option-card-header">
                <span>${t.settings.themeLight}</span>
                ${isLight ? '✓' : ''}
              </div>
              <p class="option-card-desc">
                ${t.viewTexts.settings.lightDesc}
              </p>
            </div>

            <div
              class="option-card is-cyberpunk ${isCyberpunk ? 'is-active' : ''}"
              @click="${() => store.setTheme('cyberpunk')}"
            >
              <div class="theme-mini-strip">
                <span style="background: #06040f;"></span>
                <span style="background: #ff2a85;"></span>
                <span style="background: #00f0ff;"></span>
              </div>
              <div class="option-card-header">
                <span>${t.settings.themeCyberpunk}</span>
                ${isCyberpunk ? '✓' : ''}
              </div>
              <p class="option-card-desc">${t.settings.themeCyberpunkDesc}</p>
            </div>

            <div
              class="option-card is-matrix ${isMatrix ? 'is-active' : ''}"
              @click="${() => store.setTheme('matrix')}"
            >
              <div class="theme-mini-strip">
                <span style="background: #020603;"></span>
                <span style="background: #050e08;"></span>
                <span style="background: #00ff41;"></span>
              </div>
              <div class="option-card-header">
                <span>${t.settings.themeMatrix}</span>
                ${isMatrix ? '✓' : ''}
              </div>
              <p class="option-card-desc">${t.settings.themeMatrixDesc}</p>
            </div>

            <div
              class="option-card is-barbie ${isBarbie ? 'is-active' : ''}"
              @click="${() => store.setTheme('barbie')}"
            >
              <div class="theme-mini-strip">
                <span style="background: #fff1f7;"></span>
                <span style="background: #f472b6;"></span>
                <span style="background: #d61f77;"></span>
              </div>
              <div class="option-card-header">
                <span>${t.settings.themeBarbie}</span>
                ${isBarbie ? '✓' : ''}
              </div>
              <p class="option-card-desc">${t.settings.themeBarbieDesc}</p>
            </div>

            <div
              class="option-card is-high-contrast ${isHighContrast ? 'is-active' : ''}"
              @click="${() => store.setTheme('high-contrast')}"
            >
              <div class="theme-mini-strip">
                <span style="background: #000000;"></span>
                <span style="background: #ffffff;"></span>
                <span style="background: #fde047;"></span>
              </div>
              <div class="option-card-header">
                <span>${t.settings.themeHighContrast}</span>
                ${isHighContrast ? '✓' : ''}
              </div>
              <p class="option-card-desc">${t.settings.themeHighContrastDesc}</p>
            </div>
          </div>
        </app-section-card>

        <!-- Customize Active Theme via Base Colors -->
        <app-section-card variant="panel" caption="${t.settings.baseColorsTitle}">
          ${hasOverrides
            ? html`
                <div slot="actions">
                  <app-button
                    size="sm"
                    variant="outline"
                    @click="${() => store.resetThemeBaseColors(activeTheme)}"
                  >
                    ${t.settings.resetThemeColors}
                  </app-button>
                </div>
              `
            : ''}
          <p class="section-desc">${t.settings.baseColorsDesc}</p>

          <div class="base-colors-grid">
            ${baseColorFields.map((field) => {
              const currentHex = effectiveBase[field.key];
              return html`
                <label class="base-color-card">
                  <div class="base-color-top">
                    <input
                      type="color"
                      class="base-color-input"
                      .value="${currentHex}"
                      @input="${(e: Event) =>
                        store.setThemeBaseColor(field.key, (e.target as HTMLInputElement).value)}"
                    />
                    <span class="color-hex">${currentHex.toUpperCase()}</span>
                  </div>
                  <div>
                    <div class="base-color-label">${field.label}</div>
                    <div class="base-color-token">${field.token}</div>
                  </div>
                </label>
              `;
            })}
          </div>

          <div class="base-palettes-row">
            <span class="base-palettes-label">${t.settings.basePalettes}:</span>
            <div class="base-palettes-list">
              ${curatedPalettes.map(
                (pal) => html`
                  <button
                    type="button"
                    class="base-palette-btn"
                    @click="${() => store.applyThemeBasePreset(pal.colors)}"
                  >
                    <span class="palette-dots">
                      <span class="palette-dot" style="background: ${pal.colors.bgCanvas};"></span>
                      <span class="palette-dot" style="background: ${pal.colors.bgSurface};"></span>
                      <span class="palette-dot" style="background: ${pal.colors.accentPrimary};"></span>
                      <span class="palette-dot" style="background: ${pal.colors.textPrimary};"></span>
                    </span>
                    <span>${t.viewTexts.settings.accentNames[pal.nameKey]}</span>
                  </button>
                `
              )}
            </div>
          </div>
        </app-section-card>

        <!-- Accent Colors -->
        ${!isHighContrast
          ? html`
              <app-section-card variant="panel" caption="${t.settings.accentColor}">
                <div class="accent-swatches">
                  ${accentOptions.map(
                    (acc) => html`
                      <div
                        class="accent-swatch ${this.custom.accentColor === acc.key && !this.custom.themeOverrides?.[activeTheme]?.accentPrimary ? 'is-active' : ''}"
                        style="background-color: ${acc.color}; --swatch-color: ${acc.color};"
                        @click="${() => store.setAccentColor(acc.key)}"
                        title="${acc.name}"
                      >
                        ${this.custom.accentColor === acc.key && !this.custom.themeOverrides?.[activeTheme]?.accentPrimary ? '✓' : ''}
                      </div>
                    `
                  )}
                </div>
              </app-section-card>
            `
          : ''}
      </div>
    `;
  }
}
