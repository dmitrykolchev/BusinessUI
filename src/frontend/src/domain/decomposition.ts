import type {
  Project,
  ProjectEpic,
  ProjectFeature,
  ProjectRequirement,
  Task,
} from '../types';

export interface DecompositionRollup {
  featuresCount: number;
  requirementsCount: number;
  verifiedOrDoneReqsCount: number;
  reqCompletionPct: number;
  tasksCount: number;
  doneTasksCount: number;
  taskCompletionPct: number;
  estimatedHours: number;
  loggedHours: number;
}

export function isProjectDecompositionEnabled(project?: Project | null): boolean {
  return Boolean(project?.useEpics || project?.useFeatures);
}

/**
 * Resolves the effective Epic ID for a requirement:
 * - if requirement links to a Feature that belongs to an Epic, that Epic takes precedence;
 * - otherwise falls back to direct `req.epicId`.
 */
export function getEffectiveRequirementEpicId(
  req: Pick<ProjectRequirement, 'epicId' | 'featureId'>,
  features: Pick<ProjectFeature, 'id' | 'epicId'>[]
): string | undefined {
  if (req.featureId) {
    const feat = features.find((f) => f.id === req.featureId);
    if (feat?.epicId) return feat.epicId;
  }
  return req.epicId || undefined;
}

export function getRequirementsForFeature(
  featureId: string,
  requirements: ProjectRequirement[]
): ProjectRequirement[] {
  return requirements.filter((r) => r.featureId === featureId);
}

export function getRequirementsForEpic(
  epicId: string,
  features: ProjectFeature[],
  requirements: ProjectRequirement[]
): ProjectRequirement[] {
  const featureIds = new Set(
    features.filter((f) => f.epicId === epicId).map((f) => f.id)
  );
  return requirements.filter(
    (r) =>
      r.epicId === epicId ||
      (r.featureId ? featureIds.has(r.featureId) : false)
  );
}

/**
 * Indirectly resolves Tasks connected to a list of Requirements strictly through
 * Requirement <-> Task traceability (`req.linkedTaskIds` and `task.requirementIds`).
 * Tasks themselves never carry `epicId` or `featureId`.
 */
export function getLinkedTasksForRequirements(
  reqs: ProjectRequirement[],
  tasks: Task[]
): Task[] {
  if (reqs.length === 0 || tasks.length === 0) return [];
  const reqIds = new Set(reqs.map((r) => r.id));
  const explicitTaskIds = new Set<string>();
  for (const r of reqs) {
    for (const tid of r.linkedTaskIds || []) {
      explicitTaskIds.add(tid);
    }
  }
  return tasks.filter(
    (t) =>
      explicitTaskIds.has(t.id) ||
      (t.requirementIds || []).some((rid) => reqIds.has(rid))
  );
}

function buildRollupFromRequirements(
  featuresCount: number,
  reqs: ProjectRequirement[],
  tasks: Task[]
): DecompositionRollup {
  const requirementsCount = reqs.length;
  const verifiedOrDoneReqsCount = reqs.filter(
    (r) => r.status === 'implemented' || r.status === 'verified'
  ).length;
  const reqCompletionPct =
    requirementsCount > 0
      ? Math.round((verifiedOrDoneReqsCount / requirementsCount) * 100)
      : 0;

  const linkedTasks = getLinkedTasksForRequirements(reqs, tasks);
  const tasksCount = linkedTasks.length;
  const doneTasksCount = linkedTasks.filter((t) => t.status === 'done').length;
  const taskCompletionPct =
    tasksCount > 0 ? Math.round((doneTasksCount / tasksCount) * 100) : 0;

  let estimatedHours = 0;
  let loggedHours = 0;
  for (const t of linkedTasks) {
    estimatedHours += t.estimatedHours || 0;
    loggedHours += t.loggedHours || 0;
  }

  return {
    featuresCount,
    requirementsCount,
    verifiedOrDoneReqsCount,
    reqCompletionPct,
    tasksCount,
    doneTasksCount,
    taskCompletionPct,
    estimatedHours: Math.round(estimatedHours * 10) / 10,
    loggedHours: Math.round(loggedHours * 10) / 10,
  };
}

export function computeFeatureRollup(
  feature: ProjectFeature,
  requirements: ProjectRequirement[],
  tasks: Task[]
): DecompositionRollup {
  const reqs = getRequirementsForFeature(feature.id, requirements);
  return buildRollupFromRequirements(0, reqs, tasks);
}

export function computeEpicRollup(
  epic: ProjectEpic,
  features: ProjectFeature[],
  requirements: ProjectRequirement[],
  tasks: Task[]
): DecompositionRollup {
  const epicFeatures = features.filter((f) => f.epicId === epic.id);
  const reqs = getRequirementsForEpic(epic.id, features, requirements);
  return buildRollupFromRequirements(epicFeatures.length, reqs, tasks);
}

export function suggestNextDecompositionCode(
  prefix: 'EP' | 'FT',
  existingCodes: string[]
): string {
  const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let maxNum = 0;
  for (const code of existingCodes) {
    const m = code.trim().match(re);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(2, '0')}`;
}
