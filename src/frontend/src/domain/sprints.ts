import {
  EmployeeAbsence,
  ProductionCalendar,
  Project,
  Sprint,
  Task,
  TimeEntry,
  User,
  UserCustomization,
} from '../types';
import { getEmployeePeriodCapacity, resolveProductionCalendar } from './capacity';

export const VALID_SPRINT_DURATIONS = [1, 2, 4] as const;

export function resolveSprintDurationWeeks(
  project?: Project | null,
  customization?: Pick<UserCustomization, 'defaultSprintDurationWeeks'> | null
): number {
  const projVal = Number(project?.sprintDurationWeeks);
  if (projVal === 1 || projVal === 2 || projVal === 4) return projVal;
  const userVal = Number(customization?.defaultSprintDurationWeeks);
  if (userVal === 1 || userVal === 2 || userVal === 4) return userVal;
  return 2;
}

function parseYmdUtc(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function formatYmdUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysYmd(ymd: string, days: number): string {
  const dt = parseYmdUtc(ymd);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatYmdUtc(dt);
}

/** Returns the Monday YYYY-MM-DD for the current or next Monday starting from `fromYmd`. */
export function getNextMondayYmd(fromYmd?: string): string {
  const base = fromYmd ? parseYmdUtc(fromYmd) : new Date();
  const utc = fromYmd
    ? base
    : new Date(Date.UTC(base.getFullYear(), base.getMonth(), base.getDate()));
  const day = utc.getUTCDay(); // 0=Sun..6=Sat
  const delta = day === 1 ? 0 : day === 0 ? 1 : 8 - day;
  utc.setUTCDate(utc.getUTCDate() + delta);
  return formatYmdUtc(utc);
}

/** Computes end date inclusive (Monday + N weeks - 1 day, or N*7 - 1 days; e.g. 2 wks = 14 calendar days Mon..Sun+7). */
export function computeSprintEndDate(startDate: string, durationWeeks: number): string {
  const weeks = Math.max(1, Math.min(8, Math.round(durationWeeks) || 2));
  return addDaysYmd(startDate, weeks * 7 - 1);
}

export function listYmdRange(startDate: string, endDate: string): string[] {
  const out: string[] = [];
  if (!startDate || !endDate || startDate > endDate) return out;
  let cur = startDate;
  let guard = 0;
  while (cur <= endDate && guard < 120) {
    out.push(cur);
    cur = addDaysYmd(cur, 1);
    guard += 1;
  }
  return out;
}

export interface SprintCapacityBreakdown {
  totalHours: number;
  byUser: Array<{
    userId: string;
    name: string;
    allocationPct: number;
    availableHours: number;
  }>;
}

export function computeSprintCapacity(
  project: Project | undefined,
  startDate: string,
  endDate: string,
  users: User[],
  absences: EmployeeAbsence[],
  calendars: ProductionCalendar[],
  defaultCalendarId?: string
): SprintCapacityBreakdown {
  if (!project || !startDate || !endDate || startDate > endDate) {
    return { totalHours: 0, byUser: [] };
  }
  const members = project.members || [];
  if (members.length === 0) {
    return { totalHours: 0, byUser: [] };
  }

  // Deduplicate by userId taking max allocation if a user holds multiple roles in the project
  const allocByUser = new Map<string, number>();
  for (const m of members) {
    const alloc = typeof m.allocation === 'number' ? Math.max(0, Math.min(100, m.allocation)) : 100;
    const prev = allocByUser.get(m.userId) ?? 0;
    allocByUser.set(m.userId, Math.max(prev, alloc));
  }

  const byUser: SprintCapacityBreakdown['byUser'] = [];
  let totalHours = 0;

  for (const [userId, allocPct] of allocByUser.entries()) {
    const user = users.find((u) => u.id === userId);
    if (!user || allocPct <= 0) continue;
    const calendar = resolveProductionCalendar(user, calendars, defaultCalendarId);
    const periodCap = getEmployeePeriodCapacity(
      user,
      startDate,
      endDate,
      absences,
      calendar
    );
    const availableHours = Math.round(periodCap.availableHours * (allocPct / 100) * 10) / 10;
    totalHours += availableHours;
    byUser.push({
      userId,
      name: user.name,
      allocationPct: allocPct,
      availableHours,
    });
  }

  return {
    totalHours: Math.round(totalHours * 10) / 10,
    byUser: byUser.sort((a, b) => b.availableHours - a.availableHours),
  };
}

export interface SprintExternalBlocker {
  taskId: string;
  taskTitle: string;
  predecessorId: string;
  predecessorTitle: string;
}

export interface SprintHealthSummary {
  committedHours: number;
  capacityHours: number;
  utilizationPct: number;
  isOvercommitted: boolean;
  unestimatedTasks: Task[];
  unassignedTasks: Task[];
  externalBlockers: SprintExternalBlocker[];
  doneHours: number;
  remainingHours: number;
  doneTasksCount: number;
  totalTasksCount: number;
  linkedRequirementIds: string[];
}

export function analyzeSprintHealth(
  sprint: Pick<Sprint, 'id' | 'capacityHours' | 'committedHours'>,
  sprintTasks: Task[],
  allProjectTasks: Task[]
): SprintHealthSummary {
  const sprintTaskIds = new Set(sprintTasks.map((t) => t.id));
  const taskById = new Map(allProjectTasks.map((t) => [t.id, t]));

  const committedHours =
    Math.round(sprintTasks.reduce((sum, t) => sum + (Number(t.estimatedHours) || 0), 0) * 10) / 10;
  const capacityHours = Math.max(0, Number(sprint.capacityHours) || 0);
  const utilizationPct = capacityHours > 0 ? Math.round((committedHours / capacityHours) * 100) : 0;
  const isOvercommitted = capacityHours > 0 && committedHours > capacityHours;

  const unestimatedTasks = sprintTasks.filter((t) => !(Number(t.estimatedHours) > 0));
  const unassignedTasks = sprintTasks.filter((t) => !t.assigneeId);

  const externalBlockers: SprintExternalBlocker[] = [];
  for (const tk of sprintTasks) {
    for (const dep of tk.dependencies || []) {
      if (dep.type !== 'FS') continue;
      if (sprintTaskIds.has(dep.predecessorId)) continue;
      const pred = taskById.get(dep.predecessorId);
      if (pred && pred.status !== 'done') {
        externalBlockers.push({
          taskId: tk.id,
          taskTitle: tk.title,
          predecessorId: pred.id,
          predecessorTitle: pred.title,
        });
      }
    }
  }

  const doneTasks = sprintTasks.filter((t) => t.status === 'done');
  const doneHours =
    Math.round(doneTasks.reduce((sum, t) => sum + (Number(t.estimatedHours) || 0), 0) * 10) / 10;
  const remainingHours = Math.max(0, Math.round((committedHours - doneHours) * 10) / 10);

  const reqSet = new Set<string>();
  for (const tk of sprintTasks) {
    for (const rId of tk.requirementIds || []) {
      reqSet.add(rId);
    }
  }

  return {
    committedHours,
    capacityHours,
    utilizationPct,
    isOvercommitted,
    unestimatedTasks,
    unassignedTasks,
    externalBlockers,
    doneHours,
    remainingHours,
    doneTasksCount: doneTasks.length,
    totalTasksCount: sprintTasks.length,
    linkedRequirementIds: Array.from(reqSet),
  };
}

export interface BurndownPoint {
  date: string;
  label: string;
  idealRemaining: number;
  actualRemaining: number | null;
  scopeAddedHours: number;
}

export function computeSprintBurndown(
  sprint: Sprint,
  sprintTasks: Task[],
  timeEntries: TimeEntry[],
  todayYmd: string = new Date().toISOString().slice(0, 10)
): BurndownPoint[] {
  const days = listYmdRange(sprint.startDate, sprint.endDate);
  if (days.length === 0) return [];

  const totalPlanHours =
    sprint.committedHours && sprint.committedHours > 0
      ? sprint.committedHours
      : sprintTasks.reduce((s, t) => s + (Number(t.estimatedHours) || 0), 0);
  const currentScopeHours = sprintTasks.reduce((s, t) => s + (Number(t.estimatedHours) || 0), 0);
  const baseScope = Math.max(totalPlanHours, currentScopeHours);

  const taskIds = new Set(sprintTasks.map((t) => t.id));
  const entriesByDate = new Map<string, number>();
  for (const te of timeEntries) {
    if (!taskIds.has(te.taskId)) continue;
    const d = te.date.slice(0, 10);
    if (d < sprint.startDate || d > sprint.endDate) continue;
    entriesByDate.set(d, (entriesByDate.get(d) || 0) + te.hours);
  }

  // Track scope additions per day from sprint.scopeChanges
  const scopeDeltaByDate = new Map<string, number>();
  for (const sc of sprint.scopeChanges || []) {
    if (sc.removedAt) continue;
    const d = sc.addedAt.slice(0, 10);
    const hrs = Number(sc.estimatedHours) || 0;
    if (hrs > 0 && d >= sprint.startDate && d <= sprint.endDate) {
      scopeDeltaByDate.set(d, (scopeDeltaByDate.get(d) || 0) + hrs);
    }
  }

  // Done tasks subtract their estimate on updatedAt (or endDate/today) for realistic step-down
  const doneCompletedByDate = new Map<string, number>();
  for (const tk of sprintTasks) {
    if (tk.status !== 'done') continue;
    const doneDayRaw = (tk.updatedAt || sprint.endDate).slice(0, 10);
    const clampedDay =
      doneDayRaw < sprint.startDate
        ? sprint.startDate
        : doneDayRaw > sprint.endDate
        ? sprint.endDate
        : doneDayRaw;
    doneCompletedByDate.set(
      clampedDay,
      (doneCompletedByDate.get(clampedDay) || 0) + (Number(tk.estimatedHours) || 0)
    );
  }

  const lastElapsedDay = sprint.status === 'closed' ? sprint.endDate : todayYmd;
  const totalLoggedInSprint = Array.from(entriesByDate.values()).reduce((a, b) => a + b, 0);
  const totalDoneEst = Array.from(doneCompletedByDate.values()).reduce((a, b) => a + b, 0);
  const useLoggedFallback = totalDoneEst === 0 && totalLoggedInSprint > 0;

  let cumulativeBurned = 0;
  let cumulativeAdded = 0;
  const n = Math.max(1, days.length - 1);

  return days.map((date, idx) => {
    const idealRemaining = Math.round(Math.max(0, totalPlanHours * (1 - idx / n)) * 10) / 10;
    const addedToday = scopeDeltaByDate.get(date) || 0;
    cumulativeAdded += addedToday;

    let actualRemaining: number | null = null;
    if (sprint.status !== 'planning' && date <= lastElapsedDay) {
      cumulativeBurned += useLoggedFallback
        ? entriesByDate.get(date) || 0
        : doneCompletedByDate.get(date) || 0;
      const startBaseline = sprint.committedHours ?? baseScope;
      actualRemaining = Math.max(
        0,
        Math.round((startBaseline + cumulativeAdded - cumulativeBurned) * 10) / 10
      );
    }

    return {
      date,
      label: date.slice(5),
      idealRemaining,
      actualRemaining,
      scopeAddedHours: Math.round(addedToday * 10) / 10,
    };
  });
}

export interface SprintVelocityPoint {
  sprintId: string;
  sprintName: string;
  sprintNumber: number;
  status: Sprint['status'];
  startDate: string;
  endDate: string;
  committedHours: number;
  deliveredHours: number;
  capacityHours: number;
  fulfillmentPct: number;
}

export function computeProjectVelocity(
  sprints: Sprint[],
  tasks: Task[]
): {
  points: SprintVelocityPoint[];
  avgVelocityHours: number;
  avgFulfillmentPct: number;
  closedCount: number;
} {
  const ordered = [...sprints].sort((a, b) => a.number - b.number || a.startDate.localeCompare(b.startDate));
  const points: SprintVelocityPoint[] = ordered.map((sp) => {
    const spTasks = tasks.filter((t) => t.sprintId === sp.id);
    const estSum = spTasks.reduce((s, t) => s + (Number(t.estimatedHours) || 0), 0);
    const committedHours = Math.round(((sp.committedHours ?? estSum) || 0) * 10) / 10;
    const deliveredHours =
      Math.round(
        spTasks
          .filter((t) => t.status === 'done')
          .reduce((s, t) => s + (Number(t.estimatedHours) || 0), 0) * 10
      ) / 10;
    const capacityHours = Math.round((Number(sp.capacityHours) || 0) * 10) / 10;
    const fulfillmentPct =
      committedHours > 0 ? Math.round((deliveredHours / committedHours) * 100) : 0;

    return {
      sprintId: sp.id,
      sprintName: sp.name,
      sprintNumber: sp.number,
      status: sp.status,
      startDate: sp.startDate,
      endDate: sp.endDate,
      committedHours,
      deliveredHours,
      capacityHours,
      fulfillmentPct,
    };
  });

  const closedPoints = points.filter((p) => p.status === 'closed');
  const sample = closedPoints.length > 0 ? closedPoints : points.filter((p) => p.deliveredHours > 0);
  const avgVelocityHours =
    sample.length > 0
      ? Math.round((sample.reduce((s, p) => s + p.deliveredHours, 0) / sample.length) * 10) / 10
      : 0;
  const avgFulfillmentPct =
    closedPoints.length > 0
      ? Math.round(
          closedPoints.reduce((s, p) => s + p.fulfillmentPct, 0) / closedPoints.length
        )
      : 0;

  return {
    points,
    avgVelocityHours,
    avgFulfillmentPct,
    closedCount: closedPoints.length,
  };
}

export function forecastBacklogCompletion(
  avgVelocityHours: number,
  sprintDurationWeeks: number,
  unplannedOrOpenTasks: Task[],
  referenceStartYmd?: string
): {
  remainingBacklogHours: number;
  estimatedSprints: number | null;
  estimatedDate: string | null;
} {
  const remainingBacklogHours =
    Math.round(
      unplannedOrOpenTasks
        .filter((t) => t.status !== 'done')
        .reduce((s, t) => s + (Number(t.estimatedHours) || 0), 0) * 10
    ) / 10;
  if (avgVelocityHours <= 0 || remainingBacklogHours <= 0) {
    return {
      remainingBacklogHours,
      estimatedSprints: remainingBacklogHours === 0 ? 0 : null,
      estimatedDate: null,
    };
  }
  const estimatedSprints = Math.ceil(remainingBacklogHours / avgVelocityHours);
  const start = referenceStartYmd || getNextMondayYmd();
  const estimatedDate = addDaysYmd(start, estimatedSprints * sprintDurationWeeks * 7 - 1);
  return {
    remainingBacklogHours,
    estimatedSprints,
    estimatedDate,
  };
}
