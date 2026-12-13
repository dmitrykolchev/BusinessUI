import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-code-editor';

const TS_SAMPLE = `export function fib(n: number): number {
  if (n < 2) return n;
  let a = 0, b = 1;
  for (let i = 2; i <= n; i++) {
    const next = a + b;
    a = b;
    b = next;
  }
  return b;
}
`;

const JSON_SAMPLE = `{
  "name": "projectflow",
  "version": "1.0.0",
  "stack": ["lit", "vite", "d3"]
}
`;

export const meta: ComponentStoryMeta = {
  title: 'Common/CodeEditor',
  component: 'app-code-editor',
  description:
    'Code editor for Markdown and programming languages built on the MIT-licensed Monaco Editor. The library loads lazily on first mount into its own bundle chunk, its styles are cloned into the shadow root, and the canonical change event emits { value } on user edits. getEditor() exposes the underlying Monaco instance; openFind() opens Monaco\u2019s built-in find widget (Ctrl+F in the focused editor does the same).',
  category: 'Common',
  propsDoc: {
    value: 'Editor content, synced both ways (property set updates the model, user edits update the property)',
    language: 'Monaco language id (typescript, javascript, json, markdown, …), default typescript',
    theme: 'Color theme base: dark / light. When it matches the active application theme the palette is built from the app CSS tokens (bg-surface, text-primary, accent-primary, accent-hover, border-subtle, text-muted, bg-canvas, bg-subtle, color-danger / warning / info / success, text-on-accent); on a mismatch the canonical dark / light palette applies. The defined theme covers the full Monaco color registry — editor surface, gutter, cursor, selection, find matches, suggest / hover widgets, lists, inputs, menus, scrollbars, sticky scroll, diff and overlay surfaces — so widgets adapt to the app theme, not just the editor core. Theme definitions are per-instance (unique theme names), but monaco standalone applies the active theme service-globally — in the app every editor follows the same application theme, so they stay in sync',
    readonly: 'Disables editing, reflected',
    fontSize: 'Editor font size in pixels (default 14)',
    lineNumbers: 'Line numbers gutter: on / off (default on; markdown editors turn it off)',
    wordWrap: 'Soft word wrapping: on / off (default off; on removes the horizontal scrollbar)',
    folding: 'Code folding arrows in the left margin, reflected (default true)',
  },
  slotsDoc: {},
  eventsDoc: {
    change: {
      detail: '{ value: string }',
      description: 'Fires when the user edits the content',
    },
  },
  stories: [
    {
      name: 'TypeScript Editor',
      description: 'Lazy-loaded Monaco with TypeScript syntax, IntelliSense via the TS worker',
      render: () => html`
        <app-code-editor style="--code-editor-height: 260px;" language="typescript" .value="${TS_SAMPLE}"></app-code-editor>
      `,
    },
    {
      name: 'JSON & Read-only',
      description: 'JSON language mode and a read-only editor',
      render: () => html`
        <div style="display: flex; gap: 1rem; flex-wrap: wrap; width: 100%;">
          <app-code-editor style="--code-editor-height: 200px; flex: 1 1 0; min-width: 0;" language="json" .value="${JSON_SAMPLE}"></app-code-editor>
          <app-code-editor style="--code-editor-height: 200px; flex: 1 1 0; min-width: 0;" language="markdown" word-wrap="on" line-numbers="off" .folding="${false}" readonly .value="# Заголовок\n\n- пункт списка\n- ещё пункт"></app-code-editor>
        </div>
      `,
    },
    {
      name: 'Light Theme',
      description: 'The Monaco light theme mapped from the theme property',
      render: () => html`
        <app-code-editor style="--code-editor-height: 200px;" theme="light" language="javascript" .value="${TS_SAMPLE}"></app-code-editor>
      `,
    },
  ],
};

export default meta;
