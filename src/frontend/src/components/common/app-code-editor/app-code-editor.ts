import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type * as Monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import JsonWorker from 'monaco-editor/language/json/json.worker?worker';
import styles from './app-code-editor.css';

// detail of the `change` event (named event-detail interface, AGENTS.md §6)
export interface CodeEditorChangeDetail {
  value: string;
}

// Monaco is loaded lazily (dynamic import splits it into its own chunk). Its CSS
// cannot rely on bundler css-import injection: the project's litCssPlugin turns
// every .css import into a lit CSSResult that is never injected, and shadow DOM
// does not see head styles anyway. So the component ships the aggregated
// monaco stylesheet (min/vs/editor/editor.main.css, same MIT package) as inline
// text and injects it into every instance's shadow root; Monaco's own dynamic
// theme rules are injected into the same shadow root by the library.
import monacoCssText from '../../../../node_modules/monaco-editor/min/vs/editor/editor.main.css?inline';

let monacoPromise: Promise<typeof Monaco> | null = null;

function loadMonaco(): Promise<typeof Monaco> {
  if (!monacoPromise) {
    monacoPromise = import('monaco-editor');
  }
  return monacoPromise;
}

// The bundler inlines the package's codicon.ttf into this css import as a base64
// data URL, and Chrome never loads an @font-face declared inside a shadow root:
// every codicon icon (find widget, suggest widget, scrollbars) renders as a tofu
// box. The font is self-hosted from the same package at /fonts/codicon.ttf and
// declared in src/index.css (document scope); shadow trees resolve font-family
// against the document font set, so Monaco's `.codicon` rules only need the dead
// data-URL rule stripped from the injected stylesheet.
function stripCodiconFace(cssText: string): string {
  return cssText.replace(/@font-face\{font-family:codicon;[^}]*\}/, '');
}

const monacoShadowCss = stripCodiconFace(monacoCssText);

function injectMonacoStyles(shadowRoot: ShadowRoot) {
  const st = document.createElement('style');
  st.textContent = monacoShadowCss;
  shadowRoot.appendChild(st);
}

// Monaco's overflow/context widgets (find-widget tooltips, suggest popups) render
// inside the shadow root: they paint in the component's stacking context and get
// covered by the modal surface. A light-DOM layer anchored at the editor host rect
// hosts the context-view element — Monaco positions widget children with offsets
// relative to that anchor, so geometry is preserved. The stylesheet is copied
// because the light DOM does not see the shadow-root styles. The layer is click-
// transparent (pointer-events: none); the context-view re-enables its own events.
const widgetsLayers = new WeakMap<ShadowRoot, HTMLElement>();

function syncWidgetsLayer(shadowRoot: ShadowRoot, hostEl: HTMLElement): HTMLElement {
  let layer = widgetsLayers.get(shadowRoot);
  if (!layer) {
    layer = document.createElement('div');
    const st = document.createElement('style');
    st.textContent = monacoShadowCss;
    layer.appendChild(st);
    // hover tooltips must not wrap: a two-line tooltip ("Close (Escape)") grows
    // downward over the find widget's ✕ button and swallows its clicks. One line
    // keeps the tooltip above the toolbar, click-through restored. The workbench
    // hover rule sets white-space: pre-wrap with higher specificity, so nowrap is
    // important.
    const nowrap = document.createElement('style');
    nowrap.textContent =
      '.monaco-hover .markdown-hover > .hover-contents:not(.code-hover-contents)' +
      '{ word-wrap: normal; overflow-wrap: normal; white-space: nowrap; }' +
      '.monaco-hover .hover-contents { white-space: nowrap !important; }';
    layer.appendChild(nowrap);
    // Monaco scopes most widget rules under a .monaco-editor ancestor
    // (suggest panel background/border, hover border/color, list row colors),
    // so widgets hosted here — outside the editor's .monaco-editor container —
    // would never match them. Tagging the layer as a .monaco-editor re-enables
    // those rules for everything it hosts; the base .monaco-editor rule is
    // neutralised by the patch below, because the layer must stay transparent
    // and click-through instead of painting an editor surface over the editor.
    layer.classList.add('monaco-component', 'monaco-editor');
    document.body.appendChild(layer);
    widgetsLayers.set(shadowRoot, layer);
  }
  // Monaco emits its theme colors as a rule matching `.monaco-editor,
  // .monaco-diff-editor, .monaco-component` (standaloneThemeService) and
  // injects it as a .monaco-colors style inside the editor's shadow root —
  // widgets relocated into this light-DOM layer match neither selector, so
  // without the classes they render with undefined --vscode-* variables
  // (transparent backgrounds, invisible text). The classes make the mirrored
  // theme stylesheet apply here too; the only bare .monaco-component rule
  // in editor.main.css sets the monaco font family, which the widgets want.
  // Re-asserted on every sync so a layer that outlived a code update heals.
  layer.classList.add('monaco-component', 'monaco-editor');
  // The base .monaco-editor rule paints an editor surface (opaque background)
  // onto the layer; the layer must stay transparent so the editor shows
  // through between widgets. Existence-checked so layers created before this
  // patch existed heal on the next sync as well.
  if (!layer.querySelector('style[data-layer-patch]')) {
    const patch = document.createElement('style');
    patch.setAttribute('data-layer-patch', '');
    patch.textContent =
      '[data-code-editor-widgets].monaco-editor{background-color:transparent;}' +
      '[data-code-editor-widgets].monaco-editor .overflowingContentWidgets,' +
      '[data-code-editor-widgets].monaco-editor .overflowingOverlayWidgets{background-color:transparent;}';
    layer.appendChild(patch);
  }
  const r = hostEl.getBoundingClientRect();
  layer.style.cssText =
    'position:fixed;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width +
    'px;height:' + r.height + 'px;z-index:10000;pointer-events:none;';
  // marker for the modal portal's Escape guard: keys typed in this layer belong to
  // the code editor (find widget, suggest popup), not to the modal
  layer.setAttribute('data-code-editor-widgets', '');
  return layer;
}

function removeWidgetsLayer(shadowRoot: ShadowRoot) {
  const layer = widgetsLayers.get(shadowRoot);
  if (layer) {
    layer.remove();
    widgetsLayers.delete(shadowRoot);
  }
}

// Monaco injects its runtime styles (context-view popup layer, widget motion
// rules) into document.head; shadow DOM does not see head styles, so every
// monaco style added to head is mirrored as a fresh <style> into every mounted
// instance's shadow root. The clones are plain elements without the vite dev id,
// so the dev client never dedupes them away.
const editorShadowRoots = new Set<ShadowRoot>();
const mirroredStyleTexts = new Set<string>();

function isMonacoStyle(text: string): boolean {
  return text.includes('.monaco-editor') || text.includes('.context-view') || text.includes('.monaco-component');
}

function mirrorStyleToRoots(text: string) {
  if (mirroredStyleTexts.has(text)) {
    return;
  }
  mirroredStyleTexts.add(text);
  for (const sr of editorShadowRoots) {
    const st = document.createElement('style');
    st.textContent = text;
    sr.appendChild(st);
  }
}

function mirrorHeadStyles() {
  for (const s of Array.from(document.head.querySelectorAll('style'))) {
    const t = s.textContent || '';
    if (isMonacoStyle(t)) {
      mirrorStyleToRoots(t);
    }
  }
}

let headObserverStarted = false;

function startHeadObserver() {
  if (headObserverStarted) {
    return;
  }
  headObserverStarted = true;
  mirrorHeadStyles();
  const observer = new MutationObserver((records) => {
    for (const rec of records) {
      for (const node of Array.from(rec.addedNodes)) {
        if (node instanceof HTMLStyleElement) {
          const t = node.textContent || '';
          if (isMonacoStyle(t)) {
            mirrorStyleToRoots(t);
          }
        }
      }
    }
  });
  observer.observe(document.head, { childList: true, subtree: true });
}

function registerShadowRoot(shadowRoot: ShadowRoot) {
  editorShadowRoots.add(shadowRoot);
  startHeadObserver();
  ensureContextViewLayer();
  mirrorHeadStyles();
}

// Monaco's body-level context-view host (popups that leave the editor DOM) sits
// below the modal portal (z-index 9000), so suggestion and hover popups opened
// inside a modal render under the modal surface. A head style lifts the layer
// above every portal entry; it is a plain element without the vite dev id.
let contextViewLayerAdded = false;

function ensureContextViewLayer() {
  if (contextViewLayerAdded) {
    return;
  }
  contextViewLayerAdded = true;
  const st = document.createElement('style');
  st.textContent = '.context-view { z-index: 10000; }';
  document.head.appendChild(st);
}

let workerEnvConfigured = false;

// Monaco's stock themes (vs / vs-dark) carry their own palette that clashes with
// the app tokens. A custom theme is defined from the component's computed CSS
// tokens — and covers Monaco's full color registry, so the editor surface, text,
// line numbers, cursor, selection, find matches, suggest / hover widgets, lists,
// inputs, scrollbars and sticky scroll all follow the active application theme.
function hexOf(color: string): string {
  // Monaco validates every theme color with /^#?([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/ —
  // a shorthand token value (#fff) throws "Illegal value for token color" and the
  // editor fails to create. Any CSS color is normalized here: 3/4-digit shorthand
  // expanded, rgb()/rgba() (comma or space syntax) converted, alpha kept as 8 digits.
  const t = color.trim();
  const hex = t.replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return '#' + hex;
  }
  if (/^[0-9a-fA-F]{8}$/.test(hex)) {
    return '#' + hex;
  }
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return '#' + hex.split('').map((c) => c + c).join('');
  }
  if (/^[0-9a-fA-F]{4}$/.test(hex)) {
    const rgb = hex.slice(0, 3).split('').map((c) => c + c).join('');
    return '#' + rgb + hex[3] + hex[3];
  }
  const m = t.match(/^rgba?\(([^)]*)\)$/);
  if (m) {
    const parts = m[1].split(/[,\s/]+/).filter((s) => s !== '').map(parseFloat);
    if (parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n))) {
      const h = (n: number) =>
        Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
      let out = '#' + h(parts[0]) + h(parts[1]) + h(parts[2]);
      if (parts.length >= 4 && Number.isFinite(parts[3])) {
        out += h(Math.max(0, Math.min(1, parts[3])) * 255);
      }
      return out;
    }
  }
  return '#1e1e1e';
}

// Every value handed to monaco.editor.defineTheme must match the library's
// validator /^#?([0-9A-Fa-f]{6})([0-9A-Fa-f]{2})?$/ — six hex digits, optionally
// plus two alpha digits. Shorthand (#fff) or rgb()/rgba() throw "Illegal value
// for token color" and break editor creation. alpha() composes translucent
// eight-digit variants of six-digit palette colors; validatedThemeColors()
// re-checks every map entry against the same regex before defineTheme sees it.
function alpha(hex: string, a: number): string {
  const base = /^#[0-9a-fA-F]{6}/.test(hex) ? hex.slice(0, 7) : '#000000';
  const aa = Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, '0');
  return base + aa;
}

const MONACO_THEME_COLOR = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

function validatedThemeColors(colors: Record<string, string>, fallback: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, value] of Object.entries(colors)) {
    out[id] = MONACO_THEME_COLOR.test(value) ? value : fallback;
  }
  return out;
}

// Canonical palettes for the theme property. The application tokens drive the
// editor when the requested base matches the active app theme; on a mismatch the
// fixed palette of that base is used, because reading the same tokens in both
// bases makes the theme attribute change nothing (the background stays identical).
// The semantic slots mirror the BusinessUI status tokens (--color-danger and
// friends) so error / warning / info squiggles, badges and widgets follow the
// active theme instead of the stock monaco hues.
type EditorPalette = {
  bg: string;
  fg: string;
  accent: string;
  accentHover: string;
  muted: string;
  subtle: string;
  canvas: string;
  highlight: string;
  error: string;
  warning: string;
  info: string;
  success: string;
  onAccent: string;
  onWarning: string;
  shadow: string;
};

const DARK_PALETTE: EditorPalette = {
  bg: '#111827',
  fg: '#f8fafc',
  accent: '#6366f1',
  accentHover: '#4f46e5',
  muted: '#64748b',
  subtle: '#334155',
  canvas: '#090d16',
  highlight: '#1a2438',
  error: '#f87171',
  warning: '#fbbf24',
  info: '#38bdf8',
  success: '#34d399',
  onAccent: '#ffffff',
  onWarning: '#111827',
  shadow: '#000000a6',
};

const LIGHT_PALETTE: EditorPalette = {
  bg: '#ffffff',
  fg: '#0f172a',
  accent: '#6366f1',
  accentHover: '#4f46e5',
  muted: '#64748b',
  subtle: '#e2e8f0',
  canvas: '#f8fafc',
  highlight: '#f1f5f9',
  error: '#dc2626',
  warning: '#d97706',
  info: '#0284c7',
  success: '#059669',
  onAccent: '#ffffff',
  onWarning: '#ffffff',
  shadow: '#0f172a1f',
};

// Categorical hues not derived from app tokens (chart series, bracket pair
// guides, confetti) — they encode meaning rather than theme, so both bases
// share them.
const CHART_HUES = {
  red: '#ef4444',
  green: '#22c55e',
  blue: '#3b82f6',
  yellow: '#eab308',
  orange: '#f97316',
  purple: '#a855f7',
};

const BRACKET_HUES = ['#6366f1', '#22c55e', '#e879f9', '#f59e0b', '#38bdf8', '#fb7185'];

const CONFETTI_HUES = ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#a855f7', '#14b8a6'];

let themeSeq = 0;

function appThemeIsLight(): boolean {
  return document.documentElement.getAttribute('data-theme') === 'light';
}

// Full-registry theme colors: every ID Monaco's standalone bundle registers
// (vs/platform/theme/common/colors/*, vs/editor/common/core/editorColorRegistry.js,
// contrib registries) so widgets and overlays adapt to the app theme, not just
// the core editor keys. symbolIcon.* are intentionally left to the base theme:
// they carry language semantics (class / method / field hues), the same category
// as syntax token rules, which are inherited as well.
function appThemeColors(p: EditorPalette, dark: boolean): Record<string, string> {
  return {
    // --- base / workbench text & surfaces ---
    foreground: p.fg,
    strongForeground: p.fg,
    disabledForeground: alpha(p.muted, 0.7),
    errorForeground: p.error,
    descriptionForeground: p.muted,
    'icon.foreground': p.muted,
    focusBorder: p.accent,
    contrastBorder: p.subtle,
    contrastActiveBorder: p.accent,
    'selection.background': alpha(p.accent, 0.4),
    'textSeparator.foreground': p.subtle,
    'textLink.foreground': p.accent,
    'textLink.activeForeground': p.accentHover,
    'textPreformat.foreground': p.fg,
    'textPreformat.background': p.highlight,
    'textPreformat.border': p.subtle,
    'textBlockQuote.background': p.highlight,
    'textBlockQuote.border': p.accent,
    'textCodeBlock.background': p.highlight,
    'widget.shadow': p.shadow,
    'widget.border': p.subtle,
    'actionBar.toggledBackground': alpha(p.accent, 0.2),

    // --- badges & status ---
    'badge.background': p.accent,
    'badge.foreground': p.onAccent,
    'activityErrorBadge.background': p.error,
    'activityErrorBadge.foreground': p.onAccent,
    'activityWarningBadge.background': p.warning,
    'activityWarningBadge.foreground': p.onWarning,
    'progressBar.background': p.accent,
    'problemsErrorIcon.foreground': p.error,
    'problemsWarningIcon.foreground': p.warning,
    'problemsInfoIcon.foreground': p.info,
    'search.resultsInfoForeground': p.muted,

    // --- breadcrumbs ---
    'breadcrumb.background': p.canvas,
    'breadcrumb.foreground': p.muted,
    'breadcrumb.focusForeground': p.accent,
    'breadcrumb.activeSelectionForeground': p.accent,
    'breadcrumbPicker.background': p.canvas,

    // --- buttons ---
    'button.background': p.accent,
    'button.border': p.accent,
    'button.foreground': p.onAccent,
    'button.hoverBackground': p.accentHover,
    'button.separator': alpha(p.onAccent, 0.4),
    'button.secondaryBackground': p.highlight,
    'button.secondaryBorder': p.subtle,
    'button.secondaryForeground': p.fg,
    'button.secondaryHoverBackground': p.subtle,

    // --- charts (categorical series + chrome) ---
    'chart.axis': p.muted,
    'chart.guide': alpha(p.muted, 0.3),
    'chart.line': p.accent,
    'charts.foreground': p.fg,
    'charts.lines': alpha(p.muted, 0.4),
    'charts.red': CHART_HUES.red,
    'charts.green': CHART_HUES.green,
    'charts.blue': CHART_HUES.blue,
    'charts.yellow': CHART_HUES.yellow,
    'charts.orange': CHART_HUES.orange,
    'charts.purple': CHART_HUES.purple,
    'confetti.color1': CONFETTI_HUES[0],
    'confetti.color2': CONFETTI_HUES[1],
    'confetti.color3': CONFETTI_HUES[2],
    'confetti.color4': CONFETTI_HUES[3],
    'confetti.color5': CONFETTI_HUES[4],
    'confetti.color6': CONFETTI_HUES[5],

    // --- checkbox & radio ---
    'checkbox.background': p.canvas,
    'checkbox.border': p.subtle,
    'checkbox.foreground': p.fg,
    'checkbox.selectBackground': p.accent,
    'checkbox.selectBorder': p.accent,
    'checkbox.disabled.background': p.highlight,
    'checkbox.disabled.foreground': alpha(p.muted, 0.6),
    'radio.activeBackground': alpha(p.accent, 0.2),
    'radio.activeBorder': p.accent,
    'radio.activeForeground': p.accent,
    'radio.inactiveBackground': p.canvas,
    'radio.inactiveBorder': p.subtle,
    'radio.inactiveForeground': p.muted,
    'radio.inactiveHoverBackground': p.highlight,

    // --- diff editor ---
    'diffEditor.border': p.subtle,
    'diffEditor.diagonalFill': alpha(p.muted, 0.2),
    'diffEditor.insertedLineBackground': alpha(p.success, 0.12),
    'diffEditor.insertedTextBackground': alpha(p.success, 0.18),
    'diffEditor.insertedTextBorder': alpha(p.success, 0.5),
    'diffEditor.removedLineBackground': alpha(p.error, 0.12),
    'diffEditor.removedTextBackground': alpha(p.error, 0.18),
    'diffEditor.removedTextBorder': alpha(p.error, 0.5),
    'diffEditor.move.border': alpha(p.accent, 0.5),
    'diffEditor.moveActive.border': p.accent,
    'diffEditor.unchangedCodeBackground': alpha(p.subtle, 0.12),
    'diffEditor.unchangedRegionBackground': p.bg,
    'diffEditor.unchangedRegionForeground': p.muted,
    'diffEditor.unchangedRegionShadow': p.shadow,
    'diffEditorGutter.insertedLineBackground': alpha(p.success, 0.25),
    'diffEditorGutter.removedLineBackground': alpha(p.error, 0.25),
    'diffEditorOverview.insertedForeground': p.success,
    'diffEditorOverview.removedForeground': p.error,

    // --- dropdown ---
    'dropdown.background': p.canvas,
    'dropdown.border': p.subtle,
    'dropdown.foreground': p.fg,
    'dropdown.listBackground': p.canvas,

    // --- editor core ---
    'editor.background': p.bg,
    'editor.foreground': p.fg,
    'editor.compositionBorder': alpha(p.accent, 0.8),
    'editor.lineHighlightBackground': p.highlight,
    'editor.lineHighlightBorder': '#00000000',
    'editor.inactiveLineHighlightBackground': p.highlight,
    'editor.selectionBackground': p.subtle,
    'editor.selectionForeground': p.fg,
    'editor.inactiveSelectionBackground': alpha(p.subtle, 0.55),
    'editor.selectionHighlightBackground': alpha(p.subtle, 0.38),
    'editor.selectionHighlightBorder': p.subtle,
    'editor.wordHighlightBackground': alpha(p.accent, 0.12),
    'editor.wordHighlightBorder': alpha(p.accent, 0.35),
    'editor.wordHighlightStrongBackground': alpha(p.accent, 0.2),
    'editor.wordHighlightStrongBorder': alpha(p.accent, 0.5),
    'editor.wordHighlightTextBackground': alpha(p.accent, 0.1),
    'editor.wordHighlightTextBorder': alpha(p.accent, 0.3),
    'editor.symbolHighlightBackground': alpha(p.accent, 0.25),
    'editor.symbolHighlightBorder': alpha(p.accent, 0.5),
    'editor.rangeHighlightBackground': alpha(p.accent, 0.1),
    'editor.rangeHighlightBorder': alpha(p.accent, 0.3),
    'editor.hoverHighlightBackground': alpha(p.accent, 0.1),
    'editor.linkedEditingBackground': alpha(p.accent, 0.08),

    // --- find widget ---
    'editor.findMatchBackground': alpha(p.accent, 0.35),
    'editor.findMatchBorder': p.accent,
    'editor.findMatchForeground': p.fg,
    'editor.findMatchHighlightBackground': alpha(p.accent, 0.2),
    'editor.findMatchHighlightBorder': alpha(p.accent, 0.5),
    'editor.findMatchHighlightForeground': p.fg,
    'editor.findRangeHighlightBackground': alpha(p.accent, 0.12),
    'editor.findRangeHighlightBorder': alpha(p.accent, 0.35),
    'searchEditor.findMatchBackground': alpha(p.accent, 0.35),
    'searchEditor.findMatchBorder': p.accent,

    // --- folding & snippets ---
    'editor.foldBackground': alpha(p.muted, 0.1),
    'editor.foldPlaceholderForeground': p.muted,
    'editor.snippetTabstopHighlightBackground': alpha(p.accent, 0.15),
    'editor.snippetTabstopHighlightBorder': alpha(p.accent, 0.5),
    'editor.snippetFinalTabstopHighlightBackground': alpha(p.accent, 0.3),
    'editor.snippetFinalTabstopHighlightBorder': p.accent,

    // --- text decorations ---
    'editor.placeholder.foreground': alpha(p.muted, 0.75),
    'editorUnicodeHighlight.background': alpha(p.warning, 0.2),
    'editorUnicodeHighlight.border': p.warning,
    'editorUnnecessaryCode.border': '#00000000',
    // opacity carrier: alpha channel is the unwanted-code dimming (monaco
    // defaults #000a dark / #0007 light)
    'editorUnnecessaryCode.opacity': dark ? '#000000aa' : '#00000077',
    'editorGhostText.background': '#00000000',
    'editorGhostText.border': '#00000000',
    'editorGhostText.foreground': alpha(p.muted, 0.75),
    'editorWhitespace.foreground': alpha(p.muted, 0.5),
    'editorWordWrapIndicator.foreground': p.muted,

    // --- cursor & multi-cursor ---
    'editorCursor.background': '#00000000',
    'editorCursor.foreground': p.accent,
    'editorMultiCursor.primary.background': p.accent,
    'editorMultiCursor.primary.foreground': '#00000000',
    'editorMultiCursor.secondary.background': alpha(p.accent, 0.55),
    'editorMultiCursor.secondary.foreground': '#00000000',

    // --- line numbers & gutter ---
    'editorLineNumber.foreground': p.muted,
    'editorLineNumber.activeForeground': p.fg,
    'editorLineNumber.dimmedForeground': alpha(p.muted, 0.6),
    'editorActiveLineNumber.foreground': p.fg,
    'editorGutter.background': p.bg,
    'editorGutter.foldingControlForeground': p.muted,
    'editorRuler.foreground': alpha(p.muted, 0.4),
    'editorCodeLens.foreground': p.muted,
    'editorIndentGuide.background': alpha(p.muted, 0.2),
    'editorIndentGuide.background1': alpha(p.muted, 0.2),
    'editorIndentGuide.background2': alpha(p.muted, 0.2),
    'editorIndentGuide.background3': alpha(p.muted, 0.2),
    'editorIndentGuide.background4': alpha(p.muted, 0.2),
    'editorIndentGuide.background5': alpha(p.muted, 0.2),
    'editorIndentGuide.background6': alpha(p.muted, 0.2),
    'editorIndentGuide.activeBackground': alpha(p.muted, 0.45),
    'editorIndentGuide.activeBackground1': alpha(p.muted, 0.45),
    'editorIndentGuide.activeBackground2': alpha(p.muted, 0.45),
    'editorIndentGuide.activeBackground3': alpha(p.muted, 0.45),
    'editorIndentGuide.activeBackground4': alpha(p.muted, 0.45),
    'editorIndentGuide.activeBackground5': alpha(p.muted, 0.45),
    'editorIndentGuide.activeBackground6': alpha(p.muted, 0.45),

    // --- brackets ---
    'editorBracketMatch.background': p.subtle,
    'editorBracketMatch.border': p.accent,
    'editorBracketMatch.foreground': p.accent,
    'editorBracketHighlight.foreground1': BRACKET_HUES[0],
    'editorBracketHighlight.foreground2': BRACKET_HUES[1],
    'editorBracketHighlight.foreground3': BRACKET_HUES[2],
    'editorBracketHighlight.foreground4': BRACKET_HUES[3],
    'editorBracketHighlight.foreground5': BRACKET_HUES[4],
    'editorBracketHighlight.foreground6': BRACKET_HUES[5],
    'editorBracketHighlight.unexpectedBracket.foreground': p.error,
    'editorBracketPairGuide.background1': alpha(BRACKET_HUES[0], 0.35),
    'editorBracketPairGuide.background2': alpha(BRACKET_HUES[1], 0.35),
    'editorBracketPairGuide.background3': alpha(BRACKET_HUES[2], 0.35),
    'editorBracketPairGuide.background4': alpha(BRACKET_HUES[3], 0.35),
    'editorBracketPairGuide.background5': alpha(BRACKET_HUES[4], 0.35),
    'editorBracketPairGuide.background6': alpha(BRACKET_HUES[5], 0.35),
    'editorBracketPairGuide.activeBackground1': alpha(BRACKET_HUES[0], 0.65),
    'editorBracketPairGuide.activeBackground2': alpha(BRACKET_HUES[1], 0.65),
    'editorBracketPairGuide.activeBackground3': alpha(BRACKET_HUES[2], 0.65),
    'editorBracketPairGuide.activeBackground4': alpha(BRACKET_HUES[3], 0.65),
    'editorBracketPairGuide.activeBackground5': alpha(BRACKET_HUES[4], 0.65),
    'editorBracketPairGuide.activeBackground6': alpha(BRACKET_HUES[5], 0.65),

    // --- diagnostics (squiggles, marker navigation) ---
    'editorError.background': alpha(p.error, 0.15),
    'editorError.border': alpha(p.error, 0.75),
    'editorError.foreground': p.error,
    'editorWarning.background': alpha(p.warning, 0.15),
    'editorWarning.border': alpha(p.warning, 0.75),
    'editorWarning.foreground': p.warning,
    'editorInfo.background': alpha(p.info, 0.15),
    'editorInfo.border': alpha(p.info, 0.75),
    'editorInfo.foreground': p.info,
    'editorHint.border': p.subtle,
    'editorHint.foreground': p.muted,
    'editorMarkerNavigation.background': p.canvas,
    'editorMarkerNavigationError.background': alpha(p.error, 0.2),
    'editorMarkerNavigationError.headerBackground': alpha(p.error, 0.35),
    'editorMarkerNavigationWarning.background': alpha(p.warning, 0.2),
    'editorMarkerNavigationWarning.headerBackground': alpha(p.warning, 0.35),
    'editorMarkerNavigationInfo.background': alpha(p.info, 0.2),
    'editorMarkerNavigationInfo.headerBackground': alpha(p.info, 0.35),

    // --- light bulb ---
    'editorLightBulb.foreground': p.warning,
    'editorLightBulbAutoFix.foreground': p.muted,
    'editorLightBulbAi.foreground': p.accent,

    // --- hover widget ---
    'editorHoverWidget.background': p.canvas,
    'editorHoverWidget.border': p.subtle,
    'editorHoverWidget.foreground': p.fg,
    'editorHoverWidget.highlightForeground': p.accent,
    'editorHoverWidget.statusBarBackground': p.highlight,

    // --- suggest widget ---
    'editorSuggestWidget.background': p.canvas,
    'editorSuggestWidget.border': p.subtle,
    'editorSuggestWidget.foreground': p.fg,
    'editorSuggestWidget.selectedBackground': p.highlight,
    'editorSuggestWidget.selectedForeground': p.fg,
    'editorSuggestWidget.selectedIconForeground': p.accent,
    'editorSuggestWidget.highlightForeground': p.accent,
    'editorSuggestWidget.focusHighlightForeground': p.accent,
    'editorSuggestWidget.focusOutline': p.accent,
    'editorSuggestWidgetStatus.foreground': p.muted,
    'editorActionList.background': p.canvas,
    'editorActionList.foreground': p.fg,
    'editorActionList.focusBackground': alpha(p.accent, 0.2),
    'editorActionList.focusForeground': p.fg,

    // --- inlay hints ---
    'editorInlayHint.background': alpha(p.muted, 0.1),
    'editorInlayHint.foreground': p.muted,
    'editorInlayHint.typeBackground': alpha(p.muted, 0.1),
    'editorInlayHint.typeForeground': p.muted,
    'editorInlayHint.parameterBackground': alpha(p.muted, 0.1),
    'editorInlayHint.parameterForeground': p.muted,

    // --- sticky scroll & widgets ---
    'editorStickyScroll.background': p.bg,
    'editorStickyScroll.border': p.subtle,
    'editorStickyScroll.shadow': p.shadow,
    'editorStickyScrollGutter.background': p.bg,
    'editorStickyScrollHover.background': p.highlight,
    'editorWidget.background': p.canvas,
    'editorWidget.border': p.subtle,
    'editorWidget.foreground': p.fg,
    'editorWidget.resizeBorder': p.accent,

    // --- overview ruler ---
    'editorOverviewRuler.background': p.bg,
    'editorOverviewRuler.border': p.subtle,
    'editorOverviewRuler.findMatchForeground': alpha(p.accent, 0.6),
    'editorOverviewRuler.selectionHighlightForeground': alpha(p.accent, 0.45),
    'editorOverviewRuler.rangeHighlightForeground': alpha(p.accent, 0.5),
    'editorOverviewRuler.wordHighlightForeground': alpha(p.accent, 0.5),
    'editorOverviewRuler.wordHighlightStrongForeground': alpha(p.accent, 0.7),
    'editorOverviewRuler.wordHighlightTextForeground': alpha(p.accent, 0.4),
    'editorOverviewRuler.bracketMatchForeground': p.accent,
    'editorOverviewRuler.errorForeground': p.error,
    'editorOverviewRuler.warningForeground': p.warning,
    'editorOverviewRuler.infoForeground': p.info,
    'editorOverviewRuler.currentContentForeground': p.accent,
    'editorOverviewRuler.incomingContentForeground': p.info,
    'editorOverviewRuler.commonContentForeground': p.muted,

    // --- links ---
    'editorLink.activeForeground': p.accentHover,

    // --- inline edits (AI ghost text areas) ---
    'inlineEdit.gutterIndicator.background': p.canvas,
    'inlineEdit.gutterIndicator.primaryBackground': alpha(p.accent, 0.2),
    'inlineEdit.gutterIndicator.primaryBorder': p.accent,
    'inlineEdit.gutterIndicator.primaryForeground': p.fg,
    'inlineEdit.gutterIndicator.secondaryBackground': p.highlight,
    'inlineEdit.gutterIndicator.secondaryBorder': p.subtle,
    'inlineEdit.gutterIndicator.secondaryForeground': p.muted,
    'inlineEdit.gutterIndicator.successfulBackground': alpha(p.success, 0.2),
    'inlineEdit.gutterIndicator.successfulBorder': p.success,
    'inlineEdit.gutterIndicator.successfulForeground': p.fg,
    'inlineEdit.modifiedBackground': alpha(p.success, 0.1),
    'inlineEdit.modifiedBorder': alpha(p.success, 0.4),
    'inlineEdit.modifiedChangedLineBackground': alpha(p.success, 0.2),
    'inlineEdit.modifiedChangedTextBackground': alpha(p.success, 0.25),
    'inlineEdit.originalBackground': alpha(p.error, 0.1),
    'inlineEdit.originalBorder': alpha(p.error, 0.4),
    'inlineEdit.originalChangedLineBackground': alpha(p.error, 0.2),
    'inlineEdit.originalChangedTextBackground': alpha(p.error, 0.25),
    'inlineEdit.tabWillAcceptModifiedBorder': p.accent,
    'inlineEdit.tabWillAcceptOriginalBorder': p.accent,

    // --- inputs & validation ---
    'input.background': p.canvas,
    'input.border': p.subtle,
    'input.foreground': p.fg,
    'input.placeholderForeground': p.muted,
    'inputOption.activeBackground': alpha(p.accent, 0.25),
    'inputOption.activeBorder': p.accent,
    'inputOption.activeForeground': p.accent,
    'inputOption.hoverBackground': p.highlight,
    'inputValidation.errorBackground': alpha(p.error, 0.18),
    'inputValidation.errorBorder': p.error,
    'inputValidation.errorForeground': p.error,
    'inputValidation.warningBackground': alpha(p.warning, 0.18),
    'inputValidation.warningBorder': p.warning,
    'inputValidation.warningForeground': p.warning,
    'inputValidation.infoBackground': alpha(p.info, 0.18),
    'inputValidation.infoBorder': p.info,
    'inputValidation.infoForeground': p.info,

    // --- keybinding labels ---
    'keybindingLabel.background': p.highlight,
    'keybindingLabel.border': p.subtle,
    'keybindingLabel.bottomBorder': p.subtle,
    'keybindingLabel.foreground': p.fg,

    // --- lists (suggest / quick pick internals) ---
    'list.activeSelectionBackground': alpha(p.accent, 0.25),
    'list.activeSelectionForeground': p.fg,
    'list.activeSelectionIconForeground': p.accent,
    'list.inactiveSelectionBackground': p.highlight,
    'list.inactiveSelectionForeground': p.fg,
    'list.inactiveSelectionIconForeground': p.muted,
    'list.focusBackground': alpha(p.accent, 0.18),
    'list.focusForeground': p.fg,
    'list.focusOutline': p.accent,
    'list.focusAndSelectionOutline': p.accent,
    'list.inactiveFocusBackground': alpha(p.accent, 0.08),
    'list.inactiveFocusOutline': alpha(p.accent, 0.4),
    'list.hoverBackground': p.highlight,
    'list.hoverForeground': p.fg,
    'list.dropBackground': alpha(p.accent, 0.25),
    'list.dropBetweenBackground': p.accent,
    'list.highlightForeground': p.accent,
    'list.focusHighlightForeground': p.accent,
    'list.invalidItemForeground': p.error,
    'list.errorForeground': p.error,
    'list.warningForeground': p.warning,
    'list.deemphasizedForeground': p.muted,
    'list.filterMatchBackground': alpha(p.accent, 0.3),
    'list.filterMatchBorder': p.accent,
    'listFilterWidget.background': p.canvas,
    'listFilterWidget.outline': p.accent,
    'listFilterWidget.noMatchesOutline': p.error,
    'listFilterWidget.shadow': p.shadow,
    'quickInput.list.focusBackground': alpha(p.accent, 0.25),
    'quickInputList.focusBackground': alpha(p.accent, 0.25),
    'quickInputList.focusForeground': p.fg,
    'quickInputList.focusHighlightForeground': p.accent,
    'quickInputList.focusIconForeground': p.accent,

    // --- menus & toolbars ---
    'menu.background': p.canvas,
    'menu.border': p.subtle,
    'menu.foreground': p.fg,
    'menu.selectionBackground': alpha(p.accent, 0.2),
    'menu.selectionForeground': p.fg,
    'menu.selectionBorder': p.accent,
    'menu.separatorBackground': p.subtle,
    'toolbar.hoverBackground': p.highlight,
    'toolbar.hoverOutline': p.accent,
    'toolbar.activeBackground': alpha(p.accent, 0.15),

    // --- merge editor ---
    'merge.border': p.subtle,
    'merge.currentHeaderBackground': alpha(p.accent, 0.2),
    'merge.currentContentBackground': p.bg,
    'merge.incomingHeaderBackground': alpha(p.info, 0.2),
    'merge.incomingContentBackground': p.bg,
    'merge.commonHeaderBackground': alpha(p.muted, 0.15),
    'merge.commonContentBackground': p.bg,

    // --- multi diff editor ---
    'multiDiffEditor.background': p.bg,
    'multiDiffEditor.border': p.subtle,
    'multiDiffEditor.headerBackground': p.highlight,

    // --- minimap (disabled in this editor, mapped for completeness) ---
    'minimap.background': p.bg,
    // opacity carrier (monaco default #000f on both bases)
    'minimap.foregroundOpacity': '#000000f0',
    'minimap.errorHighlight': p.error,
    'minimap.warningHighlight': p.warning,
    'minimap.infoHighlight': p.info,
    'minimap.findMatchHighlight': alpha(p.accent, 0.6),
    'minimap.selectionOccurrenceHighlight': alpha(p.accent, 0.4),
    'minimap.selectionHighlight': alpha(p.accent, 0.3),
    'minimapSlider.background': alpha(p.muted, 0.2),
    'minimapSlider.hoverBackground': alpha(p.muted, 0.35),
    'minimapSlider.activeBackground': alpha(p.muted, 0.5),

    // --- peek view ---
    'peekView.border': p.subtle,
    'peekViewEditor.background': p.bg,
    'peekViewEditor.matchHighlightBackground': alpha(p.accent, 0.3),
    'peekViewEditor.matchHighlightBorder': p.accent,
    'peekViewEditorGutter.background': p.bg,
    'peekViewEditorStickyScroll.background': p.bg,
    'peekViewEditorStickyScrollGutter.background': p.bg,
    'peekViewResult.background': p.canvas,
    'peekViewResult.fileForeground': p.muted,
    'peekViewResult.lineForeground': p.muted,
    'peekViewResult.matchHighlightBackground': alpha(p.accent, 0.3),
    'peekViewResult.selectionBackground': alpha(p.accent, 0.2),
    'peekViewResult.selectionForeground': p.fg,
    'peekViewTitle.background': p.highlight,
    'peekViewTitleDescription.foreground': p.muted,
    'peekViewTitleLabel.foreground': p.fg,

    // --- quick input & pickers ---
    'quickInput.background': p.canvas,
    'quickInput.foreground': p.fg,
    'quickInputTitle.background': p.highlight,
    'pickerGroup.border': p.subtle,
    'pickerGroup.foreground': p.accent,

    // --- sash & scrollbars ---
    'sash.hoverBorder': p.accent,
    'scrollbar.background': '#00000000',
    'scrollbar.shadow': '#00000000',
    'scrollbarSlider.background': alpha(p.muted, 0.38),
    'scrollbarSlider.hoverBackground': alpha(p.muted, 0.56),
    'scrollbarSlider.activeBackground': alpha(p.muted, 0.75),

    // --- tree (table / list decorations) ---
    'tree.indentGuidesStroke': alpha(p.muted, 0.3),
    'tree.inactiveIndentGuidesStroke': alpha(p.muted, 0.15),
    'tree.tableColumnsBorder': p.subtle,
    'tree.tableOddRowsBackground': p.highlight,

    // NOTE: symbolIcon.* (33 IDs) are intentionally not mapped — they inherit
    // from the vs / vs-dark base theme like syntax token rules.
  };
}

// Each instance owns its theme name: monaco.editor.setTheme and defineTheme are
// global, so a shared name makes a theme change in one editor repaint every
// other editor on the page.
function defineAppTheme(monaco: typeof Monaco, host: HTMLElement, dark: boolean, name: string) {
  const useTokens = dark !== appThemeIsLight();
  const cs = getComputedStyle(host);
  const v = (token: string, fallback: string) => (cs.getPropertyValue(token).trim() || fallback);
  const fixed = dark ? DARK_PALETTE : LIGHT_PALETTE;
  const p: EditorPalette = useTokens
    ? {
        bg: hexOf(v('--bg-surface', fixed.bg)),
        fg: hexOf(v('--text-primary', fixed.fg)),
        accent: hexOf(v('--accent-primary', fixed.accent)),
        accentHover: hexOf(v('--accent-hover', fixed.accentHover)),
        muted: hexOf(v('--text-muted', fixed.muted)),
        subtle: hexOf(v('--border-subtle', fixed.subtle)),
        canvas: hexOf(v('--bg-canvas', fixed.canvas)),
        highlight: hexOf(v('--bg-subtle', fixed.highlight)),
        error: hexOf(v('--color-danger', fixed.error)),
        warning: hexOf(v('--color-warning', fixed.warning)),
        info: hexOf(v('--color-info', fixed.info)),
        success: hexOf(v('--color-success', fixed.success)),
        onAccent: hexOf(v('--text-on-accent', fixed.onAccent)),
        onWarning: fixed.onWarning,
        shadow: fixed.shadow,
      }
    : fixed;

  monaco.editor.defineTheme(name, {
    base: dark ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [],
    colors: validatedThemeColors(appThemeColors(p, dark), fixed.bg),
  });
}

function configureWorkerEnv() {
  const env = self as { MonacoEnvironment?: unknown };
  if (workerEnvConfigured || env.MonacoEnvironment) return;
  env.MonacoEnvironment = {
    getWorker: (_workerId: string, label: string) => {
      if (label === 'typescript' || label === 'javascript') return new TsWorker();
      if (label === 'json') return new JsonWorker();
      return new EditorWorker();
    },
  };
  workerEnvConfigured = true;
}

/**
 * Code editor for Markdown and programming languages, built on the MIT-licensed
 * Monaco Editor. The library is loaded lazily on first mount (own bundle chunk),
 * its styles are cloned into the shadow root, and the canonical control scale
 * applies through --code-editor-height (default 320px) and --code-editor-width
 * (default 100% — a definite width keeps Monaco's automaticLayout from feeding
 * its own measured size back into the host).
 *
 * Properties: value (synced both ways), language, theme (dark / light base of a
 * custom palette built from the application CSS tokens and covering Monaco's full
 * color registry), readonly, fontSize. The component emits the canonical change
 * event with { value } on user edits; getEditor() exposes the underlying Monaco
 * instance for advanced use.
 */
@customElement('app-code-editor')
export class AppCodeEditor extends LitElement {
  @property({ type: String }) value: string = '';
  @property({ type: String }) language: string = 'typescript';
  @property({ type: String, reflect: true }) theme: 'dark' | 'light' = 'dark';
  @property({ type: Boolean, reflect: true }) readonly: boolean = false;
  @property({ type: Number, attribute: 'font-size' }) fontSize: number = 14;
  // line numbers gutter on the left edge; markdown editors turn it off
  @property({ type: String, attribute: 'line-numbers' }) lineNumbers: 'on' | 'off' = 'on';
  // soft word wrapping; markdown editors wrap so no horizontal scrollbar appears
  @property({ type: String, attribute: 'word-wrap' }) wordWrap: 'on' | 'off' = 'off';
  // code folding arrows in the left margin; markdown editors turn them off
  @property({ type: Boolean, reflect: true }) folding: boolean = true;

  @state() private ready: boolean = false;

  private editor: Monaco.editor.IStandaloneCodeEditor | null = null;
  private layerResizeHandler: (() => void) | null = null;
  private layerObserver: ResizeObserver | null = null;
  private contextViewObserver: MutationObserver | null = null;
  private internalValueSet = false;
  // per-instance Monaco theme name (theme definitions are global in Monaco)
  private themeName = '';

  static styles = styles;

  render() {
    return html`
      <div class="editor-wrap">
        <div class="editor-host"></div>
        ${this.ready ? nothing : html`<div class="loading-overlay" aria-hidden="true"></div>`}
      </div>
    `;
  }

  protected async firstUpdated() {
    const monaco = await loadMonaco();
    if (!this.isConnected) return;

    const root = this.shadowRoot!;
    injectMonacoStyles(root);
    registerShadowRoot(root);

    configureWorkerEnv();

    this.themeName = 'projectflow-' + ++themeSeq;
    defineAppTheme(monaco, this, this.theme === 'dark', this.themeName);

    const hostEl = root.querySelector('.editor-host') as HTMLElement;
    // Monaco renders its widgets (find-widget tooltips, suggest popups) inside the
    // shadow root, where they paint in the component's stacking context and get
    // covered by the modal surface. fixedOverflowWidgets makes them position:fixed;
    // overflowWidgetsDomNode moves them into the light-DOM layer anchored at the
    // editor host rect (styles copied there), and the context-view element is
    // relocated to the same anchor so hover tooltips escape the shadow tree.
    const widgetsLayer = syncWidgetsLayer(root, hostEl);
    const editor = monaco.editor.create(hostEl, {
      value: this.value,
      language: this.language,
      theme: this.themeName,
      readOnly: this.readonly,
      fontSize: this.fontSize,
      fontFamily: "'JetBrains Mono', monospace",
      lineNumbers: this.lineNumbers,
      wordWrap: this.wordWrap,
      folding: this.folding,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      automaticLayout: true,
      renderLineHighlight: 'all',
      padding: { top: 8, bottom: 8 },
      scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
      fixedOverflowWidgets: true,
      overflowWidgetsDomNode: widgetsLayer,
    });
    this.editor = editor;

    // Monaco creates its context-view host lazily inside the shadow root; relocate
    // it (and any later instance) into the light-DOM layer so hover tooltips paint
    // above the modal surface instead of in the component's stacking context. The
    // theme variables (--vscode-editorHoverWidget-background and friends) live on
    // the .monaco-colors rule scoped to .monaco-editor / .monaco-component, so
    // every shadow style is mirrored into the layer and the layer itself carries
    // the monaco-component class — without them the moved widgets render with
    // transparent backgrounds. The find widget stays inside Monaco's container:
    // moving its DOM node out breaks Monaco's layout (the widget renders clipped on
    // first open). Clickability comes from the portal backdrop going click-through
    // when an editor is in the modal (see app-modal-portal).
    const mirrorStylesToLayer = () => {
      widgetsLayer.classList.add('monaco-component');
      const mirrored = new Set(
        Array.from(widgetsLayer.querySelectorAll('style')).map((s) => s.textContent || '')
      );
      for (const st of Array.from(root.querySelectorAll('style'))) {
        const text = st.textContent || '';
        if (st.className === 'monaco-colors') {
          // Monaco rewrites this element's textContent in place whenever a
          // theme is (re)applied (standaloneThemeService._updateCSS), so the
          // layer keeps exactly one marked clone and refreshes it — appending
          // a copy per change would accumulate stale stylesheets. The layer
          // itself carries the monaco-component class, so the theme rule's
          // selector matches here and the widgets inherit the variables.
          let clone = widgetsLayer.querySelector('style[data-monaco-colors]');
          if (!clone) {
            clone = document.createElement('style');
            clone.setAttribute('data-monaco-colors', '');
            widgetsLayer.appendChild(clone);
          }
          if (clone.textContent !== text) {
            clone.textContent = text;
          }
          continue;
        }
        if (!mirrored.has(text)) {
          const clone = document.createElement('style');
          clone.textContent = text;
          widgetsLayer.appendChild(clone);
        }
      }
    };

    const relocateContextView = () => {
      const cv = root.querySelector('.context-view') as HTMLElement | null;
      if (cv && cv.parentElement !== widgetsLayer) {
        cv.style.pointerEvents = 'auto';
        widgetsLayer.appendChild(cv);
      }
      // Context menus and hovers are hosted by monaco in a div.shadow-root-host
      // with its own shadow root, appended inside the editor DOM next to the
      // .monaco-editor element that carries the theme variables. Neither the
      // document head nor this shadow root's styles reach the host's shadow
      // content, so marking the host monaco-component makes the mirrored
      // .monaco-colors rule (selector .monaco-editor / .monaco-component) apply
      // to it and the --vscode-* variables inherit through the shadow boundary.
      for (const sh of Array.from(root.querySelectorAll('.shadow-root-host'))) {
        if (!sh.classList.contains('monaco-component')) {
          sh.classList.add('monaco-component');
        }
      }
      mirrorStylesToLayer();
    };

    relocateContextView();
    const contextViewWatcher = new MutationObserver(relocateContextView);
    contextViewWatcher.observe(root, { childList: true, subtree: true });
    this.contextViewObserver = contextViewWatcher;

    const syncLayer = () => syncWidgetsLayer(root, hostEl);
    // the layer anchor follows every host geometry change (modal open, layout, resize)
    const observer = new ResizeObserver(syncLayer);
    observer.observe(hostEl);
    this.layerObserver = observer;
    window.addEventListener('resize', syncLayer);
    this.layerResizeHandler = syncLayer;

    editor.onDidChangeModelContent(() => {
      const v = editor.getValue();
      this.internalValueSet = true;
      this.value = v;
      this.dispatchEvent(
        new CustomEvent<CodeEditorChangeDetail>('change', {
          detail: { value: v },
          bubbles: true,
          composed: true,
        })
      );
    });

    this.ready = true;
  }

  protected updated(changed: Map<string, unknown>) {
    if (!this.editor) return;

    if (changed.has('value')) {
      if (this.internalValueSet) {
        this.internalValueSet = false;
      } else if (this.editor.getValue() !== this.value) {
        this.editor.setValue(this.value);
      }
    }
    if (changed.has('language')) {
      const model = this.editor.getModel();
      if (model && model.getLanguageId() !== this.language) {
        monacoSetLanguage(this.editor, this.language);
      }
    }
    if (changed.has('theme')) {
      void import('monaco-editor').then((monaco) => {
        defineAppTheme(monaco, this, this.theme === 'dark', this.themeName);
        // updateOptions keeps the editor's own theme option in sync; note that
        // monaco standalone applies themes service-globally either way — the
        // last editor to set one repaints every editor on the page. In the app
        // every editor follows the same application theme, so they stay consistent
        this.editor?.updateOptions({ theme: this.themeName });
      });
    }
    if (changed.has('readonly') || changed.has('fontSize')) {
      this.editor.updateOptions({
        readOnly: this.readonly,
        fontSize: this.fontSize,
      });
    }
    if (changed.has('lineNumbers') || changed.has('wordWrap') || changed.has('folding')) {
      this.editor.updateOptions({
        lineNumbers: this.lineNumbers,
        wordWrap: this.wordWrap,
        folding: this.folding,
      });
    }
  }

  // public API: the underlying Monaco instance (null before the lazy load finished)
  public getEditor(): Monaco.editor.IStandaloneCodeEditor | null {
    return this.editor;
  }

  // public API: open Monaco's built-in find widget (actions.find). No-op until
  // the lazy-loaded editor exists; Ctrl+F in the focused editor does the same.
  public openFind(): void {
    const action = this.editor?.getAction('actions.find');
    if (action) {
      void action.run();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    editorShadowRoots.delete(this.shadowRoot!);
    if (this.layerResizeHandler) {
      window.removeEventListener('resize', this.layerResizeHandler);
      this.layerResizeHandler = null;
    }
    if (this.layerObserver) {
      this.layerObserver.disconnect();
      this.layerObserver = null;
    }
    if (this.contextViewObserver) {
      this.contextViewObserver.disconnect();
      this.contextViewObserver = null;
    }
    removeWidgetsLayer(this.shadowRoot!);
    if (this.editor) {
      this.editor.dispose();
      this.editor = null;
    }
  }
}

function monacoSetLanguage(editor: Monaco.editor.IStandaloneCodeEditor, language: string) {
  void import('monaco-editor').then((monaco) => {
    const model = editor.getModel();
    if (model) {
      monaco.editor.setModelLanguage(model, language);
    }
  });
}
