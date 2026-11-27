import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-command-palette';
import '../app-button/app-button';

export const meta: ComponentStoryMeta = {
  title: 'Overlays/CommandPalette',
  component: 'app-command-palette',
  description:
    'Global Ctrl/Cmd + K command palette with ranked full-workspace search across tasks, projects, contracts, invoices, contacts, employees, knowledge articles, and instant workspace actions.',
  category: 'Overlays',
  propsDoc: {
    open: 'Controls visibility of the global command palette overlay',
  },
  eventsDoc: {
    close: {
      detail: '{ selectedId?: string }',
      description: 'Fired when the user executes an item, clicks the backdrop, or presses Escape',
    },
  },
  stories: [
    {
      name: 'Interactive Trigger',
      description: 'Open the command palette overlay inside Storybook',
      render: () => html`
        <div>
          <app-button
            variant="primary"
            size="sm"
            @click="${(e: Event) => {
              const host = (e.currentTarget as HTMLElement).parentElement;
              const palette = host?.querySelector('app-command-palette') as
                | (HTMLElement & { open: boolean })
                | null;
              if (palette) palette.open = true;
            }}"
          >
            Open Command Palette (Ctrl/Cmd + K)
          </app-button>
          <app-command-palette
            @close="${(e: Event) => {
              (e.currentTarget as HTMLElement & { open: boolean }).open = false;
            }}"
          ></app-command-palette>
        </div>
      `,
    },
  ],
};

export default meta;
