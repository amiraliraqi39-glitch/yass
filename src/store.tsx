import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type { SiteSettings, Writer, Publication, NewsItem, BoardMember, MagazineIssue, LibraryBook, ForumTopic, Submission, SubmissionTarget } from './types';
import { DEFAULT_SITE_SETTINGS } from './types';
import { findWriterByName } from './utils/writers';

// العضو الحالي الذي سجّل الدخول (أديب أو عضو هيئة)
export interface CurrentMember {
  id: string;
  name: string;
  role: 'writer' | 'board';
}

interface MemberContentInput {
  target: SubmissionTarget;
  title: string;
  author: string;
  category: string;
  coverImage: string;
  pdfUrl: string;
  audioUrl?: string;
  description: string;
  year: string;
}

export interface SavedReadingItem {
  type: 'publication' | 'library';
  id: string;
}

type ReadingListStatus = 'idle' | 'loading' | 'ready' | 'error';

function isSavedReadingItem(value: unknown): value is SavedReadingItem {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return (item.type === 'publication' || item.type === 'library')
    && typeof item.id === 'string'
    && /^[\w-]{1,100}$/.test(item.id);
}

function stripLocalMemberCredentials(state: AppState): AppState {
  const redact = <T extends Writer | BoardMember>(member: T): T => {
    const safe = { ...member, username: '', accessCode: '', hasAccessCode: false } as T & { accessCodeHash?: unknown };
    delete safe.accessCodeHash;
    return safe;
  };
  return {
    ...state,
    writers: state.writers.map(redact),
    board: state.board.map(redact),
    currentMember: null,
  };
}

// ====== البيانات الافتراضية ======
const DEFAULT_WRITERS: Writer[] = [
  { id: uuidv4(), name: 'حيدر جاسم المشكور', type: 'روائي', gender: 'male', bio: 'روائي عراقي من البصرة، له عدة أعمال روائية متميزة.', image: '', birthYear: '', username: '', accessCode: '' },
  { id: uuidv4(), name: 'أزهار السيلاوي', type: 'شاعر', gender: 'female', bio: 'شاعرة عراقية من البصرة، لها دواوين شعرية عديدة.', image: '', birthYear: '', username: '', accessCode: '' },
  { id: uuidv4(), name: 'داود الفريح', type: 'قاص', gender: 'male', bio: 'قاص عراقي من البصرة، متخصص في القصة القصيرة.', image: '', birthYear: '', username: '', accessCode: '' },
  { id: uuidv4(), name: 'حيدر الأسدي', type: 'شاعر', gender: 'male', bio: 'شاعر وباحث عراقي من البصرة، له اهتمامات في المسرح والإعلام.', image: '', birthYear: '', username: '', accessCode: '' },
  { id: uuidv4(), name: 'اسماعيل القريشي', type: 'شاعر', gender: 'male', bio: 'شاعر عراقي من البصرة، له عدة دواوين ومؤلفات فكرية.', image: '', birthYear: '', username: '', accessCode: '' },
];

function normalizeWriterGenders(writers: Writer[]): Writer[] {
  return writers.map(writer => {
    if (writer.gender === 'female' || writer.gender === 'male' || writer.gender === 'unspecified') return writer;
    const defaultWriter = DEFAULT_WRITERS.find(item => item.name === writer.name);
    return defaultWriter ? { ...writer, gender: defaultWriter.gender } : writer;
  });
}

const DEFAULT_PUBLICATIONS: Publication[] = [
  { id: uuidv4(), title: 'حلم الرب', authorName: 'حيدر جاسم المشكور', authorType: 'روائي', category: 'رواية', coverImage: '', pdfUrl: '', description: 'رواية تغوص في تفاصيل الحياة والوجود.', year: '2025' },
  { id: uuidv4(), title: 'سأعيد أمجادي مع امرأة أخرى', authorName: 'حيدر جاسم المشكور', authorType: 'روائي', category: 'رواية', coverImage: '', pdfUrl: '', description: 'رواية عن الحب والذكريات.', year: '2025' },
  { id: uuidv4(), title: 'مجنون متفق عليه', authorName: 'حيدر جاسم المشكور', authorType: 'روائي', category: 'رواية', coverImage: '', pdfUrl: '', description: 'عمل روائي مميز.', year: '2025' },
  { id: uuidv4(), title: 'عناق في قطر المحيط', authorName: 'أزهار السيلاوي', authorType: 'شاعر', category: 'شعر', coverImage: '', pdfUrl: '', description: 'ديوان شعري.', year: '2025' },
  { id: uuidv4(), title: 'ساعة مقتل الفئران', authorName: 'داود الفريح', authorType: 'قاص', category: 'قصة', coverImage: '', pdfUrl: '', description: 'مجموعة قصصية.', year: '2025' },
  { id: uuidv4(), title: 'الإعلام الاقتصادي', authorName: 'حيدر الأسدي', authorType: 'شاعر', category: 'بحث', coverImage: '', pdfUrl: '', description: 'دراسة في الإعلام الاقتصادي.', year: '2025' },
  { id: uuidv4(), title: 'إدارة الأزمات في الخطاب المسرحي العالمي', authorName: 'حيدر الأسدي', authorType: 'شاعر', category: 'مسرح', coverImage: '', pdfUrl: '', description: 'بحث في المسرح العالمي.', year: '2025' },
  { id: uuidv4(), title: 'البصرة أيقونة الجمال السرمدي', authorName: 'حيدر الأسدي', authorType: 'شاعر', category: 'شعر', coverImage: '', pdfUrl: '', description: 'ديوان عن جمال البصرة.', year: '2025' },
  { id: uuidv4(), title: 'أفلا يتفكرون', authorName: 'اسماعيل القريشي', authorType: 'شاعر', category: 'مقالة', coverImage: '', pdfUrl: '', description: 'مقالات فكرية.', year: '2025' },
  { id: uuidv4(), title: 'فيض من الشجون', authorName: 'اسماعيل القريشي', authorType: 'شاعر', category: 'شعر', coverImage: '', pdfUrl: '', description: 'ديوان شعري.', year: '2025' },
  { id: uuidv4(), title: 'أريج الزهر', authorName: 'اسماعيل القريشي', authorType: 'شاعر', category: 'شعر', coverImage: '', pdfUrl: '', description: 'ديوان شعري.', year: '2025' },
  { id: uuidv4(), title: 'لقاء على شفاه الحب', authorName: 'أزهار السيلاوي', authorType: 'شاعر', category: 'شعر', coverImage: '', pdfUrl: '', description: 'ديوان شعري.', year: '2025' },
  { id: uuidv4(), title: 'قبلة على جنح السراب', authorName: 'أزهار السيلاوي', authorType: 'شاعر', category: 'شعر', coverImage: '', pdfUrl: '', description: 'ديوان شعري.', year: '2025' },
  { id: uuidv4(), title: 'طقوس لأزمنة اسراب', authorName: 'أزهار السيلاوي', authorType: 'شاعر', category: 'شعر', coverImage: '', pdfUrl: '', description: 'ديوان شعري.', year: '2025' },
];

const DEFAULT_NEWS: NewsItem[] = [
  { id: uuidv4(), title: 'أمسية شعرية كبرى في مقر الاتحاد', content: 'أقام اتحاد الكتاب والأدباء في البصرة أمسية شعرية حضرها نخبة من الشعراء والمثقفين.', date: '2026-01-15', image: '' },
  { id: uuidv4(), title: 'صدور إصدار روائي جديد', content: 'صدر عن الاتحاد إصدار روائي جديد لمهدي علي ازبين يغوص في تفاصيل الحياة.', date: '2026-01-10', image: '' },
  { id: uuidv4(), title: 'تكريم الأدباء المبدعين', content: 'كرّم الاتحاد مجموعة من الأدباء المبدعين تقديراً لعطائهم الأدبي.', date: '2026-01-05', image: '' },
];

const DEFAULT_BOARD: BoardMember[] = [
  { id: uuidv4(), name: 'رئيس الاتحاد', position: 'رئيس الاتحاد', bio: 'رئيس اتحاد الكتاب والأدباء في البصرة.', image: '', username: '', accessCode: '' },
  { id: uuidv4(), name: 'نائب الرئيس', position: 'نائب رئيس الاتحاد', bio: 'نائب رئيس الاتحاد.', image: '', username: '', accessCode: '' },
  { id: uuidv4(), name: 'الأمين العام', position: 'الأمين العام', bio: 'الأمين العام للاتحاد.', image: '', username: '', accessCode: '' },
  { id: uuidv4(), name: 'أمين الصندوق', position: 'أمين الصندوق', bio: 'المسؤول المالي للاتحاد.', image: '', username: '', accessCode: '' },
];

const DEFAULT_MAGAZINE: MagazineIssue[] = [
  { id: uuidv4(), title: 'مجلة الاتحاد - العدد الأول', issueNumber: '1', date: '2026-01-01', coverImage: '', pdfUrl: '', description: 'العدد الافتتاحي لمجلة اتحاد الأدباء والكتاب في البصرة، يضم نخبة من المقالات والقصائد والدراسات النقدية.' },
  { id: uuidv4(), title: 'مجلة الاتحاد - العدد الثاني', issueNumber: '2', date: '2026-04-01', coverImage: '', pdfUrl: '', description: 'ملف خاص عن الشعر البصري المعاصر، مع حوارات وقراءات نقدية لأبرز الإصدارات.' },
  { id: uuidv4(), title: 'مجلة الاتحاد - العدد الثالث', issueNumber: '3', date: '2026-07-01', coverImage: '', pdfUrl: '', description: 'ملف عن الرواية العراقية، ونصوص إبداعية مختارة من أعضاء الاتحاد.' },
];

const DEFAULT_LIBRARY: LibraryBook[] = [
  { id: uuidv4(), title: 'حلم الرب', author: 'حيدر جاسم المشكور', category: 'رواية', coverImage: '', pdfUrl: '', description: 'رواية تغوص في تفاصيل الحياة والوجود.', year: '2025' },
  { id: uuidv4(), title: 'عناق في قطر المحيط', author: 'أزهار السيلاوي', category: 'شعر', coverImage: '', pdfUrl: '', description: 'ديوان شعري.', year: '2025' },
  { id: uuidv4(), title: 'ساعة مقتل الفئران', author: 'داود الفريح', category: 'قصة', coverImage: '', pdfUrl: '', description: 'مجموعة قصصية.', year: '2025' },
  { id: uuidv4(), title: 'البصرة أيقونة الجمال السرمدي', author: 'حيدر الأسدي', category: 'شعر', coverImage: '', pdfUrl: '', description: 'ديوان عن جمال البصرة.', year: '2025' },
  { id: uuidv4(), title: 'فيض من الشجون', author: 'اسماعيل القريشي', category: 'شعر', coverImage: '', pdfUrl: '', description: 'ديوان شعري.', year: '2025' },
];

const DEFAULT_FORUMS: ForumTopic[] = [
  { id: uuidv4(), title: 'أمسية شعرية: ما رأيكم بقصائد العدد الجديد؟', author: 'إدارة المنتدى', category: 'الشعر', content: 'نفتح باب النقاش حول القصائد المنشورة في العدد الأخير من مجلة الاتحاد، شاركونا آراءكم.', date: '2026-01-12', replies: 8 },
  { id: uuidv4(), title: 'نقاش حول مستقبل الرواية في البصرة', author: 'عضو الاتحاد', category: 'القصة والرواية', content: 'دعوة لمناقشة واقع ومستقبل الرواية البصرية والتحديات التي تواجه الروائيين.', date: '2026-01-08', replies: 15 },
  { id: uuidv4(), title: 'قراءة نقدية في ديوان (عناق في قطر المحيط)', author: 'ناقد أدبي', category: 'النقد الأدبي', content: 'قراءة تحليلية في أحدث إصدارات الشاعرة أزهار السيلاوي.', date: '2026-01-05', replies: 6 },
  { id: uuidv4(), title: 'ترحيب بالأعضاء الجدد في الاتحاد', author: 'إدارة المنتدى', category: 'عام', content: 'نرحب بجميع الأعضاء الجدد، عرفونا بأنفسكم واهتماماتكم الأدبية.', date: '2026-01-02', replies: 22 },
];

interface AppState {
  siteSettings: SiteSettings;
  writers: Writer[];
  publications: Publication[];
  news: NewsItem[];
  board: BoardMember[];
  magazine: MagazineIssue[];
  library: LibraryBook[];
  forums: ForumTopic[];
  submissions: Submission[];
  currentMember: CurrentMember | null;
  isAdmin: boolean;
}

export interface ImportResult {
  success: boolean;
  error?: string;
}

export interface AdminLoginResult {
  authenticated: boolean;
  mfaRequired?: boolean;
  mfaSetupRequired?: boolean;
  mfaSetupComplete?: boolean;
  setupSecret?: string;
  recoveryCodes?: string[];
  auditWarning?: boolean;
  error?: string;
}

type PersistedState = Pick<AppState,
  'siteSettings' | 'writers' | 'publications' | 'news' | 'board' | 'magazine' | 'library' | 'forums' | 'submissions'
>;

function persistedState(state: AppState): PersistedState {
  const { siteSettings, writers, publications, news, board, magazine, library, forums, submissions } = state;
  return { siteSettings, writers, publications, news, board, magazine, library, forums, submissions };
}

function persistedStateView(state: PersistedState): PersistedState {
  const memberView = <T extends { id: string; username: string; accessCode: string; hasAccessCode?: boolean }>(member: T): T => {
    const view = {
      ...member,
      username: member.username ?? '',
      accessCode: '',
      hasAccessCode: Boolean(member.hasAccessCode || member.accessCode),
    } as T & { accessCodeHash?: unknown };
    delete view.accessCodeHash;
    return view;
  };
  return {
    ...state,
    writers: state.writers.map(member => memberView(member)),
    board: state.board.map(member => memberView(member)),
  };
}

function hasPendingCredentialInput(state: PersistedState, saved: Map<string, string>): boolean {
  const members = [...state.writers, ...state.board];
  return members.some(member => member.accessCode.trim() !== ''
    && saved.get(member.id) !== member.accessCode);
}

function rememberCredentialInputs(state: PersistedState, saved: Map<string, string>): void {
  for (const member of [...state.writers, ...state.board]) {
    if (member.accessCode.trim()) saved.set(member.id, member.accessCode);
  }
}

function isPersistedState(value: unknown): value is PersistedState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const data = value as Record<string, unknown>;
  return Boolean(data.siteSettings && typeof data.siteSettings === 'object' && !Array.isArray(data.siteSettings))
    && ['writers', 'publications', 'news', 'board', 'magazine', 'library', 'forums', 'submissions']
      .every(key => Array.isArray(data[key]));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isStringRecord(
  value: unknown,
  required: string[],
  optional: string[] = [],
  numbers: string[] = [],
  enums: Record<string, string[]> = {},
  booleans: string[] = [],
): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const allowed = new Set([...required, ...optional, ...numbers, ...Object.keys(enums), ...booleans]);
  if (Object.keys(value).some(key => !allowed.has(key))) return false;
  if (!required.every(key => typeof value[key] === 'string' && value[key].length <= 1_500_000)) return false;
  if (!optional.every(key => value[key] === undefined
    || (typeof value[key] === 'string' && value[key].length <= 1_500_000))) return false;
  if (!numbers.every(key => typeof value[key] === 'number' && Number.isFinite(value[key]))) return false;
  if (!booleans.every(key => typeof value[key] === 'boolean')) return false;
  return Object.entries(enums).every(([key, choices]) =>
    typeof value[key] === 'string' && choices.includes(value[key] as string));
}

function isUniqueRecordList(
  value: unknown,
  required: string[],
  optional: string[] = [],
  numbers: string[] = [],
  enums: Record<string, string[]> = {},
  booleans: string[] = [],
): value is Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length > 500) return false;
  const ids = new Set<string>();
  return value.every(item => {
    if (!isStringRecord(item, ['id', ...required], optional, numbers, enums, booleans)) return false;
    const id = item.id as string;
    if (!id.trim() || ids.has(id)) return false;
    ids.add(id);
    return true;
  });
}

function isValidBackup(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const collectionNames = ['writers', 'publications', 'news', 'board', 'magazine', 'library', 'forums', 'submissions'];
  const allowed = new Set(['schemaVersion', 'siteSettings', ...collectionNames]);
  if (Object.keys(value).some(key => !allowed.has(key))
    || (value.schemaVersion !== undefined && value.schemaVersion !== 1)
    || !isRecord(value.siteSettings)
    || !Object.keys(value.siteSettings).every(key => key in DEFAULT_SITE_SETTINGS)) return false;

  for (const [key, defaultValue] of Object.entries(DEFAULT_SITE_SETTINGS)) {
    const setting = value.siteSettings[key];
    if (setting === undefined) continue;
    if (key === 'social') {
      if (!Array.isArray(setting) || setting.length > 50 || !setting.every(item =>
        isRecord(item)
        && Object.keys(item).every(field => ['id', 'platform', 'url', 'enabled'].includes(field))
        && ['id', 'platform', 'url'].every(field => typeof item[field] === 'string')
        && typeof item.enabled === 'boolean')) return false;
    } else if (typeof setting !== typeof defaultValue
      || (typeof setting === 'string' && setting.length > 1_500_000)
      || (typeof setting === 'number' && !Number.isFinite(setting))) return false;
  }

  const lists: Array<[string, string[], string[], string[], Record<string, string[]>, string[]]> = [
    ['writers', ['name', 'type', 'bio', 'image', 'birthYear'], ['username', 'accessCode', 'gender'], [], { gender: ['male', 'female', 'unspecified'] }, []],
    ['board', ['name', 'position', 'bio', 'image'], ['username', 'accessCode'], [], {}, []],
    ['publications', ['title', 'authorName', 'authorType', 'category', 'coverImage', 'pdfUrl', 'description', 'year'], [], [], {}, []],
    ['news', ['title', 'content', 'date', 'image'], ['eventDate', 'location', 'registrationDeadline', 'fileUrl'], [], {
      kind: ['news', 'event', 'contest'],
    }, ['registrationOpen']],
    ['magazine', ['title', 'issueNumber', 'date', 'coverImage', 'pdfUrl', 'description'], [], [], {}, []],
    ['library', ['title', 'author', 'category', 'coverImage', 'pdfUrl', 'description', 'year'], ['audioUrl', 'narrator'], [], {}, []],
    ['forums', ['title', 'author', 'category', 'content', 'date'], ['image', 'fileUrl'], ['replies'], {}, []],
    ['submissions', ['submitterId', 'submitterName', 'title', 'author', 'category', 'coverImage', 'pdfUrl', 'description', 'year', 'date', 'adminNote'], ['audioUrl'], [], {
      submitterRole: ['writer', 'board'],
      target: ['publications', 'library', 'magazine'],
      status: ['pending', 'approved', 'rejected'],
    }, []],
  ];

  if (!collectionNames.every(name => Array.isArray(value[name]))) return false;
  for (const [name, required, optional, numbers, enums, booleans] of lists) {
    if (!isUniqueRecordList(value[name], required, optional, numbers, enums, booleans)) return false;
  }

  const memberIds = new Set<string>();
  const usernames = new Set<string>();
  for (const key of ['writers', 'board']) {
    for (const member of value[key] as Record<string, unknown>[]) {
      const id = member.id as string;
      if (memberIds.has(id)) return false;
      memberIds.add(id);
      if (typeof member.username === 'string') {
        if (member.username.length > 64) return false;
        const username = member.username.trim().toLowerCase();
        if (username && usernames.has(username)) return false;
        if (username) usernames.add(username);
      }
      if (typeof member.accessCode === 'string' && member.accessCode.length > 128) return false;
    }
  }
  return true;
}

function mergeSubmissions(base: Submission[], local: Submission[], remote: Submission[]): Submission[] {
  const baseById = new Map(base.map(item => [item.id, item]));
  const localById = new Map(local.map(item => [item.id, item]));
  const remoteById = new Map(remote.map(item => [item.id, item]));
  const same = (left: Submission, right: Submission) => JSON.stringify(left) === JSON.stringify(right);

  const merged = remote.flatMap(item => {
    const previous = baseById.get(item.id);
    const localItem = localById.get(item.id);
    if (!previous) return [item];
    if (!localItem) return same(item, previous) ? [] : [item];
    if (same(localItem, previous)) return [item];
    if (same(item, previous)) return [localItem];
    return [item];
  });

  for (const item of local) {
    if (!baseById.has(item.id) && !remoteById.has(item.id)) merged.push(item);
  }
  return merged;
}

export type SyncStatus = 'loading' | 'saved' | 'saving' | 'error' | 'local';

interface AppContextType {
  state: AppState;
  hydrated: boolean;
  syncStatus: SyncStatus;
  syncMessage: string;
  savedReadingItems: SavedReadingItem[];
  readingListStatus: ReadingListStatus;
  toggleSavedReadingItem: (item: SavedReadingItem) => Promise<void>;
  retrySync: () => Promise<void>;
  updateSiteSettings: (s: SiteSettings) => void;
  // Writers
  addWriter: () => void;
  updateWriter: (id: string, data: Partial<Writer>) => void;
  deleteWriter: (id: string) => void;
  // Publications
  addPublication: () => void;
  updatePublication: (id: string, data: Partial<Publication>) => void;
  deletePublication: (id: string) => void;
  // News
  addNews: () => void;
  updateNews: (id: string, data: Partial<NewsItem>) => void;
  deleteNews: (id: string) => void;
  // Board
  addBoardMember: () => void;
  updateBoardMember: (id: string, data: Partial<BoardMember>) => void;
  deleteBoardMember: (id: string) => void;
  // Magazine
  addMagazine: () => void;
  updateMagazine: (id: string, data: Partial<MagazineIssue>) => void;
  deleteMagazine: (id: string) => void;
  // Library
  addLibraryBook: () => void;
  updateLibraryBook: (id: string, data: Partial<LibraryBook>) => void;
  deleteLibraryBook: (id: string) => void;
  // Forums
  addForumTopic: () => void;
  updateForumTopic: (id: string, data: Partial<ForumTopic>) => void;
  deleteForumTopic: (id: string) => void;
  // Member auth + submissions
  memberLogin: (username: string, accessCode: string) => Promise<boolean>;
  memberLogout: () => Promise<void>;
  submitContent: (data: MemberContentInput) => Promise<void>;
  updateOwnSubmission: (id: string, data: MemberContentInput) => Promise<void>;
  deleteOwnSubmission: (id: string) => Promise<void>;
  approveSubmission: (id: string) => void;
  rejectSubmission: (id: string, note: string) => void;
  deleteSubmission: (id: string) => void;
  // Auth + tools
  toggleAdmin: () => Promise<boolean>;
  login: (username: string, password: string, mfaCode?: string) => Promise<AdminLoginResult>;
  changeAdminPassword: (currentPassword: string, newPassword: string) => Promise<{ auditWarning?: boolean }>;
  exportData: () => string;
  importData: (json: string) => ImportResult;
  resetAll: () => void;
}

const AppContext = createContext<AppContextType | null>(null);

const STORAGE_KEY = 'basra-writers-union-v2';

function defaultState(): AppState {
  return {
    siteSettings: { ...DEFAULT_SITE_SETTINGS },
    writers: DEFAULT_WRITERS,
    publications: DEFAULT_PUBLICATIONS,
    news: DEFAULT_NEWS,
    board: DEFAULT_BOARD,
    magazine: DEFAULT_MAGAZINE,
    library: DEFAULT_LIBRARY,
    forums: DEFAULT_FORUMS,
    submissions: [],
    currentMember: null,
    isAdmin: false,
  };
}

function generateAccessCode(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
}

const LEGACY_NAME = 'اتحاد الكتاب والادباء في البصرة';
const NEW_NAME = 'اتحاد الادباء والكتاب في البصرة';
type SitePalette = Pick<SiteSettings,
  'navColor' | 'primaryColor' | 'tealColor' | 'accentColor' | 'bgColor'
  | 'navButtonColor' | 'navButtonColor2' | 'textColor' | 'cardBgColor'
>;
const PALETTE_MIGRATIONS: SitePalette[] = [{
  navColor: '#586773',
  primaryColor: '#936352',
  tealColor: '#5f7568',
  accentColor: '#965b63',
  bgColor: '#f5f3ee',
  navButtonColor: '#8d6c5f',
  navButtonColor2: '#6b5a53',
  textColor: '#3f4544',
  cardBgColor: '#fffefa',
}, {
  navColor: '#14234f',
  primaryColor: '#2b9fd4',
  tealColor: '#1ba5c4',
  accentColor: '#b91c1c',
  bgColor: '#f4f6f9',
  navButtonColor: '#a87332',
  navButtonColor2: '#6d4518',
  textColor: '#1e293b',
  cardBgColor: '#ffffff',
}, {
  navColor: '#312b32',
  primaryColor: '#a45c46',
  tealColor: '#69745f',
  accentColor: '#854b58',
  bgColor: '#f4f0e8',
  navButtonColor: '#8d5145',
  navButtonColor2: '#5a3936',
  textColor: '#302a28',
  cardBgColor: '#fffcf6',
}];

function migrateLegacyPalette(settings: SiteSettings): SiteSettings {
  const migrated = { ...settings };
  for (const palette of PALETTE_MIGRATIONS) {
    for (const key of Object.keys(palette) as (keyof SitePalette)[]) {
      if (migrated[key] === palette[key]) {
        migrated[key] = DEFAULT_SITE_SETTINGS[key];
      }
    }
  }
  return migrated;
}

function migrateLegacySiteSettings(settings: SiteSettings): SiteSettings {
  const migrated = migrateLegacyPalette(settings);
  return migrated.bgImage === '/images/bg-heritage.jpg'
    ? { ...migrated, bgImage: DEFAULT_SITE_SETTINGS.bgImage }
    : migrated;
}

function loadState(): AppState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      delete parsed.adminPassword;
      delete parsed.isAdmin;
      const merged = {
        ...defaultState(),
        ...parsed,
        writers: normalizeWriterGenders(Array.isArray(parsed.writers) ? parsed.writers : DEFAULT_WRITERS),
        siteSettings: migrateLegacySiteSettings({ ...DEFAULT_SITE_SETTINGS, ...parsed.siteSettings }),
        isAdmin: false,
      };
      // ترحيل الاسم القديم إلى الاسم الجديد
      const ss = merged.siteSettings;
      if (ss.siteName === LEGACY_NAME) ss.siteName = NEW_NAME;
      if (ss.footerText === `جميع الحقوق محفوظة © 2026 ${LEGACY_NAME}`) ss.footerText = `جميع الحقوق محفوظة © 2026 ${NEW_NAME}`;
      if (ss.siteDescription === `الموقع الرسمي ل${LEGACY_NAME} - منصة الأدباء والكتاب والمثقفين`) ss.siteDescription = `الموقع الرسمي ل${NEW_NAME} - منصة الأدباء والكتاب والمثقفين`;
      const safeState = stripLocalMemberCredentials(merged);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...safeState, isAdmin: false }));
      } catch (error) {
        console.error('Could not remove legacy credentials from the local site backup.', error);
      }
      return safeState;
    }
  } catch (error) {
    console.error('Could not read the local site backup.', error);
  }
  return defaultState();
}

function saveState(state: AppState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...stripLocalMemberCredentials(state), isAdmin: false }));
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(loadState);
  const [savedReadingItems, setSavedReadingItems] = useState<SavedReadingItem[]>([]);
  const [readingListStatus, setReadingListStatus] = useState<ReadingListStatus>('idle');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('loading');
  const [syncMessage, setSyncMessage] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [remoteAvailable, setRemoteAvailable] = useState(false);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const remoteEtag = useRef<string | null>(null);
  const lastSyncedState = useRef<PersistedState | null>(null);
  const savedCredentialInputs = useRef(new Map<string, string>());
  const savedReadingItemsRef = useRef(savedReadingItems);
  const readingListSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const currentMemberIdRef = useRef(state.currentMember?.id ?? null);
  const currentState = useRef(state);
  const currentSyncStatus = useRef(syncStatus);
  savedReadingItemsRef.current = savedReadingItems;
  currentMemberIdRef.current = state.currentMember?.id ?? null;
  currentState.current = state;
  currentSyncStatus.current = syncStatus;

  const enqueueSave = useCallback((snapshot: AppState) => {
    const save = async () => {
      let payload = persistedState(snapshot);
      const payloadView = persistedStateView(payload);
      if (lastSyncedState.current
        && JSON.stringify(payloadView) === JSON.stringify(lastSyncedState.current)
        && !hasPendingCredentialInput(payload, savedCredentialInputs.current)) {
        setSyncStatus('saved');
        setSyncMessage('');
        return;
      }

      const send = async (data: PersistedState) => fetch('/.netlify/functions/site-data', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(remoteEtag.current
            ? { 'If-Match': remoteEtag.current }
            : { 'If-None-Match': '*' }),
        },
        body: JSON.stringify(data),
      });

      setSyncStatus('saving');
      setSyncMessage('');
      let response = await send(payload);

      if (response.status === 409) {
        const latestResponse = await fetch('/.netlify/functions/site-data');
        const latest = latestResponse.ok
          ? await latestResponse.json().catch(() => null)
          : null;
        const latestEtag = latestResponse.headers.get('ETag');
        const baseline = lastSyncedState.current;
        if (!isPersistedState(latest) || !latestEtag || !baseline) {
          throw new Error('تغيرت بيانات الموقع بالتزامن. أعد تحميل الصفحة قبل متابعة التعديل.');
        }

        const baselineWithoutSubmissions = { ...baseline, submissions: [] };
        const latestWithoutSubmissions = { ...latest, submissions: [] };
        if (JSON.stringify(baselineWithoutSubmissions) !== JSON.stringify(latestWithoutSubmissions)) {
          throw new Error('تغير محتوى الموقع من جلسة أخرى. لم تُستبدل البيانات؛ أعد تحميل الصفحة وراجع تعديلاتك.');
        }

        payload = {
          ...payload,
          submissions: mergeSubmissions(baseline.submissions, payload.submissions, latest.submissions),
        };
        remoteEtag.current = latestEtag;
        lastSyncedState.current = latest;
        setState(previous => ({ ...previous, submissions: payload.submissions }));
        response = await send(payload);
      }

      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error ?? `تعذر حفظ التغييرات (${response.status}).`);
      }
      remoteEtag.current = response.headers.get('ETag') ?? remoteEtag.current;
      lastSyncedState.current = persistedStateView(payload);
      rememberCredentialInputs(payload, savedCredentialInputs.current);
      const warnings = [
        result?.cleanupWarning
          ? 'بقيت ملفات قديمة أو تعذر تنظيف بعضها؛ استخدم أداة تنظيف الوسائط.'
          : '',
        result?.auditWarning ? 'تعذر تسجيل عملية الحفظ في سجل الإدارة.' : '',
      ].filter(Boolean);
      setSyncMessage(warnings.join(' '));
      setSyncStatus('saved');
    };

    const operation = saveQueue.current.then(save, save);
    saveQueue.current = operation.then(() => undefined, () => undefined);
    return operation.catch(error => {
      console.error('Could not sync site changes with Netlify.', error);
      setSyncStatus('error');
      setSyncMessage(error instanceof Error ? error.message : 'تعذر حفظ التغييرات على الموقع.');
      throw error;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadSharedState = async () => {
      try {
        const response = await fetch('/.netlify/functions/site-data');
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.error ?? `تعذر تحميل بيانات الموقع (${response.status}).`);
        }
        remoteEtag.current = response.headers.get('ETag');

        const sharedState = await response.json() as Partial<AppState> | null;
        if (cancelled) return;
        setRemoteAvailable(true);
        if (isPersistedState(sharedState)) lastSyncedState.current = persistedStateView(sharedState);
        if (sharedState) {
          setState(previous => ({
            ...previous,
            ...sharedState,
            writers: Array.isArray(sharedState.writers)
              ? normalizeWriterGenders(sharedState.writers)
              : previous.writers,
            ...(sharedState.siteSettings
              ? { siteSettings: migrateLegacySiteSettings({ ...DEFAULT_SITE_SETTINGS, ...sharedState.siteSettings }) }
              : {}),
            currentMember: previous.currentMember,
            isAdmin: false,
          }));
        }

        const authResponse = await fetch('/.netlify/functions/admin-auth');
        if (!cancelled) {
          setState(previous => ({ ...previous, isAdmin: authResponse.ok }));
          setSyncStatus('saved');
        }
        if (!authResponse.ok) {
          try {
            const memberResponse = await fetch('/.netlify/functions/member-auth');
            if (!cancelled && memberResponse.ok) {
              const result = await memberResponse.json();
              if (result?.member && Array.isArray(result.submissions)) {
                setState(previous => ({
                  ...previous,
                  currentMember: result.member as CurrentMember,
                  submissions: result.submissions as Submission[],
                }));
              }
            }
          } catch (error) {
            console.error('Could not restore the member session.', error);
          }
        }
      } catch (error) {
        if (!cancelled) {
          const localDevelopment = window.location.hostname === 'localhost'
            || window.location.hostname === '127.0.0.1';
          setSyncStatus(localDevelopment ? 'local' : 'error');
          setSyncMessage(error instanceof Error ? error.message : 'تعذر الاتصال بخدمة حفظ الموقع.');
        }
      } finally {
        if (!cancelled) setHydrated(true);
      }
    };

    void loadSharedState();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!hydrated || remoteAvailable) return;
    try {
      saveState(state);
    } catch (error) {
      console.error('Could not save the local site backup.', error);
      setSyncStatus('error');
      setSyncMessage('تعذر حفظ نسخة محلية من البيانات في هذا المتصفح.');
    }
  }, [hydrated, remoteAvailable, state]);

  useEffect(() => {
    if (!hydrated || !remoteAvailable || !state.isAdmin) return;
    const timer = window.setTimeout(async () => {
      try {
        await enqueueSave(state);
      } catch {
        return;
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [enqueueSave, hydrated, remoteAvailable, state]);

  useEffect(() => {
    if (!hydrated || !remoteAvailable) return;
    let cancelled = false;

    const refreshSharedState = async () => {
      if (document.visibilityState === 'hidden') return;
      const current = currentState.current;
      if (current.isAdmin) {
        const baseline = lastSyncedState.current;
        const currentPersisted = persistedState(current);
        if (currentSyncStatus.current !== 'saved' || !baseline
          || JSON.stringify(persistedStateView(currentPersisted)) !== JSON.stringify(baseline)
          || hasPendingCredentialInput(currentPersisted, savedCredentialInputs.current)) return;
      }

      try {
        const response = await fetch('/.netlify/functions/site-data', {
          headers: remoteEtag.current ? { 'If-None-Match': remoteEtag.current } : {},
        });
        if (response.status === 304) return;
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.error ?? `تعذر تحديث بيانات الموقع (${response.status}).`);
        }

        const latest: unknown = await response.json();
        const etag = response.headers.get('ETag');
        if (cancelled || !isPersistedState(latest) || !etag) return;

        let memberSubmissions: Submission[] | null = null;
        if (!current.isAdmin && current.currentMember) {
          const memberResponse = await fetch('/.netlify/functions/member-auth');
          if (memberResponse.ok) {
            const memberData = await memberResponse.json().catch(() => null);
            if (Array.isArray(memberData?.submissions)) memberSubmissions = memberData.submissions as Submission[];
          }
        }

        if (cancelled) return;
        remoteEtag.current = etag;
        if (current.isAdmin) lastSyncedState.current = latest;
        const preserveSavedCodes = <T extends { id: string; accessCode: string }>(
          remoteMembers: T[],
          localMembers: T[],
        ): T[] => remoteMembers.map(remote => {
          const local = localMembers.find(member => member.id === remote.id);
          return local && savedCredentialInputs.current.get(local.id) === local.accessCode
            ? { ...remote, accessCode: local.accessCode }
            : remote;
        });
        setState(previous => ({
          ...previous,
          ...latest,
          siteSettings: migrateLegacySiteSettings({ ...DEFAULT_SITE_SETTINGS, ...latest.siteSettings }),
          writers: current.isAdmin
            ? preserveSavedCodes(normalizeWriterGenders(latest.writers), previous.writers)
            : normalizeWriterGenders(latest.writers),
          board: current.isAdmin ? preserveSavedCodes(latest.board, previous.board) : latest.board,
          currentMember: previous.currentMember,
          isAdmin: previous.isAdmin,
          submissions: current.isAdmin
            ? latest.submissions
            : memberSubmissions ?? previous.submissions,
        }));
      } catch (error) {
        console.error('Could not refresh shared site data.', error);
      }
    };

    const timer = window.setInterval(() => { void refreshSharedState(); }, 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hydrated, remoteAvailable]);

  useEffect(() => {
    let cancelled = false;
    if (!remoteAvailable || !state.currentMember) {
      savedReadingItemsRef.current = [];
      setSavedReadingItems([]);
      setReadingListStatus('idle');
      return;
    }

    savedReadingItemsRef.current = [];
    setSavedReadingItems([]);
    setReadingListStatus('loading');
    const loadReadingList = async () => {
      try {
        const response = await fetch('/.netlify/functions/member-reading-list');
        const result = await response.json().catch(() => null);
        if (!response.ok || !Array.isArray(result?.items)
          || !result.items.every(isSavedReadingItem)) {
          throw new Error(result?.error ?? 'تعذر تحميل قائمة القراءة.');
        }
        if (cancelled) return;
        savedReadingItemsRef.current = result.items as SavedReadingItem[];
        setSavedReadingItems(savedReadingItemsRef.current);
        setReadingListStatus('ready');
      } catch (error) {
        if (cancelled) return;
        console.error('Could not load the member reading list.', error);
        setReadingListStatus('error');
      }
    };
    void loadReadingList();
    return () => { cancelled = true; };
  }, [remoteAvailable, state.currentMember?.id]);

  const toggleSavedReadingItem = useCallback(async (item: SavedReadingItem) => {
    if (!state.currentMember || !remoteAvailable) {
      throw new Error('سجّل الدخول بحساب عضو لحفظ الأعمال في قائمة قراءتك.');
    }
    const memberId = state.currentMember.id;
    const operation = readingListSaveQueue.current.then(async () => {
      if (currentMemberIdRef.current !== memberId) {
        throw new Error('تغير الحساب الحالي. أعد تحميل قائمة القراءة.');
      }
      const itemKey = `${item.type}:${item.id}`;
      const exists = savedReadingItemsRef.current.some(saved => `${saved.type}:${saved.id}` === itemKey);
      if (!exists && savedReadingItemsRef.current.length >= 100) {
        throw new Error('وصلت قائمة القراءة إلى الحد الأقصى وهو 100 عمل.');
      }
      const next = exists
        ? savedReadingItemsRef.current.filter(saved => `${saved.type}:${saved.id}` !== itemKey)
        : [item, ...savedReadingItemsRef.current];
      const response = await fetch('/.netlify/functions/member-reading-list', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: next }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(result?.items) || !result.items.every(isSavedReadingItem)) {
        throw new Error(result?.error ?? `تعذر تحديث قائمة القراءة (${response.status}).`);
      }
      if (currentMemberIdRef.current === memberId) {
        savedReadingItemsRef.current = result.items as SavedReadingItem[];
        setSavedReadingItems(savedReadingItemsRef.current);
        setReadingListStatus('ready');
      }
    });
    readingListSaveQueue.current = operation.then(() => undefined, () => undefined);
    await operation;
  }, [remoteAvailable, state.currentMember]);

  const retrySync = useCallback(async () => {
    await enqueueSave(state);
  }, [enqueueSave, state]);

  const updateSiteSettings = useCallback((s: SiteSettings) => {
    setState(prev => ({ ...prev, siteSettings: s }));
  }, []);

  // ===== Writers =====
  const addWriter = useCallback(() => {
    const w: Writer = { id: uuidv4(), name: 'أديب جديد', type: 'شاعر', gender: 'male', bio: '', image: '', birthYear: '', username: 'user' + Math.floor(Math.random() * 9000 + 1000), accessCode: generateAccessCode() };
    setState(prev => ({ ...prev, writers: [w, ...prev.writers] }));
  }, []);
  const updateWriter = useCallback((id: string, data: Partial<Writer>) => {
    setState(prev => {
      const currentWriter = prev.writers.find(writer => writer.id === id);
      if (!currentWriter) return prev;
      const newName = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : currentWriter.name;
      const renamed = newName !== currentWriter.name;
      const isThisWriter = (name: string) => findWriterByName(prev.writers, name)?.id === id;
      return {
        ...prev,
        writers: prev.writers.map(writer => writer.id === id
          ? { ...writer, ...data, ...(typeof data.name === 'string' ? { name: newName } : {}) }
          : writer),
        publications: renamed
          ? prev.publications.map(item => isThisWriter(item.authorName) ? { ...item, authorName: newName } : item)
          : prev.publications,
        library: renamed
          ? prev.library.map(item => isThisWriter(item.author) ? { ...item, author: newName } : item)
          : prev.library,
        forums: renamed
          ? prev.forums.map(item => isThisWriter(item.author) ? { ...item, author: newName } : item)
          : prev.forums,
        submissions: renamed
          ? prev.submissions.map(item => {
              const isOwnedWriterSubmission = item.submitterRole === 'writer' && item.submitterId === id;
              const isAssociatedWithWriter = isThisWriter(item.author);
              return isOwnedWriterSubmission || isAssociatedWithWriter
                ? {
                    ...item,
                    ...(isOwnedWriterSubmission ? { submitterName: newName } : {}),
                    ...(isAssociatedWithWriter ? { author: newName } : {}),
                  }
                : item;
            })
          : prev.submissions,
      };
    });
  }, []);
  const deleteWriter = useCallback((id: string) => {
    setState(prev => ({ ...prev, writers: prev.writers.filter(w => w.id !== id) }));
  }, []);

  // ===== Publications =====
  const addPublication = useCallback(() => {
    const p: Publication = { id: uuidv4(), title: 'منشور جديد', authorName: '', authorType: 'شاعر', category: 'شعر', coverImage: '', pdfUrl: '', description: '', year: '2026' };
    setState(prev => ({ ...prev, publications: [p, ...prev.publications] }));
  }, []);
  const updatePublication = useCallback((id: string, data: Partial<Publication>) => {
    setState(prev => ({ ...prev, publications: prev.publications.map(p => p.id === id ? { ...p, ...data } : p) }));
  }, []);
  const deletePublication = useCallback((id: string) => {
    setState(prev => ({ ...prev, publications: prev.publications.filter(p => p.id !== id) }));
  }, []);

  // ===== News =====
  const addNews = useCallback(() => {
    const n: NewsItem = { id: uuidv4(), title: 'خبر جديد', content: '', date: new Date().toISOString().slice(0, 10), image: '' };
    setState(prev => ({ ...prev, news: [n, ...prev.news] }));
  }, []);
  const updateNews = useCallback((id: string, data: Partial<NewsItem>) => {
    setState(prev => ({ ...prev, news: prev.news.map(n => n.id === id ? { ...n, ...data } : n) }));
  }, []);
  const deleteNews = useCallback((id: string) => {
    setState(prev => ({ ...prev, news: prev.news.filter(n => n.id !== id) }));
  }, []);

  // ===== Board =====
  const addBoardMember = useCallback(() => {
    const b: BoardMember = { id: uuidv4(), name: 'عضو جديد', position: 'عضو', bio: '', image: '', username: 'member' + Math.floor(Math.random() * 9000 + 1000), accessCode: generateAccessCode() };
    setState(prev => ({ ...prev, board: [...prev.board, b] }));
  }, []);
  const updateBoardMember = useCallback((id: string, data: Partial<BoardMember>) => {
    setState(prev => ({ ...prev, board: prev.board.map(b => b.id === id ? { ...b, ...data } : b) }));
  }, []);
  const deleteBoardMember = useCallback((id: string) => {
    setState(prev => ({ ...prev, board: prev.board.filter(b => b.id !== id) }));
  }, []);

  // ===== Magazine =====
  const addMagazine = useCallback(() => {
    const m: MagazineIssue = { id: uuidv4(), title: 'عدد جديد', issueNumber: '', date: new Date().toISOString().slice(0, 10), coverImage: '', pdfUrl: '', description: '' };
    setState(prev => ({ ...prev, magazine: [m, ...prev.magazine] }));
  }, []);
  const updateMagazine = useCallback((id: string, data: Partial<MagazineIssue>) => {
    setState(prev => ({ ...prev, magazine: prev.magazine.map(m => m.id === id ? { ...m, ...data } : m) }));
  }, []);
  const deleteMagazine = useCallback((id: string) => {
    setState(prev => ({ ...prev, magazine: prev.magazine.filter(m => m.id !== id) }));
  }, []);

  // ===== Library =====
  const addLibraryBook = useCallback(() => {
    const b: LibraryBook = { id: uuidv4(), title: 'كتاب جديد', author: '', category: 'رواية', coverImage: '', pdfUrl: '', description: '', year: '2026' };
    setState(prev => ({ ...prev, library: [b, ...prev.library] }));
  }, []);
  const updateLibraryBook = useCallback((id: string, data: Partial<LibraryBook>) => {
    setState(prev => ({ ...prev, library: prev.library.map(b => b.id === id ? { ...b, ...data } : b) }));
  }, []);
  const deleteLibraryBook = useCallback((id: string) => {
    setState(prev => ({ ...prev, library: prev.library.filter(b => b.id !== id) }));
  }, []);

  // ===== Forums =====
  const addForumTopic = useCallback(() => {
    const t: ForumTopic = { id: uuidv4(), title: 'موضوع جديد', author: '', category: 'عام', content: '', date: new Date().toISOString().slice(0, 10), replies: 0 };
    setState(prev => ({ ...prev, forums: [t, ...prev.forums] }));
  }, []);
  const updateForumTopic = useCallback((id: string, data: Partial<ForumTopic>) => {
    setState(prev => ({ ...prev, forums: prev.forums.map(t => t.id === id ? { ...t, ...data } : t) }));
  }, []);
  const deleteForumTopic = useCallback((id: string) => {
    setState(prev => ({ ...prev, forums: prev.forums.filter(t => t.id !== id) }));
  }, []);

  // ===== Member Auth + Submissions =====
  const memberLogin = useCallback(async (username: string, accessCode: string) => {
    const u = username.trim();
    const c = accessCode.trim();
    if (remoteAvailable) {
      const response = await fetch('/.netlify/functions/member-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, accessCode: c }),
      });
      if (response.status === 401) return false;
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error ?? `تعذر تسجيل دخول العضو (${response.status}).`);
      }
      const member = result?.member as CurrentMember | undefined;
      if (!member || typeof member.id !== 'string' || typeof member.name !== 'string'
        || (member.role !== 'writer' && member.role !== 'board')) {
        throw new Error('استجابة تسجيل دخول العضو غير صحيحة.');
      }
      setState(prev => ({
        ...prev,
        currentMember: member,
        submissions: !prev.isAdmin && Array.isArray(result.submissions)
          ? result.submissions as Submission[]
          : prev.submissions,
      }));
      return true;
    }

    throw new Error('خدمة تسجيل دخول الأعضاء غير متاحة. لا يمكن التحقق محليًا من بيانات الدخول.');
  }, [remoteAvailable]);
  const memberLogout = useCallback(async () => {
    if (remoteAvailable) {
      const response = await fetch('/.netlify/functions/member-auth', { method: 'DELETE' });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error ?? `تعذر إنهاء جلسة العضو (${response.status}).`);
      }
    }
    setState(prev => ({ ...prev, currentMember: null }));
    savedReadingItemsRef.current = [];
    setSavedReadingItems([]);
    setReadingListStatus('idle');
  }, [remoteAvailable]);
  const submitContent = useCallback(async (data: MemberContentInput) => {
    const member = state.currentMember;
    if (!member) throw new Error('يلزم تسجيل الدخول كعضو لإرسال العمل.');

    if (remoteAvailable) {
      const response = await fetch('/.netlify/functions/member-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, audioUrl: data.audioUrl ?? '' }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error ?? `تعذر إرسال العمل (${response.status}).`);
      }
      if (!result?.submission || typeof result.submission.id !== 'string') {
        throw new Error('استجابة حفظ العمل غير صحيحة.');
      }
      setState(prev => ({
        ...prev,
        submissions: [result.submission as Submission, ...prev.submissions.filter(s => s.id !== result.submission.id)],
      }));
      return;
    }

    const sub: Submission = {
        id: uuidv4(),
        submitterId: member.id,
        submitterName: member.name,
        submitterRole: member.role,
        target: data.target,
        title: data.title,
        author: member.role === 'writer' ? member.name : data.author || member.name,
        category: data.category,
        coverImage: data.coverImage,
        pdfUrl: data.pdfUrl,
        audioUrl: data.audioUrl ?? '',
        description: data.description,
        year: data.year,
        status: 'pending',
        date: new Date().toISOString().slice(0, 10),
        adminNote: '',
      };
    setState(prev => ({ ...prev, submissions: [sub, ...prev.submissions] }));
  }, [remoteAvailable, state.currentMember]);
  const updateOwnSubmission = useCallback(async (id: string, data: MemberContentInput) => {
    const member = state.currentMember;
    if (!member) throw new Error('يلزم تسجيل الدخول كعضو لإدارة الطلب.');
    if (!remoteAvailable) throw new Error('إدارة الطلبات تتطلب اتصالاً بخدمة الموقع.');

    const response = await fetch('/.netlify/functions/member-content', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        submissionId: id,
        content: { ...data, author: member.role === 'writer' ? member.name : data.author },
      }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error ?? `تعذر تعديل الطلب (${response.status}).`);
    const submission = result?.submission as Submission | undefined;
    if (!submission || submission.id !== id || submission.submitterId !== member.id) {
      throw new Error('استجابة تعديل الطلب غير صحيحة.');
    }
    setState(previous => ({
      ...previous,
      submissions: previous.submissions.map(item => item.id === id ? submission : item),
    }));
  }, [remoteAvailable, state.currentMember]);
  const deleteOwnSubmission = useCallback(async (id: string) => {
    const member = state.currentMember;
    if (!member) throw new Error('يلزم تسجيل الدخول كعضو لإدارة الطلب.');
    if (!remoteAvailable) throw new Error('إدارة الطلبات تتطلب اتصالاً بخدمة الموقع.');

    const response = await fetch('/.netlify/functions/member-content', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submissionId: id }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error ?? `تعذر حذف الطلب (${response.status}).`);
    if (result?.deleted !== true || result.submissionId !== id) {
      throw new Error('استجابة حذف الطلب غير صحيحة.');
    }
    setState(previous => ({
      ...previous,
      submissions: previous.submissions.filter(item => item.id !== id),
    }));
  }, [remoteAvailable, state.currentMember]);
  const approveSubmission = useCallback((id: string) => {
    setState(prev => {
      const sub = prev.submissions.find(s => s.id === id);
      if (!sub) return prev;
      const next = { ...prev, submissions: prev.submissions.map(s => s.id === id ? { ...s, status: 'approved' as const } : s) };
      if (sub.target === 'publications') {
        const writer = findWriterByName(prev.writers, sub.author);
        const p: Publication = { id: uuidv4(), title: sub.title, authorName: sub.author, authorType: writer?.type ?? 'كاتب', category: sub.category, coverImage: sub.coverImage, pdfUrl: sub.pdfUrl, description: sub.description, year: sub.year };
        next.publications = [p, ...prev.publications];
      } else if (sub.target === 'library') {
        const b: LibraryBook = { id: uuidv4(), title: sub.title, author: sub.author, category: sub.category, coverImage: sub.coverImage, pdfUrl: sub.pdfUrl, audioUrl: sub.audioUrl, description: sub.description, year: sub.year };
        next.library = [b, ...prev.library];
      } else if (sub.target === 'magazine') {
        const m: MagazineIssue = { id: uuidv4(), title: sub.title, issueNumber: '', date: sub.date, coverImage: sub.coverImage, pdfUrl: sub.pdfUrl, description: sub.description };
        next.magazine = [m, ...prev.magazine];
      }
      return next;
    });
  }, []);
  const rejectSubmission = useCallback((id: string, note: string) => {
    setState(prev => ({ ...prev, submissions: prev.submissions.map(s => s.id === id ? { ...s, status: 'rejected' as const, adminNote: note } : s) }));
  }, []);
  const deleteSubmission = useCallback((id: string) => {
    setState(prev => ({ ...prev, submissions: prev.submissions.filter(s => s.id !== id) }));
  }, []);

  // ===== Auth + Tools =====
  const toggleAdmin = useCallback(async () => {
    let saved = true;
    if (state.isAdmin && remoteAvailable) {
      try {
        await enqueueSave(state);
      } catch {
        saved = false;
      }
    }
    const response = await fetch('/.netlify/functions/admin-auth', { method: 'DELETE' });
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      const error = new Error(result?.error ?? `تعذر إنهاء جلسة المشرف (${response.status}).`);
      setSyncStatus('error');
      setSyncMessage(error.message);
      throw error;
    }
    setState(prev => ({ ...stripLocalMemberCredentials(prev), isAdmin: false }));
    return saved;
  }, [enqueueSave, remoteAvailable, state]);
  const login = useCallback(async (username: string, password: string, mfaCode = ''): Promise<AdminLoginResult> => {
    const response = await fetch('/.netlify/functions/admin-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, ...(mfaCode ? { mfaCode } : {}) }),
    });
    const result = await response.json().catch(() => null);
    if (result?.authenticated !== true) {
      if (response.ok || response.status === 401) {
        return {
          authenticated: false,
          mfaRequired: result?.mfaRequired === true,
          mfaSetupRequired: result?.mfaSetupRequired === true,
          mfaSetupComplete: result?.mfaSetupComplete === true,
          setupSecret: typeof result?.setupSecret === 'string' ? result.setupSecret : undefined,
          recoveryCodes: Array.isArray(result?.recoveryCodes)
            && result.recoveryCodes.every((code: unknown) => typeof code === 'string')
            ? result.recoveryCodes
            : undefined,
          auditWarning: result?.auditWarning === true,
          error: typeof result?.error === 'string' ? result.error : undefined,
        };
      }
      throw new Error(result?.error ?? `تعذر تسجيل الدخول (${response.status}).`);
    }
    const stateResponse = await fetch('/.netlify/functions/site-data');
    const sharedState = stateResponse.ok
      ? await stateResponse.json().catch(() => null)
      : null;
    const etag = stateResponse.headers.get('ETag');
    if (stateResponse.ok && sharedState === null && !etag) {
      remoteEtag.current = null;
      lastSyncedState.current = null;
      setRemoteAvailable(true);
      setState(previous => ({ ...previous, isAdmin: true }));
      setSyncStatus('saved');
      setSyncMessage(result.auditWarning ? 'تعذر تسجيل عملية دخول المشرف في سجل الإدارة.' : '');
      return { authenticated: true, auditWarning: result.auditWarning === true };
    }
    if (!isPersistedState(sharedState) || !etag) {
      const result = !stateResponse.ok ? await stateResponse.json().catch(() => null) : null;
      throw new Error(result?.error ?? 'تم التحقق من الحساب لكن تعذر تحميل بيانات المشرف كاملة. أعد المحاولة.');
    }

    remoteEtag.current = etag;
    lastSyncedState.current = persistedStateView(sharedState);
    setRemoteAvailable(true);
    setState(previous => ({
      ...previous,
      ...sharedState,
      siteSettings: migrateLegacySiteSettings({ ...DEFAULT_SITE_SETTINGS, ...sharedState.siteSettings }),
      writers: normalizeWriterGenders(sharedState.writers),
      currentMember: previous.currentMember,
      isAdmin: true,
    }));
    setSyncStatus('saved');
    setSyncMessage(result.auditWarning ? 'تعذر تسجيل عملية دخول المشرف في سجل الإدارة.' : '');
    return { authenticated: true, auditWarning: result.auditWarning === true };
  }, []);
  const changeAdminPassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const response = await fetch('/.netlify/functions/admin-auth', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new Error(result?.error ?? `تعذر تغيير كلمة المرور (${response.status}).`);
    }
    const result = await response.json().catch(() => null);
    return { auditWarning: result?.auditWarning === true };
  }, []);
  const exportData = useCallback(() => {
    const publicMember = <T extends { username: string; accessCode: string; hasAccessCode?: boolean }>(member: T) => {
      const safeMember: Record<string, unknown> = { ...member };
      delete safeMember.username;
      delete safeMember.accessCode;
      delete safeMember.accessCodeHash;
      delete safeMember.hasAccessCode;
      return safeMember;
    };
    return JSON.stringify({
      schemaVersion: 1,
      siteSettings: state.siteSettings,
      writers: state.writers.map(publicMember),
      publications: state.publications,
      news: state.news,
      board: state.board.map(publicMember),
      magazine: state.magazine,
      library: state.library,
      forums: state.forums,
      submissions: state.submissions,
    }, null, 2);
  }, [state]);
  const importData = useCallback((json: string) => {
    if (json.length > 5_000_000) {
      return { success: false, error: 'حجم ملف النسخة الاحتياطية أكبر من المسموح.' };
    }

    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      return { success: false, error: 'الملف ليس بصيغة JSON صحيحة.' };
    }
    if (!isValidBackup(data)) {
      return { success: false, error: 'بنية النسخة الاحتياطية أو أحد سجلاتها غير صحيح.' };
    }

    const restoreCredentials = <T extends { id: string; username?: string; accessCode?: string; hasAccessCode?: boolean }>(
      imported: T[],
      current: T[],
    ) => {
      const currentById = new Map(current.map(member => [member.id, member]));
      return imported.map(member => {
        const previous = currentById.get(member.id);
        const username = member.username ?? previous?.username ?? '';
        const accessCode = member.accessCode || previous?.accessCode || '';
        return {
          ...member,
          username,
          accessCode,
          hasAccessCode: Boolean(member.hasAccessCode || member.accessCode || previous?.hasAccessCode || previous?.accessCode),
        };
      });
    };

    const backup = data as Record<string, unknown>;
    setState(previous => ({
      ...previous,
      siteSettings: migrateLegacySiteSettings({
        ...DEFAULT_SITE_SETTINGS,
        ...previous.siteSettings,
        ...(backup.siteSettings as Partial<SiteSettings>),
      }),
      writers: normalizeWriterGenders(restoreCredentials(backup.writers as Writer[], previous.writers)),
      publications: backup.publications as Publication[],
      news: backup.news as NewsItem[],
      board: restoreCredentials(backup.board as BoardMember[], previous.board),
      magazine: backup.magazine as MagazineIssue[],
      library: backup.library as LibraryBook[],
      forums: backup.forums as ForumTopic[],
      submissions: backup.submissions as Submission[],
    }));
    return { success: true };
  }, []);
  const resetAll = useCallback(() => {
    setState(previous => ({ ...defaultState(), isAdmin: previous.isAdmin }));
  }, []);

  return (
    <AppContext.Provider value={{
      state, hydrated, syncStatus, syncMessage, savedReadingItems, readingListStatus, toggleSavedReadingItem, retrySync, updateSiteSettings,
      addWriter, updateWriter, deleteWriter,
      addPublication, updatePublication, deletePublication,
      addNews, updateNews, deleteNews,
      addBoardMember, updateBoardMember, deleteBoardMember,
      addMagazine, updateMagazine, deleteMagazine,
      addLibraryBook, updateLibraryBook, deleteLibraryBook,
      addForumTopic, updateForumTopic, deleteForumTopic,
      memberLogin, memberLogout, submitContent, updateOwnSubmission, deleteOwnSubmission, approveSubmission, rejectSubmission, deleteSubmission,
      toggleAdmin, login, changeAdminPassword, exportData, importData, resetAll,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
