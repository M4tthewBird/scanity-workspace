export type Priority = 'P1' | 'P2' | 'P3';
export type PageKind = 'product' | 'industry' | 'job' | 'template';
export type ProductTrack = 'software' | 'hardware';
export type JobStage = 'poptavka' | 'nabidka' | 'realizace' | 'predano' | 'vyfakturovano';
export type IdeaStatus = 'new' | 'considering' | 'approved' | 'rejected' | 'done';
export type ProjectState = 'active' | 'waiting' | 'hot' | 'paused' | 'done';
export type SectionView = 'list' | 'board' | 'table' | 'timeline';
export type TaskStatus = 'todo' | 'doing' | 'waiting' | 'done';
export type CommentTarget = 'task' | 'job' | 'idea' | 'company' | 'contact' | 'milestone';

export interface Member {
  user_id: string;
  name: string;
  color: string | null;
}

export interface Page {
  id: string;
  kind: PageKind;
  title: string;
  icon: string | null;
  description: string | null;
  position: number;
  stage: JobStage | null;
  price: number | null;
  start_date: string | null;
  due_date: string | null;
  industry_id: string | null;
  company_id: string | null;
  contact_id: string | null;
  tags: string[];
  // Z migration-004.sql, bez ní chybí.
  status?: string;
  state?: ProjectState | null;
  pinned?: boolean;
  // Z migration-007.sql, bez ní chybí: vývoj produktu (Software / Hardware).
  track?: ProductTrack | null;
  /** Barva dlaždice (migration-010.sql); undefined = sloupec v databázi ještě není. */
  color?: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Section {
  id: string;
  page_id: string;
  title: string;
  position: number;
  // Z migration-005.sql, bez ní chybí.
  view?: SectionView;
}

export interface Task {
  id: string;
  page_id: string;
  section_id: string | null;
  milestone_id: string | null;
  text: string;
  done: boolean;
  priority: Priority | null;
  assignee: string | null;
  due: string | null;
  notes: string | null;
  tags: string[];
  position: number;
  // Z migration-005.sql, bez ní chybí.
  status?: TaskStatus | null;
  start?: string | null;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Company {
  id: string;
  name: string;
  industry_id: string | null;
  website: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Contact {
  id: string;
  name: string;
  company_id: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Idea {
  id: string;
  text: string;
  notes: string | null;
  status: IdeaStatus;
  product_id: string | null;
  tags: string[];
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Milestone {
  id: string;
  title: string;
  product_id: string | null;
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
  position: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface Comment {
  id: string;
  target_type: CommentTarget;
  target_id: string;
  body: string;
  system: boolean;
  author: string | null;
  created_at: string | null;
}

export interface Meeting {
  id: string;
  title: string;
  started_at: string;
  ended_at: string | null;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface MeetingNote {
  id: string;
  meeting_id: string;
  page_id: string | null;
  body: string;
  position: number;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

// Téma poznámek (karta) a jedna poznámka v něm, z migration-008.sql.
export interface Topic {
  id: string;
  title: string;
  position: number;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Note {
  id: string;
  topic_id: string;
  body: string;
  position: number;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

// Položka cenotvorby zakázky, z migration-009.sql. Cena může být rozpětí (amount až amount_to).
export type PriceUnit = '' | 'hour' | 'month';
export type PriceStatus = 'draft' | 'sent' | 'approved' | 'rejected';

export interface PriceItem {
  id: string;
  page_id: string;
  title: string;
  amount: number | null;
  amount_to: number | null;
  unit: PriceUnit;
  status: PriceStatus;
  notes: string;
  position: number;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

// Barva pozadí dlaždice (pages.color, migration-010.sql). Odstíny jsou v styles.css (--tile-*).
export const TILE_COLORS: { id: string; label: string }[] = [
  { id: '', label: 'Bez barvy' },
  { id: 'blue', label: 'Modrá' },
  { id: 'green', label: 'Zelená' },
  { id: 'yellow', label: 'Žlutá' },
  { id: 'orange', label: 'Oranžová' },
  { id: 'red', label: 'Červená' },
  { id: 'purple', label: 'Fialová' },
  { id: 'gray', label: 'Šedá' },
];

export const PRICE_UNITS: { id: PriceUnit; label: string; suffix: string }[] = [
  { id: '', label: 'Jednorázově', suffix: '' },
  { id: 'hour', label: 'Za hodinu', suffix: '/hod' },
  { id: 'month', label: 'Měsíčně', suffix: '/měs.' },
];

export const PRICE_STATUSES: { id: PriceStatus; label: string }[] = [
  { id: 'draft', label: 'Návrh' },
  { id: 'sent', label: 'Odesláno' },
  { id: 'approved', label: 'Schváleno' },
  { id: 'rejected', label: 'Zamítnuto' },
];

export interface TableRows {
  pages: Page;
  sections: Section;
  tasks: Task;
  companies: Company;
  contacts: Contact;
  ideas: Idea;
  milestones: Milestone;
  comments: Comment;
  meetings: Meeting;
  meeting_notes: MeetingNote;
  topics: Topic;
  notes: Note;
  price_items: PriceItem;
}

export type TableName = keyof TableRows;

export const TABLES: TableName[] = [
  'pages',
  'sections',
  'tasks',
  'companies',
  'contacts',
  'ideas',
  'milestones',
  'comments',
  'meetings',
  'meeting_notes',
  'topics',
  'notes',
  'price_items',
];

// Tabulky z novějších migrací: když v databázi ještě nejsou, appka běží dál bez nich.
export const OPTIONAL_TABLES: TableName[] = ['meetings', 'meeting_notes', 'topics', 'notes', 'price_items'];

export type WorkspaceData = { members: Member[] } & { [T in TableName]: TableRows[T][] };

export const JOB_STAGES: { id: JobStage; label: string }[] = [
  { id: 'poptavka', label: 'Poptávka' },
  { id: 'nabidka', label: 'Nabídka' },
  { id: 'realizace', label: 'Realizace' },
  { id: 'predano', label: 'Předáno' },
  { id: 'vyfakturovano', label: 'Vyfakturováno' },
];

export const PRODUCT_TRACKS: { id: ProductTrack; label: string }[] = [
  { id: 'software', label: 'Software' },
  { id: 'hardware', label: 'Hardware' },
];

export const PROJECT_STATES: { id: ProjectState; label: string }[] = [
  { id: 'active', label: 'Běží' },
  { id: 'waiting', label: 'Čekáme' },
  { id: 'hot', label: 'Hoří' },
  { id: 'paused', label: 'Pozastaveno' },
  { id: 'done', label: 'Hotovo' },
];

export const TASK_STATUSES: { id: TaskStatus; label: string }[] = [
  { id: 'todo', label: 'K udělání' },
  { id: 'doing', label: 'Rozpracováno' },
  { id: 'waiting', label: 'Čeká' },
  { id: 'done', label: 'Hotovo' },
];

// Hotovo řídí zaškrtávátko, stav jen rozlišuje otevřené úkoly.
export const taskStatus = (task: Task): TaskStatus =>
  task.done ? 'done' : task.status && task.status !== 'done' ? task.status : 'todo';

export const SECTION_VIEWS: { id: SectionView; label: string }[] = [
  { id: 'list', label: 'Seznam' },
  { id: 'board', label: 'Kanban' },
  { id: 'table', label: 'Tabulka' },
  { id: 'timeline', label: 'Timeline' },
];

export const IDEA_STATUSES: { id: IdeaStatus; label: string }[] = [
  { id: 'new', label: 'Nový' },
  { id: 'considering', label: 'Zvažujeme' },
  { id: 'approved', label: 'Schváleno' },
  { id: 'rejected', label: 'Zamítnuto' },
  { id: 'done', label: 'Hotovo' },
];
