import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-rbac-permissions';

const meta: ComponentStoryMeta = {
  title: 'Common/RBAC Permissions Catalog',
  component: 'app-rbac-permissions',
  category: 'Common',
  description:
    'Read-only permissions catalog tab of the access control view: search, domain and scope filters, permission keys with ASP.NET Core policy constants, scope badges, and the application roles granting each permission.',
  stories: [
    {
      name: 'Permissions Catalog',
      description: 'Filterable table of all permission definitions with granting roles',
      render: () => html`
        <div style="height: 720px; border: 1px solid var(--border-subtle); border-radius: 12px; overflow: hidden;">
          <app-rbac-permissions></app-rbac-permissions>
        </div>
      `,
    },
  ],
};

export default meta;
