export type DayOfWeek = 1 | 2 | 3 | 4 | 5 | 6; // 1 = Senin .. 6 = Sabtu

export interface SyncMeta {
  id: string;
  updatedAt: string; // ISO timestamp
  deletedAt: string | null;
}

export interface Course extends SyncMeta {
  name: string;
  code: string;
  day: DayOfWeek;
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  room: string;
  lecturer: string;
  sks: number;
  color: string; // Hex accent tipis
  maxAbsence: number; // default 3
  reminderEnabled: boolean;
}

export type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Alfa';

export interface AttendanceRecord extends SyncMeta {
  courseId: string;
  date: string; // "YYYY-MM-DD"
  status: AttendanceStatus;
  note: string;
}

export type TaskType = 'Tugas' | 'Praktikum' | 'Laporan' | 'Kuis' | 'UTS/UAS';
export type TaskPriority = 'Rendah' | 'Sedang' | 'Tinggi';
export type TaskStatus = 'Todo' | 'Dikerjakan' | 'Selesai';
export type TaskCategory = 'Kuliah' | 'Organisasi/UKM' | 'Project Pribadi' | 'Personal';

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskItem extends SyncMeta {
  title: string;
  description: string;
  courseId: string | null;
  category: TaskCategory;
  type: TaskType;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string; // "YYYY-MM-DD"
  dueTime: string; // "HH:mm"
  pinnedToday: boolean;
  subtasks: SubtaskItem[];
}

export type AccountType = 'bank' | 'ewallet' | 'cash';

export interface Account extends SyncMeta {
  name: string;
  type: AccountType;
  balance: number; // Saldo awal / baseline atau saldo berjalan terhitung
  color: string;
  archived: boolean;
}

export type TransactionType = 'expense' | 'income' | 'transfer';
export type TransactionSource = 'manual' | 'notification' | 'csv' | 'reconcile';
export type TransactionStatus = 'confirmed' | 'pending_review';

export interface Transaction extends SyncMeta {
  type: TransactionType;
  accountId: string;
  toAccountId: string | null;
  amount: number;
  adminFee: number;
  category: string;
  merchant: string;
  note: string;
  occurredAt: string; // ISO timestamp
  source: TransactionSource;
  status: TransactionStatus;
  rawText: string | null;
}

export interface NotifRule extends SyncMeta {
  name: string;
  provider: string; // GoPay, SeaBank, DANA, OVO, ShopeePay, BCA, Mandiri, BRI, QRIS
  packageName: string; // Android package hint
  keywords: string[]; // Match keywords (case-insensitive)
  type: TransactionType;
  amountRegex: string; // Regex string with capture group 1
  merchantRegex: string; // Optional regex string with capture group 1
  defaultAccountName: string;
  defaultCategory: string;
  enabled: boolean;
}

export interface Habit extends SyncMeta {
  title: string;
  targetDays: number[]; // 0 = Minggu .. 6 = Sabtu
  color: string;
  archived: boolean;
}

export interface HabitLog extends SyncMeta {
  habitId: string;
  date: string; // "YYYY-MM-DD"
  completed: boolean;
}

export interface FocusSession extends SyncMeta {
  taskId: string | null;
  taskTitle: string;
  durationMinutes: number;
  startedAt: string;
  endedAt: string;
  completed: boolean;
}

export interface NoteItem extends SyncMeta {
  title: string;
  content: string; // Markdown / checklist (- [ ] / - [x])
  courseId: string | null;
  pinned: boolean;
}

export type ThemeMode = 'dark' | 'light';

export interface UserSettings {
  id: string;
  name: string;
  major: string;
  semester: number;
  monthlyBudget: number;
  theme: ThemeMode;
  autoApproveNotif: boolean;
  lastWalletId: string;
  classReminderMinutes: number;
  updatedAt: string;
}

export type SyncTableName =
  | 'courses'
  | 'attendance'
  | 'tasks'
  | 'accounts'
  | 'transactions'
  | 'notif_rules'
  | 'habits'
  | 'habit_logs'
  | 'focus_sessions'
  | 'notes'
  | 'user_settings';

export interface SyncQueueItem {
  id: string;
  table: SyncTableName;
  recordId: string;
  updatedAt: string;
}

export type SyncState = 'local' | 'synced' | 'syncing' | 'offline' | 'error';

export type NavTab =
  | 'today'
  | 'courses'
  | 'tasks'
  | 'wallet'
  | 'habits'
  | 'focus'
  | 'notes'
  | 'settings';

export type QuickCaptureTab = 'transaction' | 'task' | 'note';

export const EXPENSE_CATEGORIES = [
  'Makan & Minum',
  'Transport',
  'Kopi & Jajan',
  'Kos & Tagihan',
  'Print & Kuliah',
  'Belanja',
  'Hiburan',
  'Kesehatan',
  'Biaya Admin',
  'Penyesuaian',
  'Lainnya',
] as const;

export const INCOME_CATEGORIES = [
  'Uang Saku',
  'Freelance',
  'Beasiswa',
  'Asisten Lab',
  'Hadiah',
  'Penyesuaian',
  'Lainnya',
] as const;

export const DAY_NAMES_ID: Record<DayOfWeek, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};
