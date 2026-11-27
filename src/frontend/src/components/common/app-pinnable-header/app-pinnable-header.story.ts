import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import '../app-button/app-button';
import '../app-kpi-strip/app-kpi-strip';
import '../app-page-header/app-page-header';
import '../../dashboard/app-metric-card/app-metric-card';
import { iconClock, iconPlus } from '../icons';
import './app-pinnable-header';

export const meta: ComponentStoryMeta = {
  title: 'Layout/Pinnable Header',
  component: 'app-pinnable-header',
  description:
    'Collapsible view header container that frees vertical screen space for tables and data grids. When pinned, the slotted header, KPI strip, and auxiliary tools render inline in normal flow. When unpinned, it collapses into a slim sticky bar that unfolds into a floating top overlay drawer on hover or tap.',
  category: 'Layout',
  slotsDoc: {
    '(default)': 'Full header block content (page header, KPI strip, live timer, quick-action cards)',
    icon: 'Leading icon rendered inside the collapsed compact bar',
    summary: 'Compact inline KPI / live status readout displayed in the collapsed bar',
    'collapsed-actions': 'Quick action buttons shown on the right of the collapsed bar',
    'pinned-actions': 'Controls rendered in the top-right overlay row of the pinned header, next to the ghost pin toggle — put the page-header actions here so they share that row and cost no extra vertical space',
  },
  propsDoc: {
    pinned: 'True renders inline in normal flow; false collapses into a sticky slim bar with hover/touch drawer overlay',
    caption: 'Compact caption displayed inside the collapsed bar (custom property — never the native title attribute)',
    subtitle: 'Optional tooltip text on the collapsed bar',
    'pin-label': 'Custom accessible tooltip for the pin action when unpinned',
    'unpin-label': 'Custom accessible tooltip for the unpin action when pinned',
    'expand-label': 'Custom accessible tooltip for expanding the drawer manually',
    'collapse-label': 'Custom accessible tooltip for collapsing the drawer manually',
    'unpinned-hint': 'Fallback hint shown in the collapsed bar when the summary slot is empty',
    'hover-delay': 'Delay in milliseconds before hover opens the drawer (default 110)',
    'close-delay': 'Grace delay in milliseconds before pointer leave closes the drawer (default 240)',
  },
  eventsDoc: {
    'pin-change': {
      detail: 'PinnableHeaderChangeDetail ({ pinned: boolean })',
      description: 'Fired when the user toggles the pin button',
    },
    'drawer-change': {
      detail: 'PinnableHeaderDrawerDetail ({ open: boolean })',
      description: 'Fired when the unpinned overlay drawer opens or closes',
    },
  },
  stories: [
    {
      name: 'Pinned Inline State',
      description: 'Full page header and KPI strip displayed inline in normal document flow',
      render: () => html`
        <div style="display: flex; flex-direction: column; gap: 1rem;">
          <app-pinnable-header pinned caption="Time Tracking">
            <span slot="icon">${iconClock(18)}</span>
            <app-button slot="pinned-actions" variant="primary" size="md">
              <span slot="icon-start">${iconPlus(16)}</span>
              <span>Add Entry</span>
            </app-button>
            <app-page-header
              caption="Time Tracking"
              subtitle="Log hours, live timer & weekly timesheet"
            >
              <span slot="icon">${iconClock(28)}</span>
            </app-page-header>
            <app-kpi-strip columns="3">
              <app-metric-card size="compact" label="Total Hours" value="142.5 h"></app-metric-card>
              <app-metric-card size="compact" label="Billable" value="118.0 h" valueColor="#10b981"></app-metric-card>
              <app-metric-card size="compact" label="Entries" value="48"></app-metric-card>
            </app-kpi-strip>
          </app-pinnable-header>
        </div>
      `,
    },
    {
      name: 'Unpinned Slim Bar & Hover/Tap Drawer',
      description: 'Collapsed bar with compact KPI summary; hover or click to expand floating drawer over the content area below',
      render: () => html`
        <div
          style="position: relative; min-height: 290px; padding: 1rem; border: 1px dashed var(--border-subtle, #334155); border-radius: 12px; display: flex; flex-direction: column; gap: 1rem;"
        >
          <app-pinnable-header
            .pinned="${false}"
            caption="Time Tracking"
            @pin-change="${(e: CustomEvent<{ pinned: boolean }>) => {
              const el = e.currentTarget as HTMLElement & { pinned: boolean };
              el.pinned = e.detail.pinned;
            }}"
          >
            <span slot="icon">${iconClock(18)}</span>
            <div slot="summary" style="display: flex; align-items: center; gap: 0.75rem; font-size: 0.78rem; color: var(--text-secondary);">
              <span><strong>142.5 h</strong> total</span>
              <span style="color: #10b981;"><strong>118.0 h</strong> billable</span>
              <span>48 entries</span>
            </div>
            <app-button slot="collapsed-actions" variant="primary" size="xs">
              <span slot="icon-start">${iconPlus(13)}</span>
              <span>Add</span>
            </app-button>

            <app-page-header
              caption="Time Tracking"
              subtitle="Log hours, live timer & weekly timesheet"
            >
              <span slot="icon">${iconClock(28)}</span>
              <app-button slot="actions" variant="primary" size="md">
                <span slot="icon-start">${iconPlus(16)}</span>
                <span>Add Entry</span>
              </app-button>
            </app-page-header>
            <app-kpi-strip columns="3">
              <app-metric-card size="compact" label="Total Hours" value="142.5 h"></app-metric-card>
              <app-metric-card size="compact" label="Billable" value="118.0 h" valueColor="#10b981"></app-metric-card>
              <app-metric-card size="compact" label="Entries" value="48"></app-metric-card>
            </app-kpi-strip>
          </app-pinnable-header>

          <div
            style="flex: 1; padding: 1.25rem; border-radius: 10px; background: var(--bg-surface, #111827); border: 1px solid var(--border-subtle, #1e293b); color: var(--text-secondary, #94a3b8); font-size: 0.85rem;"
          >
            Main table / data grid area reclaimed for dense work when header is unpinned.
          </div>
        </div>
      `,
    },
  ],
};

export default meta;
