import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-calendar';

export const meta: ComponentStoryMeta = {
  title: 'Views/Calendar',
  component: 'app-calendar',
  description:
    'Planning & Resource Calendar hub supporting Schedule (Month/Week/Day with production holidays & team absences), Absences & Availability Timeline, Resource Load Heatmap, and Production Calendar management.',
  category: 'Views',
  stories: [
    {
      name: 'Interactive Calendar Hub',
      description: 'Connected calendar view with 4 modes, KPI strip, Day Inspector, and absence requests',
      render: () => html`
        <div style="height: 680px; display: flex; flex-direction: column; border: 1px solid var(--border-subtle, #334155); border-radius: var(--radius-lg, 12px); overflow: hidden;">
          <app-calendar></app-calendar>
        </div>
      `,
    },
  ],
};

export default meta;
