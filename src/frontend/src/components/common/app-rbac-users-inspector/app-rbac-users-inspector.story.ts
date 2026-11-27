import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-rbac-users-inspector';

const meta: ComponentStoryMeta = {
  title: 'Common/RBAC Users Inspector',
  component: 'app-rbac-users-inspector',
  category: 'Common',
  description:
    'Users and Web API inspector tab of the access control view: users table with application role badges and project memberships, assign-roles modal, impersonation, live permission explain trace (allowed/denied with granted scope), ASP.NET Core DTO snapshot, and C# policy constants export.',
  stories: [
    {
      name: 'Users & Inspector',
      description: 'Users table with role assignment and the permission explain inspector',
      render: () => html`
        <div style="height: 720px; border: 1px solid var(--border-subtle); border-radius: 12px; overflow: hidden;">
          <app-rbac-users-inspector></app-rbac-users-inspector>
        </div>
      `,
    },
  ],
};

export default meta;
