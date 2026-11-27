import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-timespan-input';

export const meta: ComponentStoryMeta = {
  title: 'Inputs/TimespanInput',
  component: 'app-timespan-input',
  description: 'Timespan input in seconds with increment/decrement steppers, display formats hh:mm / hh:mm:ss / decimal hours, and mouse-hold repeat.',
  category: 'Inputs',
  propsDoc: {
    label: 'Caption above the field',
    value: 'Timespan in seconds (the stored numeric value)',
    minValue: 'Lower boundary in seconds (default -Infinity, no limit)',
    maxValue: 'Upper boundary in seconds (default Infinity, no limit)',
    step: 'Step of the stepper buttons in seconds (60 = one minute)',
    format: 'Display format: hh:mm (default) / hh:mm:ss / decimal hours',
    unit: 'Unit suffix rendered inside the field',
    size: 'Control height: sm / md / lg',
    layout: 'Stepper placement: horizontal (default, flanks the input) / vertical (stacked column right of the input)',
    disabled: 'Disables editing and steppers',
  },
  eventsDoc: {
    change: { detail: '{ value: number, formatted: string }', description: 'Fires when the timespan changes (value in seconds)' },
  },
  stories: [
    {
      name: 'Formats',
      description: 'The same seconds rendered as hh:mm, hh:mm:ss, or decimal hours',
      render: () => html`
        <div style="max-width: 240px; display: flex; flex-direction: column; gap: 0.75rem;">
          <app-timespan-input label="hh:mm" value="4500" step="60"></app-timespan-input>
          <app-timespan-input label="hh:mm:ss" value="4530" format="hh:mm:ss" step="30"></app-timespan-input>
          <app-timespan-input label="Decimal hours" value="4500" format="decimal" step="900"></app-timespan-input>
        </div>
      `,
    },
    {
      name: 'Size Scale',
      description: 'Canonical control size scale sm|md|lg (30/38/44px heights, md default)',
      render: () => html`
        <div style="max-width: 240px; display: flex; flex-direction: column; gap: 0.75rem;">
          <app-timespan-input size="sm" label="Small" value="3600"></app-timespan-input>
          <app-timespan-input size="md" label="Medium (default)" value="3600"></app-timespan-input>
          <app-timespan-input size="lg" label="Large" value="3600"></app-timespan-input>
        </div>
      `,
    },
    {
      name: 'Vertical Layout',
      description: 'layout="vertical" stacks the stepper buttons in a column on the right side of the input',
      render: () => html`
        <div style="max-width: 240px; display: flex; flex-direction: column; gap: 0.75rem;">
          <app-timespan-input layout="vertical" label="Вертикальный sm" value="3600" min-value="0" max-value="35940" size="sm"></app-timespan-input>
          <app-timespan-input layout="vertical" label="Вертикальный md" value="3600" min-value="0" max-value="35940" size="md"></app-timespan-input>
          <app-timespan-input layout="vertical" label="Вертикальный lg" value="3600" min-value="0" max-value="35940" size="lg"></app-timespan-input>
        </div>
      `,
    },
    {
      name: 'Boundaries',
      description: 'minValue/maxValue in seconds; the steppers stop at the boundaries (a daily cap of 24h)',
      render: () => html`
        <div style="max-width: 240px;">
          <app-timespan-input
            label="За сегодня"
            value="86400"
            min-value="0"
            max-value="86400"
            step="900"
            unit="ч"
          ></app-timespan-input>
        </div>
      `,
    },
  ],
};

export default meta;
