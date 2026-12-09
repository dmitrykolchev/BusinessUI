export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type EmployeeStatus = 'active' | 'remote' | 'vacation' | 'onboarding';

/** Presence is a separate status (not an EmployeeStatus): the manual choice of the
   user, carried by `User.presence` and shown as the persona badge. */
export type PresenceStatus = 'available' | 'online' | 'away' | 'busy' | 'dnd' | 'ooo' | 'offline';

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: string;
  department?: string;
  companyId?: string;
  phone?: string;
  location?: string;
  status?: EmployeeStatus;
  /** Manual presence (the sidebar footer menu writes it); shown as the persona badge,
     independent from the employee status. */
  presence?: PresenceStatus;
  hireDate?: string;
  hourlyRate?: number;
  /** Individual weekly working hours norm (default 40h; e.g. 36, 32, 20 for part-time) */
  weeklyNormHours?: number;
  /** Working ISO weekdays (1=Mon .. 7=Sun); default [1, 2, 3, 4, 5] */
  workDays?: number[];
  /** Production calendar ID assigned to this employee (defaults to workspace calendar) */
  productionCalendarId?: string;
  /** Assigned Application Role IDs (RBAC) */
  appRoleIds?: string[];
}

export type ProductionDayKind = 'holiday' | 'shortened' | 'working_weekend';

export interface ProductionCalendarEntry {
  date: string; // YYYY-MM-DD
  kind: ProductionDayKind;
  title: string;
  name?: string;
  nameEn?: string;
  /** Hour delta relative to standard daily norm (e.g. -1 for shortened day) */
  hoursDelta?: number;
}

export interface ProductionCalendar {
  id: string;
  code?: string;
  name: string;
  nameEn?: string;
  region?: string;
  year?: number;
  workDays: number[];
  standardHoursPerDay?: number;
  standardDailyHours?: number;
  entries: ProductionCalendarEntry[];
  isSystem?: boolean;
}

export type AbsenceType =
  | 'vacation'
  | 'sick_leave'
  | 'day_off'
  | 'business_trip'
  | 'unpaid'
  | 'study';

export type AbsenceStatus = 'planned' | 'approved' | 'rejected' | 'cancelled';

export interface EmployeeAbsence {
  id: string;
  userId: string;
  type: AbsenceType;
  status: AbsenceStatus;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  /** Optional partial day absence hours (0 or undefined = full employee daily norm) */
  hoursPerDay?: number;
  /** Whether this absence reduces available project capacity (default true, false optional for business_trip) */
  reducesCapacity?: boolean;
  /** Optional deputy / substitute colleague */
  substituteUserId?: string;
  reason?: string;
  comment?: string;
  approvedBy?: string;
  approvedById?: string;
  createdAt: string;
  updatedAt?: string;
}

export type BankCurrency = 'RUB' | 'USD' | 'EUR' | 'CNY' | 'GBP' | 'KZT' | 'AED';

export interface BankRequisite {
  id: string;
  bankName: string;
  currency: BankCurrency;
  accountNumber: string;
  bik?: string;
  corrAccount?: string;
  swift?: string;
  iban?: string;
  bankAddress?: string;
  comment?: string;
  isDefault?: boolean;
}

export type CompanyStatus = 'active' | 'inactive';

export interface Company {
  id: string;
  name: string;
  legalName: string;
  inn: string;
  kpp?: string;
  industry: string;
  city: string;
  phone: string;
  email: string;
  website?: string;
  directorId?: string;
  status: CompanyStatus;
  description: string;
  bankAccounts?: BankRequisite[];
}

export type CounterpartyType = 'client' | 'vendor' | 'partner' | 'contractor';
export type CounterpartyStatus = 'active' | 'pending' | 'blocked';

export interface CounterpartyContact {
  id: string;
  fullName: string;
  position?: string;
  department?: string;
  phone?: string;
  additionalPhone?: string;
  email?: string;
  messenger?: string;
  birthDate?: string; // YYYY-MM-DD
  comment?: string;
  isPrimary?: boolean;
}

export interface Counterparty {
  id: string;
  name: string;
  legalName: string;
  type: CounterpartyType;
  inn: string;
  kpp?: string;
  city: string;
  contactPerson: string;
  phone: string;
  email: string;
  contacts?: CounterpartyContact[];
  status: CounterpartyStatus;
  rating: number;
  notes: string;
  bankAccounts?: BankRequisite[];
}

export type ContractStatus = 'draft' | 'on_approval' | 'active' | 'completed' | 'terminated';
export type ContractType = 'service' | 'supply' | 'license' | 'nda' | 'sla';
export interface Contract {
  id: string;
  number: string;
  title: string;
  type: ContractType;
  companyId: string;
  counterpartyId: string;
  projectId?: string;
  ownerId?: string;
  amount: number;
  currency: 'RUB' | 'USD' | 'EUR';
  startDate: string;
  endDate: string;
  status: ContractStatus;
  description: string;
}

export type ExchangeRateSource = 'cbr' | 'manual' | 'contract';

export interface ExchangeRateEntry {
  id: string;
  currency: BankCurrency | string;
  rateToRub: number;
  effectiveDate: string; // YYYY-MM-DD
  source?: ExchangeRateSource;
  note?: string;
  createdAt: string;
  updatedAt?: string;
}

export type ProjectRole = string;

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';

export interface ProjectMember {
  userId: string;
  role: ProjectRole;
  allocation: number;
  joinedAt: string;
}

export interface Project {
  id: string;
  name: string;
  key: string;
  description: string;
  color: string;
  dueDate: string;
  progress: number;
  status?: ProjectStatus;
  companyId?: string;
  counterpartyId?: string;
  budget?: number;
  members?: ProjectMember[];
  specDocumentId?: string;
  /** project type code (references DICT_PROJECT_TYPES directory, e.g. commercial, internal, rnd, support) */
  projectType?: string;
  /** accounting quantum in minutes (TIME_QUANTUM_OPTIONS); absent = inherit user setting */
  sprintMode?: SprintMode;
}

export type TaskDependencyType = 'FS' | 'SS' | 'FF';

export interface TaskDependency {
  predecessorId: string;
  type: TaskDependencyType;
}

export type SprintMode = 'none' | 'sprints';
export type SprintStatus = 'planning' | 'active' | 'closed';

/** Sprint data record (data layer only; the Gantt sprint bands read it via store.getProjectSprints) */
export interface Sprint {
  id: string;
  projectId: string;
  number: number;
  name: string;
  goal: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: SprintStatus;
  capacityHours?: number;
  committedHours?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string;
  createdById?: string;
  startDate: string; // YYYY-MM-DD
  dueDate: string;   // YYYY-MM-DD
  estimatedHours: number;
  loggedHours: number;
  tags: string[];
  subtasks: { id: string; title: string; completed: boolean }[];
  order: number;
  createdAt: string;
  updatedAt: string;
  isMilestone?: boolean;
  knowledgeArticleIds?: string[];
  /** AI-generated task description stored as markdown (applied from the AI panel) */
  aiDescription?: string;
  aiAnalyses?: AnalysisSummary[];
  aiClarifications?: TaskAiClarificationMessage[];
  /** task-to-task dependencies (Gantt link layer) */
  dependencies?: TaskDependency[];
}

export interface TaskAiContextRef {
  kind: 'knowledge' | 'document';
  id: string;
  title: string;
  reason?: string;
}

/**
 * One saved AI analysis summary. A task or requirement can accumulate many
 * summaries over time (different context, models, moments); every record keeps
 * its author, model and creation date. Newest entries are stored first.
 */
export interface AnalysisSummary {
  id: string;
  kind: 'task';
  authorId: string;
  model: string;
  createdAt: string;
  overview: string;
  effortAssessment?: string;
  risks: string[];
  recommendations: string[];
  /** Task analyses: suggested subtask titles */
  suggestedSubtasks?: string[];
  contextSources: TaskAiContextRef[];
}

export interface TaskAiClarificationMessage {
  id: string;
  role: 'user' | 'assistant';
  authorId?: string;
  content: string;
  createdAt: string;
  model?: string;
  contextSources?: TaskAiContextRef[];
}

export interface TaskAiAnalysis {
  overview: string;
  risks: string[];
  recommendations: string[];
  effortAssessment: string;
  suggestedSubtasks: string[];
  contextSources: TaskAiContextRef[];
  model?: string;
  updatedAt: string;
}

export type ThemeMode = 'dark' | 'light' | 'cyberpunk' | 'matrix' | 'barbie' | 'high-contrast';
export type DensityMode = 'comfortable' | 'compact';
export type AccentColor = 'indigo' | 'emerald' | 'cyan' | 'violet' | 'amber';
export type BackgroundPreset = 'default' | 'midnight' | 'obsidian' | 'nordic' | 'forest' | 'custom';
export type SupportedLang = 'ru' | 'en';
export type SidebarGroupMode = 'single' | 'multiple';

export interface ThemeBaseColors {
  bgCanvas: string;
  bgSurface: string;
  textPrimary: string;
  accentPrimary: string;
  borderSubtle: string;
}

export interface ProjectChatReaction {
  emoji: string;
  userIds: string[];
}

export interface ProjectChatChannel {
  id: string;
  projectId: string;
  slug: string;
  name: string;
  description?: string;
  isDefault?: boolean;
  archived?: boolean;
  archivedAt?: string;
  archivedById?: string;
  createdById: string;
  createdAt: string;
}

export interface ProjectChatMessage {
  id: string;
  projectId: string;
  channelId: string;
  senderId: string;
  text: string;
  replyToId?: string;
  taskRefId?: string;
  pinned?: boolean;
  reactions?: ProjectChatReaction[];
  createdAt: string;
  editedAt?: string;
}

export type ActiveView =
  | 'dashboard'
  | 'kanban'
  | 'grid'
  | 'calendar'
  | 'companies'
  | 'company-detail'
  | 'employees'
  | 'employee-detail'
  | 'counterparties'
  | 'counterparty-detail'
  | 'contacts'
  | 'contracts'
  | 'contract-detail'
  | 'directories'
  | 'reminders'
  | 'reminder-detail'
  | 'projects'
  | 'project-detail'
  | 'project-chat'
  | 'knowledge-base'
  | 'blog'
  | 'documents'
  | 'task-detail'
  | 'settings'
  | 'interface-settings'
  | 'profile-settings'
  | 'access-control'
  | 'storybook'
  | 'design-tokens'
  | 'material-icons';

export interface ActivityLogItem {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  action: 'create' | 'update' | 'delete' | 'status_change' | 'priority_change';
  targetType:
    | 'task'
    | 'project'
    | 'company'
    | 'employee'
    | 'counterparty'
    | 'contract'
    | 'calculation'
    | 'invoice'
    | 'payment'
    | 'directory'
    | 'reminder'
    | 'time_entry'
    | 'expense'
    | 'chat'
    | 'knowledge'
    | 'blog'
    | 'document'
    | 'requirement'
    | 'epic'
    | 'feature'
    | 'sprint'
    | 'absence'
    | 'production_calendar'
    | 'timesheet'
    | 'exchange_rate'
    | 'rbac'
    | 'settings';
  targetId?: string;
  targetTitle: string;
  details: string;
}

export type KnowledgeScope = 'project' | 'company' | 'general';

export type KnowledgeCategory =
  | 'architecture'
  | 'runbook'
  | 'onboarding'
  | 'postmortem'
  | 'playbook'
  | 'decision'
  | 'client_context';

export type KnowledgeArticleStatus = 'draft' | 'published' | 'verified' | 'archived';

export interface KnowledgeArticleRevision {
  id: string;
  editedById: string;
  editedAt: string;
  summary: string;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  summary: string;
  content: string;
  scope: KnowledgeScope;
  projectId?: string;
  companyId?: string;
  category: KnowledgeCategory;
  status: KnowledgeArticleStatus;
  tags: string[];
  authorId: string;
  reviewerId?: string;
  pinned?: boolean;
  helpfulUserIds: string[];
  linkedTaskIds?: string[];
  viewsCount: number;
  revisions: KnowledgeArticleRevision[];
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string;
}

export type DocumentScope =
  | 'general'
  | 'company'
  | 'project'
  | 'contract'
  | 'counterparty'
  | 'task';

export type DocumentCategory =
  | 'contract'
  | 'spec'
  | 'user_story'
  | 'feature_analysis'
  | 'meeting_notes'
  | 'design'
  | 'legal'
  | 'policy'
  | 'report'
  | 'other';

export type DocumentStatus = 'draft' | 'review' | 'approved' | 'archived';

export interface DocumentVersion {
  version: number;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  uploadedById: string;
  uploadedAt: string;
  notes: string;
}

export interface DocumentItem {
  id: string;
  title: string;
  fileName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  category: DocumentCategory;
  status: DocumentStatus;
  scope: DocumentScope;
  companyId?: string;
  projectId?: string;
  contractId?: string;
  counterpartyId?: string;
  taskId?: string;
  /** Origin of the document: customer letter, stakeholder interview, Confluence/Jira, etc. */
  source?: string;
  /** Business date of the document (YYYY-MM-DD), distinct from upload timestamp */
  documentDate?: string;
  description: string;
  tags: string[];
  version: number;
  uploadedById: string;
  dataUrl?: string;
  textContent?: string;
  versions: DocumentVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  timestamp: number;
  actionLabel?: string;
  targetType?: ActivityLogItem['targetType'];
  targetId?: string;
}

export interface AiUsageDay {
  date: string; // YYYY-MM-DD
  requests: number;
  tokens: number;
}

export interface AiBudgetConfig {
  dailyRequests: number; // 0 = unlimited
  dailyTokens: number; // 0 = unlimited
}

export interface UserCustomization {
  theme: ThemeMode;
  density: DensityMode;
  accentColor: AccentColor;
  backgroundPreset: BackgroundPreset;
  customBgColor: string;
  themeOverrides?: Partial<Record<ThemeMode, Partial<ThemeBaseColors>>>;
  language: SupportedLang;
  sidebarCollapsed: boolean;
  sidebarGroupMode: SidebarGroupMode;
  sidebarExpandedGroups: string[];
  defaultView: ActiveView;
  showActivityPanel: boolean;
  tablePageSize: number;
  cardGridPageSize: number;
  aiEndpoint: string;
  aiModel: string;
  aiBudget: AiBudgetConfig;
  timezone: string;
  defaultProjectId: string;
  /** user-level accounting quantum in minutes (TIME_QUANTUM_OPTIONS); used when tracking is not by project, and for projects without their own policy */
  /** user-level rounding mode */
  /** how logged time is rendered across the app */
  /** display mode of each view, recorded in the navigation history (#/<view>?mode=<mode>) */
  viewModes: Record<string, string>;
  /** per-view pinnable header state (true = pinned inline, false = collapsed hover/touch drawer) */
  pinnedHeaders?: Partial<Record<ActiveView, boolean>>;
  /** Default workspace production calendar ID (e.g. 'ru-2026') */
  productionCalendarId?: string;
  /** Default sprint duration in weeks for projects without an explicit setting (1, 2, or 4) */
  gridColumns: {
    id: boolean;
    title: boolean;
    status: boolean;
    priority: boolean;
    assignee: boolean;
    dates: boolean;
    progress: boolean;
    tags: boolean;
  };
}

// --- Master Reference Data & Classifiers ---
export type DirectoryGroupKey =
  | 'organization'
  | 'operations'
  | 'finance'
  | 'measurements'
  | 'contracts_geo'
  | 'custom';

export type DirectoryFieldType = 'text' | 'number' | 'boolean' | 'select';

export interface DirectoryFieldOption {
  value: string;
  labelKey?: string;
  customLabel?: string;
}

export interface DirectoryFieldDef {
  key: string;
  labelKey?: string;
  customLabel?: string;
  type: DirectoryFieldType;
  required?: boolean;
  mono?: boolean;
  align?: 'left' | 'right' | 'center';
  showInTable?: boolean;
  step?: number;
  min?: number;
  max?: number;
  options?: DirectoryFieldOption[];
  defaultValue?: string | number | boolean;
}

export interface DirectoryRecord {
  id: string;
  code: string;
  name: string;
  nameEn?: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
  isSystem?: boolean;
  extra?: Record<string, string | number | boolean>;
  createdAt: string;
  updatedAt: string;
}

export interface DirectoryDefinition {
  id: string;
  code: string;
  group: DirectoryGroupKey;
  schemaType: 'simple' | 'extended';
  catalogKey?: string;
  customName?: string;
  customDescription?: string;
  usedInKeys?: string[];
  fields: DirectoryFieldDef[];
  isSystem?: boolean;
  records: DirectoryRecord[];
  updatedAt: string;
}

// --- Hybrid Authentication & 2FA (TOTP) ---
export type AuthProviderId = 'local' | 'google' | 'microsoft' | 'facebook' | 'oidc_sso';

export interface AuthSession {
  userId: string;
  email: string;
  provider: AuthProviderId;
  tenantId?: string;
  twoFactorVerified: boolean;
  trustedDevice: boolean;
  rememberMe: boolean;
  authenticatedAt: string;
}

export interface AuthAccountCredential {
  userId: string;
  email: string;
  password: string;
  twoFactorEnabled: boolean;
  totpSecret: string;
  recoveryCodes: string[];
}

// --- Universal Entity-Linked Reminders ---
export type ReminderEntityType =
  | 'company'
  | 'counterparty'
  | 'contact'
  | 'contract'
  | 'employee'
  | 'project'
  | 'task'
  | 'document'
  | 'none';

export type ReminderStatus = 'active' | 'snoozed' | 'completed' | 'paused' | 'cancelled';
export type ReminderPriority = 'low' | 'medium' | 'high' | 'urgent';

export type Rfc5545Freq = 'MINUTELY' | 'HOURLY' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
export type Rfc5545Weekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';

export interface Rfc5545ByDay {
  day: Rfc5545Weekday;
  nth?: number; // positive (1..53) or negative (-53..-1), e.g. 1MO, -1FR
}

export type RecurrenceEndType = 'never' | 'until_date' | 'max_occurrences';

export interface ReminderRecurrence {
  templateCode: string; // references code in DICT_RECURRENCE_TEMPLATES directory
  enabled: boolean; // false = one-time, true = recurring RFC 5545 RRULE
  rrule: string; // Canonical RFC 5545 text line, e.g. "RRULE:FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13"
  freq?: Rfc5545Freq;
  interval: number;
  byDay?: Rfc5545ByDay[];
  byMonthDay?: number[]; // -31..-1, 1..31
  byMonth?: number[]; // 1..12
  bySetPos?: number[]; // -366..-1, 1..366
  byYearDay?: number[];
  byWeekNo?: number[];
  byHour?: number[];
  byMinute?: number[];
  wkst?: Rfc5545Weekday;
  skipWeekends?: boolean;
  endType: RecurrenceEndType;
  endDate?: string; // YYYY-MM-DD (also serialized as UNTIL)
  maxOccurrences?: number; // also serialized as COUNT
  occurrenceCount: number;
}

export type ReminderNotificationChannel =
  | 'in_app'
  | 'toast'
  | 'email'
  | 'push'
  | 'telegram'
  | 'webhook';

export type ReminderLeadUnit = 'at_time' | 'minutes' | 'hours' | 'days' | 'weeks';
export type ReminderRecipientMode = 'owner' | 'assignees' | 'custom_users';

export interface ReminderNotificationRule {
  id: string;
  channel: ReminderNotificationChannel;
  offsetValue: number;
  offsetUnit: ReminderLeadUnit;
  recipientMode: ReminderRecipientMode;
  recipientUserIds?: string[];
  customMessage?: string;
  enabled: boolean;
}

export interface ReminderNotificationConfig {
  rules: ReminderNotificationRule[];
  soundEnabled: boolean;
  requireAck: boolean;
  quietHoursRespect: boolean;
  repeatNagMinutes: number; // 0 = off, 15, 30, 60
  escalationUserId?: string;
}

export interface Reminder {
  id: string;
  title: string;
  description: string;
  entityType: ReminderEntityType;
  entityId?: string;
  dueAt: string; // YYYY-MM-DDTHH:mm
  snoozedUntil?: string;
  status: ReminderStatus;
  priority: ReminderPriority;
  ownerId: string;
  assigneeIds: string[];
  recurrence: ReminderRecurrence;
  notifications: ReminderNotificationConfig;
  tags: string[];
  attachmentIds?: string[];
  lastTriggeredAt?: string;
  // per-occurrence delivery bookkeeping: "<ruleId>|<dueAt>" keys fired by the scheduler
  triggeredKeys?: string[];
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type BlogCategory =
  | 'engineering'
  | 'product'
  | 'design'
  | 'culture'
  | 'release'
  | 'tutorial'
  | 'opinion';

export type BlogPostStatus = 'draft' | 'published' | 'archived';

export interface BlogComment {
  id: string;
  postId: string;
  authorId: string;
  text: string;
  createdAt: string;
  /** Message being answered (root of the dialogue stays the top-level comment; hierarchy is one level). */
  replyToId?: string;
  /** Optional quote of the source message; true when a reply was posted with the quote toggle on. */
  quote?: boolean;
}

export interface BlogPost {
  id: string;
  title: string;
  subtitle: string;
  content: string;
  authorId: string;
  category: BlogCategory;
  status: BlogPostStatus;
  tags: string[];
  projectId?: string;
  featured?: boolean;
  likedByUserIds: string[];
  bookmarkedByUserIds: string[];
  viewsCount: number;
  comments: BlogComment[];
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceBackupSummary {
  projects: number;
  tasks: number;
  companies: number;
  counterparties: number;
  employees: number;
  contracts: number;
  documents: number;
  directories: number;
  reminders: number;
  blogPosts: number;
  knowledgeArticles: number;
  chatChannels: number;
  chatMessages: number;
}

export interface WorkspaceBackupPayload {
  format: 'projectflow-backup';
  version: number;
  exportedAt: string;
  appVersion: string;
  data: {
    customization?: UserCustomization;
    tasks: Task[];
    projects: Project[];
    companies: Company[];
    employees: User[];
    counterparties: Counterparty[];
    contracts: Contract[];
    chatChannels: ProjectChatChannel[];
    chatMessages: ProjectChatMessage[];
    knowledgeArticles: KnowledgeArticle[];
    blogPosts: BlogPost[];
    documents: DocumentItem[];
    directories: DirectoryDefinition[];
    reminders: Reminder[];
    absences?: EmployeeAbsence[];
    productionCalendars?: ProductionCalendar[];
    exchangeRates?: ExchangeRateEntry[];
    rbacPolicy?: RbacPolicyState;
    activityLog?: ActivityLogItem[];
    aiUsage?: AiUsageDay[];
  };
}

export type WorkspaceBackupInspection =
  | {
      ok: true;
      exportedAt: string;
      version: number;
      summary: WorkspaceBackupSummary;
      totalRecords: number;
      payload: WorkspaceBackupPayload;
    }
  | {
      ok: false;
      errorCode: 'invalid_json' | 'invalid_schema' | 'unsupported_version';
    };

// --- RBAC Security Model (Domains, Nouns & Verbs — ASP.NET Core .NET 10/11 compatible) ---
export type RbacDomain =
  | 'workspace'
  | 'tasks'
  | 'time_expenses'
  | 'finance'
  | 'crm'
  | 'knowledge'
  | 'system';

export type RbacVerb =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'plan'
  | 'close'
  | 'approve'
  | 'manage'
  | 'export'
  | 'use_ai';

export type PermissionKey = string; // canonical "<domain>:<noun>:<verb>"

export type PermissionScopeSupport = 'global' | 'project' | 'both';
export type RecordOwnershipScope = 'any' | 'own';

export interface PermissionDefinition {
  key: PermissionKey;
  domain: RbacDomain;
  noun: string;
  verb: RbacVerb;
  scopeSupport: PermissionScopeSupport;
  supportsOwnership?: boolean;
  projectFinance?: boolean;
  aspNetPolicyName: string;
  aspNetConstant: string;
}

export interface ApplicationRole {
  id: string;
  code: string;
  name: string;
  nameEn?: string;
  description: string;
  descriptionEn?: string;
  isSystem?: boolean;
  isSystemAdmin?: boolean;
  /** If true, globalPermissions grant access across all projects even without membership */
  allProjectsScope: boolean;
  permissions: PermissionKey[];
  /** Per-permission ownership constraint: 'own' limits action to records owned by current user; omitted/'any' allows all accessible records */
  permissionScopes?: Record<PermissionKey, RecordOwnershipScope>;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectRolePolicy {
  id: string;
  /** Project type code from DICT_PROJECT_TYPES */
  projectType: string;
  /** Project role code from DICT_PROJECT_ROLES */
  projectRole: string;
  permissions: PermissionKey[];
  /** Per-permission ownership constraint within this project role */
  permissionScopes?: Record<PermissionKey, RecordOwnershipScope>;
  updatedAt: string;
}

export interface RbacPolicyState {
  schemaVersion: number;
  applicationRoles: ApplicationRole[];
  projectRolePolicies: ProjectRolePolicy[];
  updatedAt: string;
}

export interface AspNetProjectPermissionEntry {
  projectId: string;
  projectKey: string;
  projectType: string;
  roles: string[];
  permissions: string[];
  ownershipScopes?: Record<string, RecordOwnershipScope>;
}

export interface AspNetAuthPermissionsDto {
  schemaVersion: number;
  targetFramework: 'net10.0' | 'net11.0';
  userId: string;
  email: string;
  displayName: string;
  isSystemAdmin: boolean;
  allProjectsScope: boolean;
  appRoleCodes: string[];
  globalPermissions: string[];
  globalOwnershipScopes?: Record<string, RecordOwnershipScope>;
  projectRolesByProjectId: Record<string, string[]>;
  effectiveProjectPermissions: Record<string, AspNetProjectPermissionEntry>;
}

export type PermissionMatchReason =
  | 'system_admin'
  | 'app_role_global_scope'
  | 'app_role_member'
  | 'project_role'
  | 'own_record'
  | 'denied_not_owner'
  | 'denied';

export interface PermissionCheckTrace {
  permission: string;
  projectId?: string;
  projectType?: string;
  allowed: boolean;
  reason: PermissionMatchReason;
  grantedScope?: RecordOwnershipScope;
  ownerMatched?: boolean;
  matchedAppRoles: string[];
  matchedProjectRoles: string[];
}


