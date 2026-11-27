import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-rbac-project-matrix';

const meta: ComponentStoryMeta = {
  title: 'Common/RBAC Project Matrix',
  component: 'app-rbac-project-matrix',
  category: 'Common',
  description:
    'Project Type × Project Role permission matrix tab of the access control view: project type selector, copy policies between types, add-role-to-type modal (link existing role or create from template), checkbox cells with ownership scope chips (All / Own records), and role column removal.',
  stories: [
    {
      name: 'Project Role Matrix',
      description: 'Matrix of project-capable permissions by project type with scope chips',
      render: () => html`
        <div style="height: 720px; border: 1px solid var(--border-subtle); border-radius: 12px; overflow: hidden;">
          <app-rbac-project-matrix></app-rbac-project-matrix>
        </div>
      `,
    },
  ],
};

export default meta;
