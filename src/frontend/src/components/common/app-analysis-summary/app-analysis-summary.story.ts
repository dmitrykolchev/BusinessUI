import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import { AnalysisSummary } from '../../../types';
import './app-analysis-summary';

const TASK_SUMMARY: AnalysisSummary = {
  id: 'story-as-1',
  kind: 'task',
  authorId: 'user-1',
  model: 'swift-1.5-iq2_xs',
  createdAt: '2026-11-17T14:32:00Z',
  overview:
    'The task aligns with the authorization module specification; the estimate covers the core flow, but the token refresh edge cases are not scoped. Linked knowledge articles describe the security baseline.',
  effortAssessment: 'Estimate 16h vs logged 4h; the remaining scope is realistic if subtasks are split as suggested.',
  risks: ['Token refresh race under concurrent requests', 'Missing audit logging for admin overrides'],
  recommendations: ['Extract token refresh into a dedicated service', 'Add integration tests for the 401 retry path'],
  suggestedSubtasks: ['Implement token refresh service', 'Add 401 retry integration tests'],
  contextSources: [
    { kind: 'knowledge', id: 'kb-3', title: 'Security baseline', reason: 'keyword' },
  ],
};


export const meta: ComponentStoryMeta = {
  title: 'Common/AnalysisSummary',
  component: 'app-analysis-summary',
  description:
    'One saved AI analysis summary for a task: author, model and date header, overview, effort, risks, recommendations; task summaries add suggested subtasks. Action buttons fire events.',
  category: 'Common',
  propsDoc: {
    summary: 'AnalysisSummary record (kind task)',
    expanded: 'Collapsed history entries render only a short overview line',
    addedTitles: 'Subtask titles already present on the owning task',
  },
  eventsDoc: {
    'delete-summary': {
      detail: '{ id: string }',
      description: 'Fires from the delete action of the summary card',
    },
    'add-subtask': {
      detail: '{ title: string }',
      description: 'Fires when a suggested subtask is added to the owning task',
    },
  },
  stories: [
    {
      name: 'Task Summary',
      description: 'Author, model, date, effort, risks, recommendations and suggested subtasks with add buttons',
      render: () =>
        html`<app-analysis-summary .summary="${TASK_SUMMARY}" .addedTitles="${['Implement token refresh service']}"></app-analysis-summary>`,
    },
    {
      name: 'Collapsed History Entry',
      description: 'Older summary shows only the first line of the overview',
      render: () =>
        html`<app-analysis-summary .summary="${TASK_SUMMARY}" .expanded="${false}"></app-analysis-summary>`,
    },
  ],
};

export default meta;
