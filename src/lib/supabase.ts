import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { parseNotificationText } from '@/lib/notifParser';
import type {
  Account,
  AttendanceRecord,
  Course,
  FocusSession,
  Habit,
  HabitLog,
  NoteItem,
  NotifRule,
  SyncQueueItem,
  SyncTableName,
  TaskItem,
  Transaction,
  UserSettings,
} from '@/types';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let client: SupabaseClient | null = null;

export interface ScheduleImageCourse {
  name: string;
  code: string;
  day: number;
  startTime: string;
  endTime: string;
  room: string;
  lecturer: string;
  sks: number;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return client;
}

export async function analyzeScheduleImage(file: File): Promise<ScheduleImageCourse[]> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase belum dikonfigurasi untuk fitur AI jadwal.');

  const user = await getCurrentSupabaseUser();
  if (!user) throw new Error('Masuk ke akun Supabase terlebih dahulu untuk memakai AI jadwal.');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Gunakan gambar JPG, PNG, atau WebP.');
  }
  if (file.size === 0 || file.size > 6 * 1024 * 1024) {
    throw new Error('Ukuran gambar harus lebih kecil dari 6 MB.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  const { data, error } = await sb.functions.invoke('analyze-schedule-image', {
    body: { mimeType: file.type, imageData: btoa(binary) },
  });
  if (error) {
    const response = (error as Error & { context?: unknown }).context;
    if (response instanceof Response) {
      const details = await response.clone().json().catch(() => undefined) as { error?: unknown } | undefined;
      if (typeof details?.error === 'string') throw new Error(details.error);
    }
    throw new Error(error.message || 'Gagal menganalisis gambar jadwal.');
  }

  const courses = (data as { courses?: unknown } | null)?.courses;
  if (!Array.isArray(courses) || courses.length === 0) {
    throw new Error('Jadwal kuliah tidak ditemukan pada gambar.');
  }

  return courses.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Data mata kuliah ke-${index + 1} tidak valid.`);
    }
    const course = item as Record<string, unknown>;
    const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (
      typeof course.name !== 'string' ||
      !course.name.trim() ||
      !Number.isInteger(course.day) ||
      Number(course.day) < 1 ||
      Number(course.day) > 6 ||
      typeof course.startTime !== 'string' ||
      !timePattern.test(course.startTime) ||
      typeof course.endTime !== 'string' ||
      !timePattern.test(course.endTime) ||
      course.endTime <= course.startTime
    ) {
      throw new Error(`Hari atau waktu mata kuliah ke-${index + 1} tidak terbaca dengan benar.`);
    }
    return {
      name: course.name.trim(),
      code: typeof course.code === 'string' ? course.code.trim() : '',
      day: Number(course.day),
      startTime: course.startTime,
      endTime: course.endTime,
      room: typeof course.room === 'string' ? course.room.trim() : '',
      lecturer: typeof course.lecturer === 'string' ? course.lecturer.trim() : '',
      sks: Number.isInteger(course.sks) ? Math.min(6, Math.max(1, Number(course.sks))) : 3,
    };
  });
}

export async function getCurrentSupabaseUser(): Promise<User | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getUser();
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function signInSupabase(email: string, password: string): Promise<{ error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase belum dikonfigurasi di .env' };
  const { error } = await sb.auth.signInWithPassword({ email, password });
  return { error: error?.message ?? null };
}

export async function signUpSupabase(email: string, password: string): Promise<{ error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { error: 'Supabase belum dikonfigurasi di .env' };
  const { error } = await sb.auth.signUp({ email, password });
  return { error: error?.message ?? null };
}

export async function signOutSupabase(): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.auth.signOut();
}

export interface SyncableSnapshot {
  courses: Course[];
  attendance: AttendanceRecord[];
  tasks: TaskItem[];
  accounts: Account[];
  transactions: Transaction[];
  notifRules: NotifRule[];
  habits: Habit[];
  habitLogs: HabitLog[];
  focusSessions: FocusSession[];
  notes: NoteItem[];
  settings: UserSettings;
}

function toSnakeRow(table: SyncTableName, item: Record<string, unknown>, userId: string): Record<string, unknown> {
  const mapKey = (k: string): string => k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
  const row: Record<string, unknown> = { user_id: userId };
  for (const [k, v] of Object.entries(item)) {
    row[mapKey(k)] = v;
  }
  if (table === 'user_settings') {
    row.deleted_at = null;
  }
  return row;
}

function fromSnakeRow<T>(row: Record<string, unknown>): T {
  const mapKey = (k: string): string => k.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (k === 'user_id') continue;
    out[mapKey(k)] = v;
  }
  return out as T;
}

function mergeByUpdatedAt<T extends { id: string; updatedAt: string }>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const item of remote) {
    const existing = map.get(item.id);
    if (!existing || new Date(item.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

export function mergeInitialSyncRecords<T extends { id: string }>(local: T[], remote: T[]): T[] {
  const map = new Map(remote.map((item) => [item.id, item]));
  for (const item of local) {
    if (!map.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values());
}

/**
 * Memastikan transaksi `pending_review` dari notifikasi (misal webhook MacroDroid)
 * yang masuk melalui sync otomatis di-parse menggunakan aturan `notifParser`
 * apabila nominal masih 0, merchant belum terekstrak, atau accountId belum cocok.
 */
export function enrichPendingNotificationTransactions(
  transactions: Transaction[],
  notifRules: NotifRule[],
  accounts: Account[]
): Transaction[] {
  const activeAccounts = accounts.filter((a) => !a.deletedAt && !a.archived);
  const activeAccountIds = new Set(activeAccounts.map((a) => a.id));

  return transactions.map((tx) => {
    if (tx.deletedAt || tx.status !== 'pending_review' || tx.source !== 'notification' || !tx.rawText) {
      return tx;
    }

    const needsParse =
      tx.amount <= 0 ||
      !tx.merchant.trim() ||
      !activeAccountIds.has(tx.accountId);

    if (!needsParse) return tx;

    const parsed = parseNotificationText(tx.rawText, notifRules);
    if (!parsed) return tx;

    const matchedAccount =
      activeAccounts.find((a) => a.name.toLowerCase() === parsed.accountName.toLowerCase()) ??
      activeAccounts.find((a) => a.name.toLowerCase().includes(parsed.provider.toLowerCase())) ??
      activeAccounts.find((a) => a.id === tx.accountId) ??
      activeAccounts[0];

    return {
      ...tx,
      type: tx.amount <= 0 ? parsed.type : tx.type,
      amount: tx.amount <= 0 ? parsed.amount : tx.amount,
      merchant: !tx.merchant.trim() || tx.amount <= 0 ? parsed.merchant : tx.merchant,
      category: tx.amount <= 0 || !tx.category ? parsed.category : tx.category,
      accountId: matchedAccount?.id ?? tx.accountId,
    };
  });
}

const PUSH_ORDER: SyncTableName[] = [
  'user_settings',
  'courses',
  'accounts',
  'habits',
  'notif_rules',
  'attendance',
  'tasks',
  'transactions',
  'habit_logs',
  'focus_sessions',
  'notes',
];

export async function runTwoWaySync(
  snapshot: SyncableSnapshot,
  queue: SyncQueueItem[],
  isInitialSync = false
): Promise<{
  merged: SyncableSnapshot;
  syncedAt: string;
  error: string | null;
}> {
  const sb = getSupabaseClient();
  if (!sb) {
    return { merged: snapshot, syncedAt: new Date().toISOString(), error: 'Mode Lokal aktif' };
  }

  const user = await getCurrentSupabaseUser();
  if (!user) {
    return { merged: snapshot, syncedAt: new Date().toISOString(), error: 'Belum masuk akun Supabase' };
  }

  try {
    // 1. Push perubahan dari offline queue (berdasarkan table + recordId)
    const byTable = new Map<SyncTableName, Set<string>>();
    for (const q of queue) {
      const set = byTable.get(q.table) ?? new Set<string>();
      set.add(q.recordId);
      byTable.set(q.table, set);
    }

    const tableMap: Record<SyncTableName, Array<Record<string, unknown>>> = {
      courses: snapshot.courses as unknown as Array<Record<string, unknown>>,
      attendance: snapshot.attendance as unknown as Array<Record<string, unknown>>,
      tasks: snapshot.tasks as unknown as Array<Record<string, unknown>>,
      accounts: snapshot.accounts as unknown as Array<Record<string, unknown>>,
      transactions: snapshot.transactions as unknown as Array<Record<string, unknown>>,
      notif_rules: snapshot.notifRules as unknown as Array<Record<string, unknown>>,
      habits: snapshot.habits as unknown as Array<Record<string, unknown>>,
      habit_logs: snapshot.habitLogs as unknown as Array<Record<string, unknown>>,
      focus_sessions: snapshot.focusSessions as unknown as Array<Record<string, unknown>>,
      notes: snapshot.notes as unknown as Array<Record<string, unknown>>,
      user_settings: [snapshot.settings as unknown as Record<string, unknown>],
    };

    for (const table of PUSH_ORDER) {
      const ids = byTable.get(table);
      const sourceRows = tableMap[table];
      const rowsToPush = ids ? sourceRows.filter((r) => ids.has(String(r.id))) : [];
      const rows = rowsToPush.map((r) => toSnakeRow(table, r, user.id));
      if (rows.length > 0) {
        const { error } = await sb.from(table).upsert(rows, { onConflict: 'id' });
        if (error) throw error;
      }
    }

    // 2. Pull semua data milik user dan gabungkan dengan strategi latest updated_at
    const pullTable = async <T,>(table: SyncTableName): Promise<T[]> => {
      const { data, error } = await sb.from(table).select('*').eq('user_id', user.id);
      if (error) throw error;
      return (data ?? []).map((r) => fromSnakeRow<T>(r as Record<string, unknown>));
    };

    const [
      rCourses,
      rAttendance,
      rTasks,
      rAccounts,
      rTransactions,
      rNotifRules,
      rHabits,
      rHabitLogs,
      rFocusSessions,
      rNotes,
      rSettings,
    ] = await Promise.all([
      pullTable<Course>('courses'),
      pullTable<AttendanceRecord>('attendance'),
      pullTable<TaskItem>('tasks'),
      pullTable<Account>('accounts'),
      pullTable<Transaction>('transactions'),
      pullTable<NotifRule>('notif_rules'),
      pullTable<Habit>('habits'),
      pullTable<HabitLog>('habit_logs'),
      pullTable<FocusSession>('focus_sessions'),
      pullTable<NoteItem>('notes'),
      pullTable<UserSettings>('user_settings'),
    ]);

    const latestRemoteSettings = rSettings[0];
    const mergeRecords = <T extends { id: string; updatedAt: string }>(local: T[], remote: T[]) =>
      isInitialSync
        ? mergeInitialSyncRecords(local, remote)
        : mergeByUpdatedAt(local, remote);
    const mergedSettings =
      isInitialSync && latestRemoteSettings
        ? latestRemoteSettings
        : latestRemoteSettings &&
            new Date(latestRemoteSettings.updatedAt).getTime() >
              new Date(snapshot.settings.updatedAt).getTime()
          ? latestRemoteSettings
          : snapshot.settings;

    const mergedAccounts = mergeRecords(snapshot.accounts, rAccounts);
    const mergedNotifRules = mergeRecords(snapshot.notifRules, rNotifRules);
    const mergedTransactions = enrichPendingNotificationTransactions(
      mergeRecords(snapshot.transactions, rTransactions),
      mergedNotifRules,
      mergedAccounts
    );

    return {
      merged: {
        courses: mergeRecords(snapshot.courses, rCourses),
        attendance: mergeRecords(snapshot.attendance, rAttendance),
        tasks: mergeRecords(snapshot.tasks, rTasks),
        accounts: mergedAccounts,
        transactions: mergedTransactions,
        notifRules: mergedNotifRules,
        habits: mergeRecords(snapshot.habits, rHabits),
        habitLogs: mergeRecords(snapshot.habitLogs, rHabitLogs),
        focusSessions: mergeRecords(snapshot.focusSessions, rFocusSessions),
        notes: mergeRecords(snapshot.notes, rNotes),
        settings: mergedSettings,
      },
      syncedAt: new Date().toISOString(),
      error: null,
    };
  } catch (err) {
    return {
      merged: snapshot,
      syncedAt: new Date().toISOString(),
      error: err instanceof Error ? err.message : 'Gagal sinkronisasi dengan Supabase',
    };
  }
}
