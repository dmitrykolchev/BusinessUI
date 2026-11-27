import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-rbac-roles';

const meta: ComponentStoryMeta = {
  title: 'Common/RBAC Roles',
  component: 'app-rbac-roles',
  category: 'Common',
  description:
    'Application Roles workbench tab of the access control view: role rail with system/scope/permission badges, selected role detail with per-domain permission grids and ownership scope toggles (All / Own records), create-edit-clone role modal, and delete confirmation.',
  stories: [
    {
      name: 'Roles Workbench',
      description: 'Role rail, selected role domain permission grid, and role editor',
      render: () => html`
        <div style="height: 720px; border: 1px solid var(--border-subtle); border-radius: 12px; overflow: hidden;">
          <app-rbac-roles></app-rbac-roles>
        </div>
      `,
    },
  ],
};

export default meta;
