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
      const rowsToPush = isInitialSync
        ? sourceRows
        : ids
          ? sourceRows.filter((r) => ids.has(String(r.id)))
          : [];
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
    const mergedSettings =
      latestRemoteSettings &&
      new Date(latestRemoteSettings.updatedAt).getTime() >
        new Date(snapshot.settings.updatedAt).getTime()
        ? latestRemoteSettings
        : snapshot.settings;

    const mergedAccounts = mergeByUpdatedAt(snapshot.accounts, rAccounts);
    const mergedNotifRules = mergeByUpdatedAt(snapshot.notifRules, rNotifRules);
    const mergedTransactions = enrichPendingNotificationTransactions(
      mergeByUpdatedAt(snapshot.transactions, rTransactions),
      mergedNotifRules,
      mergedAccounts
    );

    return {
      merged: {
        courses: mergeByUpdatedAt(snapshot.courses, rCourses),
        attendance: mergeByUpdatedAt(snapshot.attendance, rAttendance),
        tasks: mergeByUpdatedAt(snapshot.tasks, rTasks),
        accounts: mergedAccounts,
        transactions: mergedTransactions,
        notifRules: mergedNotifRules,
        habits: mergeByUpdatedAt(snapshot.habits, rHabits),
        habitLogs: mergeByUpdatedAt(snapshot.habitLogs, rHabitLogs),
        focusSessions: mergeByUpdatedAt(snapshot.focusSessions, rFocusSessions),
        notes: mergeByUpdatedAt(snapshot.notes, rNotes),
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
