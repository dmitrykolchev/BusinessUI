import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-access-control';

const meta: ComponentStoryMeta = {
  title: 'Views/Access Control (RBAC)',
  component: 'app-access-control',
  category: 'Views',
  description:
    'Domain → Noun → Verb RBAC constructor with Application Roles, Project-Type × Project-Role matrices, user role assignments, live permission inspector, and ASP.NET Core (.NET 10 / .NET 11) authorization policy contract exporter.',
  stories: [
    {
      name: 'RBAC Policy Workbench',
      description: 'Interactive Application Roles, Project Matrices, Permissions Catalog, and ASP.NET Core Inspector',
      render: () => html`
        <div style="height: 780px; border: 1px solid var(--border-subtle); border-radius: 12px; overflow: hidden;">
          <app-access-control></app-access-control>
        </div>
      `,
    },
  ],
};

export default meta;
