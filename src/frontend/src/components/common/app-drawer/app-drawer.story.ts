import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import '../app-button/app-button';
import './app-drawer';

export const meta: ComponentStoryMeta = {
  title: 'Overlays/Drawer',
  component: 'app-drawer',
  description:
    'Side drawer overlay with header, body and footer regions. placement docks the panel to the start / end / top / bottom viewport edge; --drawer-size sets the cross-axis dimension (width for start/end, height for top/bottom, default 380px). Opens as a portal layer — backdrop click and Escape close it and fire close. The footer region renders only when the footer slot is filled.',
  category: 'Overlays',
  slotsDoc: {
    '(default)': 'Drawer body content (the scrolling region)',
    title: 'Custom header caption used when the caption property is empty',
    'header-actions': 'Controls rendered in the header right side, before the close button',
    footer: 'Footer buttons row; the footer region renders only when this slot has content',
  },
  propsDoc: {
    open: 'Opens the drawer (portal-mounted overlay)',
    placement: 'Viewport edge the panel docks to: start / end / top / bottom (default end)',
    caption: 'Header caption (custom property — never the native title attribute)',
    hideClose: 'Hides the header close (×) button',
    headerIcon: 'Icon descriptor rendered before the caption',
    inline: 'Render the backdrop + panel in place without mounting to the portal — for consumers that already own their portal layer',
    '--drawer-size': 'Cross-axis panel size: width for start/end, height for top/bottom (default 380px)',
  },
  eventsDoc: {
    close: {
      detail: '—',
      description: 'Fires when the drawer is dismissed (backdrop, Esc, header close button)',
    },
  },
  stories: [
    {
      name: 'End Drawer With Footer',
      description: 'Classic right-side drawer: header caption + actions, scrolling body, footer buttons row',
      render: () => html`
        <app-button
          @click="${(e: Event) => {
            const modal = (e.target as HTMLElement).nextElementSibling as any;
            if (modal) modal.open = true;
          }}"
        >
          Open drawer
        </app-button>
        <app-drawer open caption="Delivery settings">
          <p style="margin: 0; line-height: 1.55;">
            The body is the default slot and scrolls inside the stable panel region.
          </p>
          <div slot="footer">
            <app-button variant="ghost">Cancel</app-button>
            <app-button variant="primary">Save</app-button>
          </div>
        </app-drawer>
      `,
    },
    {
      name: 'Start Drawer',
      description: 'placement="start" docks the panel to the left edge, sliding in from the left',
      render: () => html`
        <app-drawer open placement="start" caption="Filters">
          <p style="margin: 0; line-height: 1.55;">Left-side drawer body.</p>
        </app-drawer>
      `,
    },
    {
      name: 'Top and Bottom Drawers',
      description:
        'placement="top" / "bottom" dock the panel to the viewport edge with --drawer-size as the height; the body scrolls inside',
      render: () => html`
        <app-drawer open placement="top" caption="Notifications" style="--drawer-size: 220px;">
          <p style="margin: 0; line-height: 1.55;">Top drawer, --drawer-size sets its height.</p>
        </app-drawer>
      `,
    },
    {
      name: 'Header Actions Slot',
      description:
        'header-actions slot renders consumer controls before the close button (hideClose removes the built-in ×)',
      render: () => html`
        <app-drawer open caption="Activity Log" hide-close>
          <app-button slot="header-actions" size="sm">Clear all</app-button>
          <p style="margin: 0; line-height: 1.55;">Body with custom header actions.</p>
        </app-drawer>
      `,
    },
  ],
};

export default meta;
