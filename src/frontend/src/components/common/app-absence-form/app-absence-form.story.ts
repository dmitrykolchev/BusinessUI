import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import { store } from '../../../state/store';
import './app-absence-form';
import '../app-button/app-button';

export const meta: ComponentStoryMeta = {
  title: 'Overlays/AbsenceForm',
  component: 'app-absence-form',
  description:
    'Modal form for creating and editing employee absences (vacation, sick leave, day off, business trip, unpaid, study). Calculates working-day and hour impact against the active production calendar and individual employee schedule.',
  category: 'Overlays',
  propsDoc: {
    open: 'Controls modal visibility (portal-mounted)',
    absence: 'Existing EmployeeAbsence record to edit (null = create mode)',
    presetUserId: 'Preselected employee ID when creating a new absence',
    presetStartDate: 'Preselected start date (YYYY-MM-DD)',
    presetEndDate: 'Preselected end date (YYYY-MM-DD)',
  },
  eventsDoc: {
    close: { detail: '—', description: 'Fires when the form modal is dismissed' },
    saved: {
      detail: '{ absence: EmployeeAbsence }',
      description: 'Fires after saving the absence record to the store',
    },
  },
  stories: [
    {
      name: 'Create Absence',
      description: 'Create mode with live capacity impact calculation',
      render: () => html`
        <div>
          <app-button
            variant="primary"
            @click="${(e: Event) => {
              const form = (e.target as HTMLElement).nextElementSibling as any;
              if (form) form.open = true;
            }}"
          >
            Оформить отсутствие
          </app-button>
          <app-absence-form presetStartDate="2026-12-07" presetEndDate="2026-12-11"></app-absence-form>
        </div>
      `,
    },
    {
      name: 'Edit Absence',
      description: 'Edit mode populated from an existing EmployeeAbsence record',
      render: () => html`
        <div>
          <app-button
            variant="secondary"
            @click="${(e: Event) => {
              const form = (e.target as HTMLElement).nextElementSibling as any;
              if (form) form.open = true;
            }}"
          >
            Редактировать отсутствие
          </app-button>
          <app-absence-form .absence="${store.absences[0] || null}"></app-absence-form>
        </div>
      `,
    },
  ],
};

export default meta;
