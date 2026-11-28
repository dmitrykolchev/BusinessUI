import { LitElement, html, svg, PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { store } from '../../../state/store';
import { SprintStatus, SupportedLang, Task, TaskDependencyType, TaskPriority, TaskStatus } from '../../../types';
import { getTranslation } from '../../../i18n';
import { iconAlertTriangle, iconDiamond, iconLink } from '../../common/icons';
import styles from './app-gantt.css';
import '../../common/app-button/app-button';
import '../../common/app-segmented-switch/app-segmented-switch';

const DAY_MS = 1000 * 60 * 60 * 24;
const SIDEBAR_WIDTH = 280;
const ROW_HEIGHT = 44;
const ROW_OVERSCAN = 6;
const COL_OVERSCAN = 6;

function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface TimelineColumn {
  startMs: number;
  endMs: number;
  widthPx: number;
  labelTop: string;
  labelBottom: string;
  isWeekend: boolean;
  isToday: boolean;
}

interface ComputedTaskItem {
  task: Task;
  startDate: string;
  dueDate: string;
  barLeft: number;
  barWidth: number;
  progressPct: number;
  priorityColor: string;
}

interface TimelineModel {
  cols: TimelineColumn[];
  colOffsets: number[];
  totalWidth: number;
  todayTimelinePx: number;
  items: ComputedTaskItem[];
}

interface DragSession {
  taskId: string;
  mode: 'move' | 'resize-left' | 'resize-right';
  startClientX: number;
  origStartDate: string;
  origDueDate: string;
  pxPerDay: number;
  moved: boolean;
}

interface DragPreview {
  taskId: string;
  startDate: string;
  dueDate: string;
}

interface DependencyEdge {
  key: string;
  pathD: string;
  conflict: boolean;
  label: string;
}

interface GanttSprintBand {
  id: string;
  left: number;
  width: number;
  status: SprintStatus;
  label: string;
}

function parseUtcDateMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

function formatUtcDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftUtcDate(dateStr: string, deltaDays: number): string {
  return formatUtcDate(parseUtcDateMs(dateStr) + deltaDays * DAY_MS);
}

function getIsoWeekNumber(utcMs: number): number {
  const d = new Date(utcMs);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart) / DAY_MS + 1) / 7);
}

let cachedLargeSchedule: Task[] | null = null;

export function generateLargeGanttSchedule(count = 2000): Task[] {
  if (count === 2000 && cachedLargeSchedule) {
    return cachedLargeSchedule;
  }

  const baseStartMs = Date.UTC(2025, 0, 6);
  const horizonDays = 1090;
  const priorities: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];
  const statuses: TaskStatus[] = ['backlog', 'todo', 'in_progress', 'review', 'done'];
  const workstreams = [
    'Core Platform',
    'API Gateway',
    'Design System',
    'Mobile Client',
    'Data Pipeline',
    'Security Audit',
    'Cloud Infra',
    'Analytics Engine',
  ];
  const actions = [
    'Architecture',
    'Implementation',
    'Integration',
    'Load Testing',
    'Migration',
    'Rollout',
    'Optimization',
    'Hardening',
  ];

  const tasks: Task[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const waveOffset = Math.floor((i * horizonDays) / count);
    const jitter = (i * 37) % 28;
    const startOffsetDays = Math.min(horizonDays - 20, Math.max(0, waveOffset + jitter - 10));
    const durationDays = 5 + ((i * 19) % 95);
    const startMs = baseStartMs + startOffsetDays * DAY_MS;
    const dueMs = startMs + durationDays * DAY_MS;

    const status = statuses[i % statuses.length];
    const priority = priorities[(i * 3) % priorities.length];
    const stream = workstreams[i % workstreams.length];
    const action = actions[(i >> 3) % actions.length];
    const completed = status === 'done' ? 3 : status === 'review' ? 2 : status === 'in_progress' ? 1 : 0;

    tasks[i] = {
      id: `VRT-${String(i + 1).padStart(4, '0')}`,
      projectId: `proj-${(i % 4) + 1}`,
      title: `${stream}: ${action} #${i + 1}`,
      description: `Scheduled virtual work package ${i + 1} (${durationDays}d)`,
      status,
      priority,
      assigneeId: `u-${(i % 5) + 1}`,
      startDate: formatUtcDate(startMs),
      dueDate: formatUtcDate(dueMs),
      estimatedHours: durationDays * 4,
      loggedHours: Math.round(durationDays * completed * 1.2),
      tags: [stream.toLowerCase().replace(/\s+/g, '-')],
      subtasks: [
        { id: `vs-${i}-1`, title: 'Spec', completed: completed >= 1 },
        { id: `vs-${i}-2`, title: 'Build', completed: completed >= 2 },
        { id: `vs-${i}-3`, title: 'Verify', completed: completed >= 3 },
      ],
      order: i,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2026-11-11T00:00:00.000Z',
    };
  }

  if (count === 2000) {
    cachedLargeSchedule = tasks;
  }
  return tasks;
}

@customElement('app-gantt')
export class AppGantt extends LitElement {
  @property({ type: Boolean }) virtual: boolean = true;
  @property({ type: Array }) tasksData?: Task[];
  @property({ type: String, attribute: 'dataset-mode' }) datasetMode: 'project' | 'large' = 'project';

  @state() private storeTasks: Task[] = [];
  @state() private currentLang: SupportedLang = store.customization.language;
  @state() private searchQuery: string = store.searchQuery;
  @state() private timeScale: 'day' | 'week' | 'month' = 'day';
  @state() private showDependencies: boolean = true;
  @state() private dragPreview: DragPreview | null = null;

  @state() private visStartRow: number = 0;
  @state() private visEndRow: number = 30;
  @state() private visStartCol: number = 0;
  @state() private visEndCol: number = 35;

  private unsubscribe?: () => void;
  private resizeObserver?: ResizeObserver;
  private rafId: number | null = null;
  private currentScrollTop: number = 0;
  private currentScrollLeft: number = 0;
  private viewportWidth: number = 1200;
  private viewportHeight: number = 600;
  private dragSession: DragSession | null = null;

  private cachedModelKey: string = '';
  private cachedModelRefTasks?: Task[];
  private cachedModel: TimelineModel | null = null;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    this.syncState();
    this.unsubscribe = store.subscribe(() => {
      this.syncState();
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.unsubscribe) this.unsubscribe();
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = undefined;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.cleanupDragListeners();
  }

  /** default positioning: center the timeline on today on first render and dataset switch */
  private initialTodayCentered = false;

  firstUpdated() {
    const viewport = this.shadowRoot?.querySelector('.gantt-scroll-viewport') as HTMLElement | null;
    if (viewport) {
      this.viewportWidth = viewport.clientWidth || 1200;
      this.viewportHeight = viewport.clientHeight || 600;
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          this.viewportWidth = entry.contentRect.width || 1200;
          this.viewportHeight = entry.contentRect.height || 600;
          this.recomputeWindow();
        }
      });
      this.resizeObserver.observe(viewport);
      this.recomputeWindow();
    }
  }

  updated(changedProps: PropertyValues) {
    if (
      changedProps.has('timeScale') ||
      changedProps.has('datasetMode') ||
      changedProps.has('virtual') ||
      changedProps.has('tasksData') ||
      changedProps.has('searchQuery') ||
      changedProps.has('storeTasks')
    ) {
      const viewport = this.shadowRoot?.querySelector('.gantt-scroll-viewport') as HTMLElement | null;
      if (viewport) {
        if (changedProps.has('datasetMode')) {
          viewport.scrollTop = 0;
          viewport.scrollLeft = 0;
          this.currentScrollTop = 0;
          this.currentScrollLeft = 0;
          this.initialTodayCentered = false;
        } else {
          this.currentScrollTop = viewport.scrollTop;
          this.currentScrollLeft = viewport.scrollLeft;
        }
      }
      this.recomputeWindow();
      if (!this.initialTodayCentered) {
        this.initialTodayCentered = true;
        this.centerOnToday(viewport);
      }
    }
  }

  private syncState() {
    this.storeTasks = store.getFilteredTasks();
    this.currentLang = store.customization.language;
    this.searchQuery = store.searchQuery;
  }

  private getActiveTasks(): Task[] {
    if (this.tasksData) {
      return this.tasksData;
    }
    if (this.datasetMode === 'large') {
      const large = generateLargeGanttSchedule(2000);
      const q = this.searchQuery.trim().toLowerCase();
      if (!q) return large;
      return large.filter(
        (task) =>
          task.title.toLowerCase().includes(q) ||
          task.id.toLowerCase().includes(q) ||
          task.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    }
    return this.storeTasks;
  }

  private buildColumns(tasks: Task[], t: ReturnType<typeof getTranslation>): TimelineColumn[] {
    const todayStr = getTodayStr();
    const todayMs = parseUtcDateMs(todayStr);
    let minTaskMs = todayMs;
    let maxTaskMs = todayMs;

    if (tasks.length > 0) {
      minTaskMs = Infinity;
      maxTaskMs = -Infinity;
      for (let i = 0; i < tasks.length; i++) {
        const s = parseUtcDateMs(tasks[i].startDate);
        const e = parseUtcDateMs(tasks[i].dueDate);
        if (Number.isFinite(s) && s < minTaskMs) minTaskMs = s;
        if (Number.isFinite(e) && e > maxTaskMs) maxTaskMs = e;
      }
      if (!Number.isFinite(minTaskMs)) minTaskMs = todayMs;
      if (!Number.isFinite(maxTaskMs)) maxTaskMs = todayMs;
      if (this.datasetMode === 'project' && !this.tasksData) {
        if (Math.abs(todayMs - minTaskMs) < 180 * DAY_MS) {
          minTaskMs = Math.min(minTaskMs, todayMs);
          maxTaskMs = Math.max(maxTaskMs, todayMs);
        }
      }
    }

    const shortMonths = t.viewTexts.gantt.shortMonths;

    if (this.timeScale === 'day') {
      const startMs = minTaskMs - 3 * DAY_MS;
      const minEndMs = startMs + 34 * DAY_MS;
      const endMs = Math.max(minEndMs, maxTaskMs + 7 * DAY_MS);
      const totalDays = Math.min(4000, Math.ceil((endMs - startMs) / DAY_MS));
      const cellWidth = 48;

      const cols: TimelineColumn[] = new Array(totalDays);
      for (let i = 0; i < totalDays; i++) {
        const colStart = startMs + i * DAY_MS;
        const d = new Date(colStart);
        const utcDay = d.getUTCDay();
        const mondayIdx = (utcDay + 6) % 7;
        const dayNum = d.getUTCDate();
        const monthIdx = d.getUTCMonth();
        const monthShort = shortMonths[monthIdx];
        const yearShort = String(d.getUTCFullYear()).slice(-2);

        cols[i] = {
          startMs: colStart,
          endMs: colStart + DAY_MS,
          widthPx: cellWidth,
          labelTop:
            (dayNum === 1 && monthIdx === 0) || i === 0
              ? `${dayNum} ${monthShort} '${yearShort}`
              : dayNum === 1
              ? `${dayNum} ${monthShort}`
              : String(dayNum),
          labelBottom: t.calendar.weekdaysShort[mondayIdx] || '',
          isWeekend: utcDay === 0 || utcDay === 6,
          isToday: colStart === todayMs,
        };
      }
      return cols;
    }

    if (this.timeScale === 'week') {
      const minDate = new Date(minTaskMs);
      const dayOfWeek = (minDate.getUTCDay() + 6) % 7;
      const firstMondayMs = minTaskMs - dayOfWeek * DAY_MS;
      const minWeeks = 10;
      const neededWeeks = Math.ceil((maxTaskMs - firstMondayMs) / (7 * DAY_MS)) + 2;
      const totalWeeks = Math.min(600, Math.max(minWeeks, neededWeeks));
      const cellWidth = 140;

      const cols: TimelineColumn[] = new Array(totalWeeks);
      const weekPrefix = t.viewTexts.gantt.weekPrefix;
      for (let w = 0; w < totalWeeks; w++) {
        const colStart = firstMondayMs + w * 7 * DAY_MS;
        const colEnd = colStart + 7 * DAY_MS;
        const startD = new Date(colStart);
        const endD = new Date(colEnd - DAY_MS);
        const weekNum = getIsoWeekNumber(colStart);

        const startLabel = `${startD.getUTCDate()} ${shortMonths[startD.getUTCMonth()]}`;
        const endLabel = `${endD.getUTCDate()} ${shortMonths[endD.getUTCMonth()]}`;
        const weekYear = String(startD.getUTCFullYear()).slice(-2);

        cols[w] = {
          startMs: colStart,
          endMs: colEnd,
          widthPx: cellWidth,
          labelTop: `${weekPrefix} ${weekNum} '${weekYear}`,
          labelBottom: `${startLabel} – ${endLabel}`,
          isWeekend: false,
          isToday: todayMs >= colStart && todayMs < colEnd,
        };
      }
      return cols;
    }

    const minD = new Date(minTaskMs);
    const maxD = new Date(maxTaskMs);
    const startYear = minD.getUTCFullYear();
    const startMonth = minD.getUTCMonth();
    const diffMonths =
      (maxD.getUTCFullYear() - startYear) * 12 + (maxD.getUTCMonth() - startMonth) + 2;
    const totalMonths = Math.min(240, Math.max(5, diffMonths));
    const cellWidth = 210;

    const cols: TimelineColumn[] = new Array(totalMonths);
    for (let m = 0; m < totalMonths; m++) {
      const colStart = Date.UTC(startYear, startMonth + m, 1);
      const colEnd = Date.UTC(startYear, startMonth + m + 1, 1);
      const d = new Date(colStart);
      const monthName = t.calendar.months[d.getUTCMonth()] || '';
      const year = d.getUTCFullYear();
      const daysInMonth = Math.round((colEnd - colStart) / DAY_MS);

      cols[m] = {
        startMs: colStart,
        endMs: colEnd,
        widthPx: cellWidth,
        labelTop: `${monthName} ${year}`,
        labelBottom: `${daysInMonth} ${t.common.days}`,
        isWeekend: false,
        isToday: todayMs >= colStart && todayMs < colEnd,
      };
    }
    return cols;
  }

  private dateToPxBinary(ms: number, cols: TimelineColumn[], colOffsets: number[]): number {
    const len = cols.length;
    if (len === 0) return 0;
    if (ms <= cols[0].startMs) return 0;
    if (ms >= cols[len - 1].endMs) return colOffsets[len];

    let lo = 0;
    let hi = len - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const col = cols[mid];
      if (ms < col.startMs) {
        hi = mid - 1;
      } else if (ms >= col.endMs) {
        lo = mid + 1;
      } else {
        const fraction = (ms - col.startMs) / (col.endMs - col.startMs);
        return colOffsets[mid] + fraction * col.widthPx;
      }
    }
    return colOffsets[len];
  }

  private getTimelineModel(tasks: Task[], t: ReturnType<typeof getTranslation>): TimelineModel {
    const previewKey = this.dragPreview
      ? `${this.dragPreview.taskId}:${this.dragPreview.startDate}:${this.dragPreview.dueDate}`
      : '';
    const todayStr = getTodayStr();
    const key = `${this.timeScale}|${this.currentLang}|${this.datasetMode}|${this.searchQuery}|${tasks.length}|${todayStr}|${previewKey}`;
    if (this.cachedModel && this.cachedModelKey === key && this.cachedModelRefTasks === tasks) {
      return this.cachedModel;
    }

    const cols = this.buildColumns(tasks, t);
    const colOffsets = new Array<number>(cols.length + 1);
    colOffsets[0] = 0;
    for (let i = 0; i < cols.length; i++) {
      colOffsets[i + 1] = colOffsets[i] + cols[i].widthPx;
    }
    const totalWidth = colOffsets[cols.length];

    const todayMs = parseUtcDateMs(todayStr);
    const windowStart = cols[0]?.startMs ?? todayMs;
    const windowEnd = cols[cols.length - 1]?.endMs ?? todayMs;
    const todayInRange = todayMs >= windowStart && todayMs < windowEnd;
    const todayTimelinePx = todayInRange ? this.dateToPxBinary(todayMs + DAY_MS / 2, cols, colOffsets) : -1;

    const items: ComputedTaskItem[] = new Array(tasks.length);
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      const usePreview = this.dragPreview && this.dragPreview.taskId === task.id;
      const startDate = usePreview ? this.dragPreview!.startDate : task.startDate;
      const dueDate = usePreview ? this.dragPreview!.dueDate : task.dueDate;

      const taskStartMs = parseUtcDateMs(startDate);
      const taskEndMs = parseUtcDateMs(dueDate);
      const barLeft = this.dateToPxBinary(taskStartMs, cols, colOffsets);
      const barRight = this.dateToPxBinary(Math.max(taskStartMs + DAY_MS, taskEndMs + DAY_MS), cols, colOffsets);
      const barWidth = Math.max(24, barRight - barLeft);

      const completedSubtasks = task.subtasks.filter((s) => s.completed).length;
      const progressPct =
        task.subtasks.length > 0
          ? (completedSubtasks / task.subtasks.length) * 100
          : task.status === 'done'
          ? 100
          : 0;

      const priorityColor =
        task.priority === 'urgent'
          ? '#ef4444'
          : task.priority === 'high'
          ? '#f59e0b'
          : task.priority === 'medium'
          ? '#0284c7'
          : '#64748b';

      items[i] = {
        task,
        startDate,
        dueDate,
        barLeft,
        barWidth,
        progressPct,
        priorityColor,
      };
    }

    this.cachedModelKey = key;
    this.cachedModelRefTasks = tasks;
    this.cachedModel = { cols, colOffsets, totalWidth, todayTimelinePx, items };
    return this.cachedModel;
  }

  private computeDependencyAnalysis(
    items: ComputedTaskItem[],
    startRow: number,
    endRow: number,
    t: ReturnType<typeof getTranslation>
  ): { edges: DependencyEdge[]; conflictTaskIds: Set<string>; conflictCount: number } {
    const conflictTaskIds = new Set<string>();
    const edges: DependencyEdge[] = [];
    let conflictCount = 0;

    if (items.length === 0) {
      return { edges, conflictTaskIds, conflictCount };
    }

    const byId = new Map<string, { item: ComputedTaskItem; rowIndex: number }>();
    for (let i = 0; i < items.length; i++) {
      byId.set(items[i].task.id, { item: items[i], rowIndex: i });
    }

    const visMin = Math.max(0, startRow - 16);
    const visMax = Math.min(items.length - 1, endRow + 16);

    for (let succIdx = 0; succIdx < items.length; succIdx++) {
      const succ = items[succIdx];
      const deps = succ.task.dependencies;
      if (!deps || deps.length === 0) continue;

      for (const dep of deps) {
        const predEntry = byId.get(dep.predecessorId);
        if (!predEntry) continue;

        const pred = predEntry.item;
        const predIdx = predEntry.rowIndex;

        const conflict = this.isDependencyViolated(pred, succ, dep.type);
        if (conflict) {
          conflictCount += 1;
          conflictTaskIds.add(succ.task.id);
        }

        if (!this.showDependencies) continue;
        const touchesWindow =
          (predIdx >= visMin && predIdx <= visMax) ||
          (succIdx >= visMin && succIdx <= visMax) ||
          (Math.min(predIdx, succIdx) <= visMin && Math.max(predIdx, succIdx) >= visMax);
        if (!touchesWindow) continue;

        const predBounds = this.getItemAnchorBounds(pred);
        const succBounds = this.getItemAnchorBounds(succ);

        const startY = predIdx * ROW_HEIGHT + ROW_HEIGHT / 2;
        const endY = succIdx * ROW_HEIGHT + ROW_HEIGHT / 2;

        let startX = predBounds.x2;
        let endX = succBounds.x1;
        if (dep.type === 'SS') {
          startX = predBounds.x1;
          endX = succBounds.x1;
        } else if (dep.type === 'FF') {
          startX = predBounds.x2;
          endX = succBounds.x2;
        }

        const pathD = this.buildOrthogonalArrowPath(startX, startY, endX, endY, dep.type);
        edges.push({
          key: `${pred.task.id}->${succ.task.id}:${dep.type}`,
          pathD,
          conflict,
          label: `${pred.task.id} → ${succ.task.id} (${t.viewTexts.gantt.depTypeLabels[dep.type]})`,
        });
      }
    }

    return { edges, conflictTaskIds, conflictCount };
  }

  private isDependencyViolated(
    pred: ComputedTaskItem,
    succ: ComputedTaskItem,
    type: TaskDependencyType
  ): boolean {
    if (type === 'FS') return succ.startDate < pred.dueDate;
    if (type === 'SS') return succ.startDate < pred.startDate;
    if (type === 'FF') return succ.dueDate < pred.dueDate;
    return false;
  }

  private getItemAnchorBounds(item: ComputedTaskItem): { x1: number; x2: number } {
    if (item.task.isMilestone) {
      const cx = item.barLeft + Math.min(24, item.barWidth / 2);
      return { x1: cx - 10, x2: cx + 10 };
    }
    return { x1: item.barLeft, x2: item.barLeft + item.barWidth };
  }

  private buildOrthogonalArrowPath(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    type: TaskDependencyType
  ): string {
    const pad = 12;
    if (type === 'SS') {
      const laneX = Math.min(x1, x2) - pad;
      return `M ${x1} ${y1} H ${laneX} V ${y2} H ${x2}`;
    }
    if (type === 'FF') {
      const laneX = Math.max(x1, x2) + pad;
      return `M ${x1} ${y1} H ${laneX} V ${y2} H ${x2}`;
    }
    // FS
    if (x2 >= x1 + pad * 1.4) {
      const midX = x1 + (x2 - x1) / 2;
      return `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`;
    }
    const midY = y1 + (y2 >= y1 ? ROW_HEIGHT * 0.48 : -ROW_HEIGHT * 0.48);
    return `M ${x1} ${y1} H ${x1 + pad} V ${midY} H ${x2 - pad} V ${y2} H ${x2}`;
  }

  private findFirstColIndex(px: number, colOffsets: number[], colCount: number): number {
    let lo = 0;
    let hi = colCount;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (colOffsets[mid + 1] <= px) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return lo;
  }

  private findLastColIndex(px: number, colOffsets: number[], colCount: number): number {
    let lo = 0;
    let hi = colCount;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (colOffsets[mid] < px) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return lo;
  }

  private recomputeWindow() {
    const t = getTranslation(this.currentLang);
    const tasks = this.getActiveTasks();
    const model = this.getTimelineModel(tasks, t);

    if (!this.virtual) {
      this.visStartRow = 0;
      this.visEndRow = model.items.length;
      this.visStartCol = 0;
      this.visEndCol = model.cols.length;
      return;
    }

    const totalRows = model.items.length;
    const rawStartRow = Math.floor(this.currentScrollTop / ROW_HEIGHT);
    const rawEndRow = Math.ceil((this.currentScrollTop + this.viewportHeight) / ROW_HEIGHT);
    const nextStartRow = Math.max(0, rawStartRow - ROW_OVERSCAN);
    const nextEndRow = Math.min(totalRows, rawEndRow + ROW_OVERSCAN);

    const totalCols = model.cols.length;
    const timelineViewportWidth = Math.max(200, this.viewportWidth - SIDEBAR_WIDTH);
    const rawStartCol = this.findFirstColIndex(this.currentScrollLeft, model.colOffsets, totalCols);
    const rawEndCol = this.findLastColIndex(
      this.currentScrollLeft + timelineViewportWidth,
      model.colOffsets,
      totalCols
    );
    const nextStartCol = Math.max(0, rawStartCol - COL_OVERSCAN);
    const nextEndCol = Math.min(totalCols, rawEndCol + COL_OVERSCAN);

    if (
      nextStartRow !== this.visStartRow ||
      nextEndRow !== this.visEndRow ||
      nextStartCol !== this.visStartCol ||
      nextEndCol !== this.visEndCol
    ) {
      this.visStartRow = nextStartRow;
      this.visEndRow = nextEndRow;
      this.visStartCol = nextStartCol;
      this.visEndCol = nextEndCol;
    }
  }

  private handleViewportScroll = (e: Event) => {
    const target = e.target as HTMLElement;
    this.currentScrollTop = target.scrollTop;
    this.currentScrollLeft = target.scrollLeft;

    if (this.rafId === null) {
      this.rafId = requestAnimationFrame(() => {
        this.rafId = null;
        this.recomputeWindow();
      });
    }
  };

  private centerOnToday(viewport: HTMLElement | null) {
    const model = this.cachedModel;
    if (!viewport || !model || model.todayTimelinePx < 0) return;
    const targetLeft = Math.max(0, model.todayTimelinePx - (viewport.clientWidth - SIDEBAR_WIDTH) / 2);
    viewport.scrollLeft = targetLeft;
    this.currentScrollLeft = targetLeft;
    this.recomputeWindow();
  }

  private scrollToToday(todayTimelinePx: number) {
    const viewport = this.shadowRoot?.querySelector('.gantt-scroll-viewport') as HTMLElement | null;
    if (!viewport || todayTimelinePx < 0) return;
    const targetLeft = Math.max(0, todayTimelinePx - (viewport.clientWidth - SIDEBAR_WIDTH) / 2);
    viewport.scrollTo({ left: targetLeft, behavior: 'smooth' });
  }

  private getPxPerDay(): number {
    if (this.timeScale === 'day') return 48;
    if (this.timeScale === 'week') return 20;
    return 7;
  }

  private startBarDrag(
    e: PointerEvent,
    task: Task,
    mode: 'move' | 'resize-left' | 'resize-right'
  ) {
    if (e.button !== 0) return;
    // drag-to-reschedule works on real project schedules (store-driven and .tasksData bindings)
    if (
      this.datasetMode !== 'project' ||
      !store.canInProject('tasks:task:edit', task.projectId, { isOwner: store.isTaskOwner(task) })
    ) {
      return;
    }

    e.stopPropagation();
    e.preventDefault();

    this.dragSession = {
      taskId: task.id,
      mode,
      startClientX: e.clientX,
      origStartDate: task.startDate,
      origDueDate: task.dueDate,
      pxPerDay: this.getPxPerDay(),
      moved: false,
    };

    window.addEventListener('pointermove', this.handleWindowPointerMove);
    window.addEventListener('pointerup', this.handleWindowPointerUp);
    window.addEventListener('pointercancel', this.handleWindowPointerUp);
  }

  private handleWindowPointerMove = (e: PointerEvent) => {
    const sess = this.dragSession;
    if (!sess) return;
    const dx = e.clientX - sess.startClientX;
    if (!sess.moved && Math.abs(dx) < 4) return;
    sess.moved = true;

    const deltaDays = Math.round(dx / sess.pxPerDay);
    let nextStart = sess.origStartDate;
    let nextDue = sess.origDueDate;

    if (sess.mode === 'move') {
      nextStart = shiftUtcDate(sess.origStartDate, deltaDays);
      nextDue = shiftUtcDate(sess.origDueDate, deltaDays);
    } else if (sess.mode === 'resize-left') {
      const candidate = shiftUtcDate(sess.origStartDate, deltaDays);
      nextStart = candidate <= sess.origDueDate ? candidate : sess.origDueDate;
    } else if (sess.mode === 'resize-right') {
      const candidate = shiftUtcDate(sess.origDueDate, deltaDays);
      nextDue = candidate >= sess.origStartDate ? candidate : sess.origStartDate;
    }

    this.dragPreview = {
      taskId: sess.taskId,
      startDate: nextStart,
      dueDate: nextDue,
    };
  };

  private handleWindowPointerUp = () => {
    const sess = this.dragSession;
    const preview = this.dragPreview;
    this.cleanupDragListeners();
    this.dragSession = null;
    this.dragPreview = null;

    if (!sess) return;
    const task = store.tasks.find((tk) => tk.id === sess.taskId);
    if (!task) return;

    // single click does nothing; the edit modal opens on dblclick
    if (
      preview &&
      (preview.startDate !== task.startDate || preview.dueDate !== task.dueDate)
    ) {
      store.updateTask({
        ...task,
        startDate: preview.startDate,
        dueDate: preview.dueDate,
      });
    }
  };

  private cleanupDragListeners() {
    window.removeEventListener('pointermove', this.handleWindowPointerMove);
    window.removeEventListener('pointerup', this.handleWindowPointerUp);
    window.removeEventListener('pointercancel', this.handleWindowPointerUp);
  }

  render() {
    const t = getTranslation(this.currentLang);
    const tasks = this.getActiveTasks();
    const model = this.getTimelineModel(tasks, t);
    const { cols, colOffsets, totalWidth, todayTimelinePx, items } = model;

    const totalRows = items.length;
    const totalCols = cols.length;

    const startRow = this.virtual ? Math.min(this.visStartRow, totalRows) : 0;
    const endRow = this.virtual ? Math.min(Math.max(startRow, this.visEndRow), totalRows) : totalRows;
    const startCol = this.virtual ? Math.min(this.visStartCol, totalCols) : 0;
    const endCol = this.virtual ? Math.min(Math.max(startCol, this.visEndCol), totalCols) : totalCols;

    const visibleCols = cols.slice(startCol, endCol);
    const visibleItems = items.slice(startRow, endRow);

    const { edges, conflictTaskIds, conflictCount } = this.computeDependencyAnalysis(
      items,
      startRow,
      endRow,
      t
    );

    const topSpacerPx = startRow * ROW_HEIGHT;
    const totalRowsHeight = totalRows * ROW_HEIGHT;
    const leftSpacerPx = colOffsets[startCol] || 0;
    const visWindowLeftPx = colOffsets[startCol] || 0;
    const visWindowRightPx = colOffsets[endCol] ?? totalWidth;
    const todayLeft = todayTimelinePx >= 0 ? SIDEBAR_WIDTH + todayTimelinePx : -1;
    const interactiveEditable = this.datasetMode === 'project';
    const sprintBands = this.computeSprintBands(tasks, cols, colOffsets, totalWidth, t);

    return html`
      <div class="toolbar">
        <div class="toolbar-left">
          <app-segmented-switch
            size="sm"
            .options="${[
              { value: 'day', label: t.gantt.day },
              { value: 'week', label: t.gantt.week },
              { value: 'month', label: t.gantt.month },
            ]}"
            .value="${this.timeScale}"
            @change="${(e: CustomEvent) => (this.timeScale = e.detail.value as 'day' | 'week' | 'month')}"
          ></app-segmented-switch>

          ${!this.tasksData
            ? html`
                <app-segmented-switch
                  size="sm"
                  .options="${[
                    { value: 'project', label: t.viewTexts.gantt.labelProject },
                    { value: 'large', label: t.viewTexts.gantt.demoStats },
                  ]}"
                  .value="${this.datasetMode}"
                  @change="${(e: CustomEvent) => (this.datasetMode = e.detail.value as 'project' | 'large')}"
                ></app-segmented-switch>
              `
            : ''}

          <app-button
            size="sm"
            variant="${this.showDependencies ? 'primary' : 'outline'}"
            @click="${() => (this.showDependencies = !this.showDependencies)}"
          >
            <span slot="start">${iconLink(13)}</span>
            <span>${t.viewTexts.gantt.showDependenciesLabel}</span>
          </app-button>

          ${conflictCount > 0
            ? html`
                <span class="gantt-conflict-pill">
                  ${iconAlertTriangle(13)}
                  <span>${t.viewTexts.gantt.conflictBadge}: ${conflictCount}</span>
                </span>
              `
            : ''}
        </div>

        <div class="toolbar-actions">
          ${interactiveEditable
            ? html`<span class="drag-hint">${t.viewTexts.gantt.dragHint}</span>`
            : ''}
          ${todayTimelinePx >= 0
            ? html`
                <app-button
                  size="sm"
                  variant="secondary"
                  @click="${() => this.scrollToToday(todayTimelinePx)}"
                >
                  ${t.gantt.today}
                </app-button>
              `
            : ''}
          <span class="toolbar-meta">
            ${t.gantt.taskSchedule}:
            <strong class="tabular-nums">${totalRows.toLocaleString()}</strong>
            <span class="meta-sep">·</span>
            <span class="tabular-nums">${totalCols.toLocaleString()}</span>
            ${this.timeScale === 'day'
              ? t.viewTexts.contractDetail.daysSuffix
              : this.timeScale === 'week'
              ? t.viewTexts.gantt.weekSuffix
              : t.viewTexts.gantt.monthSuffix}
          </span>
        </div>
      </div>

      <div class="gantt-scroll-viewport" @scroll="${this.handleViewportScroll}">
        <div class="gantt-canvas" style="--canvas-w: ${SIDEBAR_WIDTH + totalWidth}px;">
          <!-- Sticky Top Header -->
          <div class="gantt-header-row">
            <div class="sidebar-header-cell">
              <span>${t.grid.columns.title}</span>
            </div>
            <div class="timeline-header-cells" style="--track-w: ${totalWidth}px;">
              ${leftSpacerPx > 0
                ? html`<div class="virtual-col-spacer" style="--spacer-w: ${leftSpacerPx}px;"></div>`
                : ''}
              ${visibleCols.map(
                (col) => html`
                  <div
                    class="timeline-cell ${col.isWeekend ? 'is-weekend' : ''} ${col.isToday ? 'is-today' : ''}"
                    style="--col-w: ${col.widthPx}px;"
                  >
                    <span class="day-num">${col.labelTop}</span>
                    ${col.labelBottom ? html`<span class="day-name">${col.labelBottom}</span>` : ''}
                  </div>
                `
              )}
            </div>
          </div>

          <!-- 2D Virtualized Body -->
          <div class="gantt-body" style="--body-h: ${totalRowsHeight}px;">
            <!-- Shared Virtualized Column Gridlines Layer -->
            <div class="gantt-grid-bg-layer" style="--track-w: ${totalWidth}px;">
              ${leftSpacerPx > 0
                ? html`<div class="virtual-col-spacer" style="--spacer-w: ${leftSpacerPx}px;"></div>`
                : ''}
              ${visibleCols.map(
                (col) => html`
                  <div
                    class="grid-column-bg ${col.isWeekend ? 'is-weekend' : ''} ${col.isToday ? 'is-today' : ''}"
                    style="--col-w: ${col.widthPx}px;"
                  ></div>
                `
              )}
            </div>

            ${sprintBands.length > 0
              ? html`
                  <div class="gantt-sprint-bands-layer" style="--track-w: ${totalWidth}px;">
                    ${sprintBands.map(
                      (band) => html`
                        <div
                          class="gantt-sprint-band is-${band.status}"
                          style="--band-left: ${band.left}px; --band-w: ${band.width}px;"
                          title="${band.label}"
                        >
                          <span class="gantt-sprint-band-label">${band.label}</span>
                        </div>
                      `
                    )}
                  </div>
                `
              : ''}

            ${this.showDependencies && edges.length > 0
              ? html`
                  <svg
                    class="gantt-deps-svg"
                    width="${totalWidth}"
                    height="${totalRowsHeight}"
                    viewBox="0 0 ${totalWidth} ${totalRowsHeight}"
                  >
                    <defs>
                      <marker
                        id="gantt-arrow-ok"
                        viewBox="0 0 8 8"
                        refX="7"
                        refY="4"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto"
                      >
                        <path d="M 0 1 L 7 4 L 0 7 z" class="dep-arrowhead-ok"></path>
                      </marker>
                      <marker
                        id="gantt-arrow-conflict"
                        viewBox="0 0 8 8"
                        refX="7"
                        refY="4"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto"
                      >
                        <path d="M 0 1 L 7 4 L 0 7 z" class="dep-arrowhead-conflict"></path>
                      </marker>
                    </defs>
                    ${edges.map(
                      (edge) => svg`
                        <path
                          d="${edge.pathD}"
                          class="dep-path ${edge.conflict ? 'is-conflict' : ''}"
                          marker-end="${edge.conflict ? 'url(#gantt-arrow-conflict)' : 'url(#gantt-arrow-ok)'}"
                        >
                          <title>${edge.label}</title>
                        </path>
                      `
                    )}
                  </svg>
                `
              : ''}

            ${todayLeft >= 0
              ? html`<div class="today-marker-line" style="--today-left: ${todayLeft}px;"></div>`
              : ''}

            ${topSpacerPx > 0
              ? html`<div class="virtual-row-spacer" style="--spacer-h: ${topSpacerPx}px;"></div>`
              : ''}

            ${visibleItems.map((item) => {
              const barRight = item.barLeft + item.barWidth;
              const isBarVisible =
                barRight >= visWindowLeftPx - 120 && item.barLeft <= visWindowRightPx + 120;
              const hasConflict = conflictTaskIds.has(item.task.id);
              const isMilestone = Boolean(item.task.isMilestone);
              const depCount = item.task.dependencies?.length || 0;
              const milestoneCenter = item.barLeft + Math.min(24, item.barWidth / 2);

              return html`
                <div class="gantt-body-row">
                  <div class="sidebar-row" @click="${() => store.openEditTaskModal(item.task)}">
                    ${isMilestone
                      ? html`<span class="milestone-icon" title="${t.viewTexts.gantt.milestoneBadge}">${iconDiamond(12)}</span>`
                      : ''}
                    <span class="row-title" title="${item.task.title}">${item.task.title}</span>
                    ${hasConflict
                      ? html`<span class="row-conflict-dot" title="${t.viewTexts.gantt.conflictBadge}">${iconAlertTriangle(12)}</span>`
                      : depCount > 0
                      ? html`<span class="row-dep-badge" title="${t.viewTexts.gantt.dependenciesBadge(depCount)}">${depCount}</span>`
                      : ''}
                    <span class="row-key">${item.task.id}</span>
                  </div>

                  <div class="timeline-row-track" style="--track-w: ${totalWidth}px;">
                    ${isBarVisible
                      ? isMilestone
                        ? html`
                            <div
                              class="gantt-milestone ${hasConflict ? 'has-conflict' : ''}"
                              style="--bar-left: ${milestoneCenter}px; --bar-color: ${item.priorityColor};"
                              title="${t.viewTexts.gantt.milestoneBadge}: ${item.task.title} (${item.startDate})"
                              @pointerdown="${(e: PointerEvent) => this.startBarDrag(e, item.task, 'move')}"
                              @dblclick="${() => store.openEditTaskModal(item.task)}"
                            >
                              <div class="milestone-diamond"></div>
                              <span class="milestone-label">${item.task.title}</span>
                            </div>
                          `
                        : html`
                            <div
                              class="gantt-bar ${hasConflict ? 'has-conflict' : ''} ${this.dragPreview?.taskId === item.task.id ? 'is-dragging' : ''}"
                              style="--bar-left: ${item.barLeft}px; --bar-w: ${item.barWidth}px; --bar-color: ${item.priorityColor}; --fill-w: ${item.progressPct}%;"
                              title="${item.task.title} (${item.startDate} – ${item.dueDate})"
                              @pointerdown="${(e: PointerEvent) => this.startBarDrag(e, item.task, 'move')}"
                              @dblclick="${() => store.openEditTaskModal(item.task)}"
                            >
                              <div class="gantt-bar-fill"></div>
                              ${interactiveEditable &&
                              store.canInProject('tasks:task:edit', item.task.projectId, {
                                isOwner: store.isTaskOwner(item.task),
                              })
                                ? html`
                                    <div
                                      class="gantt-resize-handle is-left"
                                      @pointerdown="${(e: PointerEvent) => this.startBarDrag(e, item.task, 'resize-left')}"
                                    ></div>
                                  `
                                : ''}
                              <span class="bar-text">${item.task.title}</span>
                              ${interactiveEditable &&
                              store.canInProject('tasks:task:edit', item.task.projectId, {
                                isOwner: store.isTaskOwner(item.task),
                              })
                                ? html`
                                    <div
                                      class="gantt-resize-handle is-right"
                                      @pointerdown="${(e: PointerEvent) => this.startBarDrag(e, item.task, 'resize-right')}"
                                    ></div>
                                  `
                                : ''}
                            </div>
                          `
                      : ''}
                  </div>
                </div>
              `;
            })}
          </div>
        </div>
      </div>
    `;
  }

  private computeSprintBands(
    tasks: Task[],
    cols: TimelineColumn[],
    colOffsets: number[],
    totalWidth: number,
    t: ReturnType<typeof getTranslation>
  ): GanttSprintBand[] {
    if (this.datasetMode !== 'project' || Boolean(this.tasksData) || cols.length === 0) {
      return [];
    }

    const projects =
      store.selectedProjectId !== 'all'
        ? store.projects.filter((p) => p.id === store.selectedProjectId)
        : (() => {
            const taskProjIds = new Set(tasks.map((tk) => tk.projectId));
            return store
              .getAccessibleProjects()
              .filter((p) => taskProjIds.size === 0 || taskProjIds.has(p.id));
          })();

    const bands: GanttSprintBand[] = [];
    for (const proj of projects) {
      if (proj.sprintMode !== 'sprints') continue;
      if (!store.canInProject('tasks:sprint:view', proj.id)) continue;

      for (const sp of store.getProjectSprints(proj.id)) {
        const startPx = this.dateToPxBinary(parseUtcDateMs(sp.startDate), cols, colOffsets);
        const endPx = this.dateToPxBinary(parseUtcDateMs(sp.endDate) + DAY_MS, cols, colOffsets);
        if (endPx <= 0 || startPx >= totalWidth) continue;
        const left = Math.max(0, startPx);
        const right = Math.min(totalWidth, endPx);
        const width = right - left;
        if (width < 4) continue;
        bands.push({
          id: sp.id,
          left,
          width,
          status: sp.status,
          label: t.gantt.sprintBandLabel(proj.key, sp.number, sp.name),
        });
      }
    }
    return bands;
  }
}
