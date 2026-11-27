import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-action-row';
import '../app-button/app-button';
import { iconCheck, iconCopy, iconEdit, iconEye, iconSend, iconTrash } from '../icons';

export const meta: ComponentStoryMeta = {
  title: 'Common/ActionRow',
  component: 'app-action-row',
  description:
    'Canonical action row for sets of action controls in table rows, cards and grids. Three alignment zones: start slot hugs the left edge, the default slot is centered, the end slot hugs the right edge; empty zones collapse, so a single filled zone reproduces the historical flex-start / center / flex-end rows. The size property (sm / md / lg) is translated into the size attribute of every slotted app-button, and the row owns the historical action-button chrome: 6px radius pin and subtle hover border for buttons without a semantic action.',
  category: 'Common',
  propsDoc: {
    size: 'Canonical control scale of the row: sm / md / lg; translated into the size attribute of every slotted app-button on change and slotchange; the gap between buttons is unified at 0.35rem for every size (hook --action-row-gap)',
  },
  slotsDoc: {
    start: 'Actions aligned to the left edge of the row',
    '(default)': 'Actions centered in the row',
    end: 'Actions aligned to the right edge of the row',
  },
  childrenDoc: {
    'app-button': 'Action button rendered in the row; receives the row size automatically and the canonical action chrome (radius-sm, subtle hover border for plain actions)',
  },
  stories: [
    {
      name: 'Alignment Zones',
      description: 'start / default / end zones in one row; a single filled zone reproduces the historical left / center / right rows',
      render: () => html`
        <div style="display: flex; flex-direction: column; gap: 0.75rem;">
          <app-action-row size="sm">
            <app-button slot="start" variant="icon" action="view" title="View"><span slot="icon-start">${iconEye(14)}</span></app-button>
            <app-button variant="icon" title="Copy"><span slot="icon-start">${iconCopy(14)}</span></app-button>
            <app-button slot="end" variant="icon" action="edit" title="Edit"><span slot="icon-start">${iconEdit(14)}</span></app-button>
            <app-button slot="end" variant="icon" action="delete" title="Delete"><span slot="icon-start">${iconTrash(14)}</span></app-button>
          </app-action-row>
          <app-action-row size="sm">
            <app-button slot="end" variant="icon" action="view" title="View"><span slot="icon-start">${iconEye(14)}</span></app-button>
            <app-button slot="end" variant="icon" action="edit" title="Edit"><span slot="icon-start">${iconEdit(14)}</span></app-button>
            <app-button slot="end" variant="icon" action="delete" title="Delete"><span slot="icon-start">${iconTrash(14)}</span></app-button>
          </app-action-row>
          <app-action-row size="sm">
            <app-button variant="icon" action="accept" title="Approve"><span slot="icon-start">${iconCheck(14)}</span></app-button>
            <app-button variant="icon" title="Send"><span slot="icon-start">${iconSend(14)}</span></app-button>
          </app-action-row>
        </div>
      `,
    },
    {
      name: 'Control Scale',
      description: 'The same action set at sm, md and lg — row translates its size into every slotted app-button',
      render: () => html`
        <div style="display: flex; flex-direction: column; gap: 0.75rem; align-items: flex-start;">
          <app-action-row size="sm">
            <app-button slot="end" variant="icon" action="view" title="View"><span slot="icon-start">${iconEye(14)}</span></app-button>
            <app-button slot="end" variant="icon" action="edit" title="Edit"><span slot="icon-start">${iconEdit(14)}</span></app-button>
            <app-button slot="end" variant="icon" action="delete" title="Delete"><span slot="icon-start">${iconTrash(14)}</span></app-button>
          </app-action-row>
          <app-action-row size="md">
            <app-button slot="end" variant="icon" action="view" title="View"><span slot="icon-start">${iconEye(14)}</span></app-button>
            <app-button slot="end" variant="icon" action="edit" title="Edit"><span slot="icon-start">${iconEdit(14)}</span></app-button>
            <app-button slot="end" variant="icon" action="delete" title="Delete"><span slot="icon-start">${iconTrash(14)}</span></app-button>
          </app-action-row>
          <app-action-row size="lg">
            <app-button slot="end" variant="icon" action="view" title="View"><span slot="icon-start">${iconEye(14)}</span></app-button>
            <app-button slot="end" variant="icon" action="edit" title="Edit"><span slot="icon-start">${iconEdit(14)}</span></app-button>
            <app-button slot="end" variant="icon" action="delete" title="Delete"><span slot="icon-start">${iconTrash(14)}</span></app-button>
          </app-action-row>
        </div>
      `,
    },
    {
      name: 'With Text Buttons',
      description: 'Non-icon actions keep labels; the row gap and scale stay canonical',
      render: () => html`
        <app-action-row size="md">
          <app-button slot="start" variant="ghost" size="md">Secondary</app-button>
          <app-button slot="end" variant="primary" size="md">Primary</app-button>
          <app-button slot="end" variant="danger" action="delete" size="md">Delete</app-button>
        </app-action-row>
      `,
    },
  ],
};

export default meta;
