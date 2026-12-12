import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { del, get, set } from 'idb-keyval';
import type {
  Account,
  AttendanceRecord,
  AttendanceStatus,
  Course,
  FocusSession,
  Habit,
  HabitLog,
  NoteItem,
  NotifRule,
  SyncQueueItem,
  SyncState,
  SyncTableName,
  TaskItem,
  Transaction,
  UserSettings,
} from '@/types';
import { generateId, nowISO, toLocalDateISO } from '@/lib/format';
import { parseNotificationText } from '@/lib/notifParser';
import { createFreshData, createSeedData, type SeedDataset } from '@/lib/seedData';
import {
  getCurrentSupabaseUser,
  isSupabaseConfigured,
  runTwoWaySync,
} from '@/lib/supabase';

const idbStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    try {
      const value = await get<string>(name);
      return value ?? null;
    } catch {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(name) : null;
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    try {
      await set(name, value);
    } catch {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(name, value);
      }
    }
  },
  removeItem: async (name: string): Promise<void> => {
    try {
      await del(name);
    } catch {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(name);
      }
    }
  },
};

function enqueueSync(queue: SyncQueueItem[], table: SyncTableName, recordId: string, updatedAt: string): SyncQueueItem[] {
  const filtered = queue.filter((q) => !(q.table === table && q.recordId === recordId));
  return [...filtered, { id: generateId('sq'), table, recordId, updatedAt }];
}

function enqueueTransactionSync(
  queue: SyncQueueItem[],
  transaction: Transaction,
  previous?: Transaction
): SyncQueueItem[] {
  let nextQueue = enqueueSync(queue, 'transactions', transaction.id, transaction.updatedAt);
  const accountIds = new Set(
    [transaction.accountId, transaction.toAccountId, previous?.accountId, previous?.toAccountId]
      .filter((id): id is string => Boolean(id))
  );
  for (const accountId of accountIds) {
    nextQueue = enqueueSync(nextQueue, 'accounts', accountId, transaction.updatedAt);
  }
  return nextQueue;
}

function enqueueDataset(queue: SyncQueueItem[], dataset: SeedDataset): SyncQueueItem[] {
  const rows: Array<[SyncTableName, Array<{ id: string; updatedAt: string }>]> = [
    ['courses', dataset.courses],
    ['attendance', dataset.attendance],
    ['tasks', dataset.tasks],
    ['accounts', dataset.accounts],
    ['transactions', dataset.transactions],
    ['notif_rules', dataset.notifRules],
    ['habits', dataset.habits],
    ['habit_logs', dataset.habitLogs],
    ['focus_sessions', dataset.focusSessions],
    ['notes', dataset.notes],
    ['user_settings', [dataset.settings]],
  ];
  return rows.reduce<SyncQueueItem[]>(
    (nextQueue, [table, records]) =>
      records.reduce((next, record) => enqueueSync(next, table, record.id, record.updatedAt), nextQueue),
    queue
  );
}

function enqueueImportedRows(
  queue: SyncQueueItem[],
  table: SyncTableName,
  rows: unknown[]
): SyncQueueItem[] {
  return rows.reduce<SyncQueueItem[]>((nextQueue, row) => {
    if (!row || typeof row !== 'object') return nextQueue;
    const record = row as { id?: unknown; updatedAt?: unknown };
    if (typeof record.id !== 'string' || !record.id) return nextQueue;
    const updatedAt = typeof record.updatedAt === 'string' ? record.updatedAt : nowISO();
    return enqueueSync(nextQueue, table, record.id, updatedAt);
  }, queue);
}

function applyTransactionToAccounts(accounts: Account[], tx: Transaction, direction: 1 | -1): Account[] {
  if (tx.status !== 'confirmed') return accounts;
  const updatedAt = nowISO();

  return accounts.map((acc) => {
    let delta = 0;
    if (tx.type === 'expense' && acc.id === tx.accountId) {
      delta = -(tx.amount + tx.adminFee) * direction;
    } else if (tx.type === 'income' && acc.id === tx.accountId) {
      delta = tx.amount * direction;
    } else if (tx.type === 'transfer') {
      if (acc.id === tx.accountId) {
        delta = -(tx.amount + tx.adminFee) * direction;
      } else if (tx.toAccountId && acc.id === tx.toAccountId) {
        delta = tx.amount * direction;
      }
    }
    if (delta === 0) return acc;
    return { ...acc, balance: acc.balance + delta, updatedAt };
  });
}

const initialFresh = createFreshData();
let syncInFlight = false;

export interface AppState {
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

  syncQueue: SyncQueueItem[];
  syncState: SyncState;
  lastSyncedAt: string | null;
  syncError: string | null;
  supabaseUserEmail: string | null;
  hydrated: boolean;

  // Courses & Attendance
  addCourse: (input: Omit<Course, 'id' | 'updatedAt' | 'deletedAt'>) => Course;
  updateCourse: (id: string, patch: Partial<Course>) => void;
  deleteCourse: (id: string) => void;
  recordAttendance: (courseId: string, status: AttendanceStatus, date?: string, note?: string) => void;
  deleteAttendance: (id: string) => void;

  // Tasks
  addTask: (input: Omit<TaskItem, 'id' | 'updatedAt' | 'deletedAt'>) => TaskItem;
  updateTask: (id: string, patch: Partial<TaskItem>) => void;
  deleteTask: (id: string) => void;
  toggleTaskStatus: (id: string) => void;
  toggleTaskPin: (id: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;

  // Wallet & Transactions
  addAccount: (input: Omit<Account, 'id' | 'updatedAt' | 'deletedAt'>) => Account;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  deleteAccount: (id: string) => void;
  addTransaction: (input: Omit<Transaction, 'id' | 'updatedAt' | 'deletedAt'>) => Transaction;
  updateTransaction: (id: string, patch: Partial<Transaction>) => void;
  deleteTransaction: (id: string) => void;
  confirmPendingTransaction: (id: string, category?: string, accountId?: string) => void;
  reconcileAccountBalance: (accountId: string, actualBalance: number) => void;
  ingestNotificationText: (rawText: string, packageName?: string) => { ok: boolean; message: string; tx?: Transaction };
  importCsvTransactions: (items: Array<Omit<Transaction, 'id' | 'updatedAt' | 'deletedAt'>>) => number;

  // Notif Rules
  addNotifRule: (input: Omit<NotifRule, 'id' | 'updatedAt' | 'deletedAt'>) => void;
  updateNotifRule: (id: string, patch: Partial<NotifRule>) => void;
  deleteNotifRule: (id: string) => void;

  // Habits
  addHabit: (input: Omit<Habit, 'id' | 'updatedAt' | 'deletedAt'>) => void;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;
  toggleHabitLog: (habitId: string, date?: string) => void;

  // Focus
  addFocusSession: (input: Omit<FocusSession, 'id' | 'updatedAt' | 'deletedAt'>) => void;

  // Notes
  addNote: (input: Omit<NoteItem, 'id' | 'updatedAt' | 'deletedAt'>) => NoteItem;
  updateNote: (id: string, patch: Partial<NoteItem>) => void;
  deleteNote: (id: string) => void;
  convertNoteToTask: (noteId: string) => TaskItem | null;

  // Settings & Sync
  updateSettings: (patch: Partial<UserSettings>) => void;
  refreshAuthStatus: () => Promise<void>;
  syncNow: () => Promise<void>;
  exportAllData: () => string;
  importAllData: (jsonString: string) => { ok: boolean; error?: string };
  loadDemoData: () => void;
  resetAllData: () => void;
  setHydrated: (value: boolean) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (setState, getState) => ({
      courses: initialFresh.courses,
      attendance: initialFresh.attendance,
      tasks: initialFresh.tasks,
      accounts: initialFresh.accounts,
      transactions: initialFresh.transactions,
      notifRules: initialFresh.notifRules,
      habits: initialFresh.habits,
      habitLogs: initialFresh.habitLogs,
      focusSessions: initialFresh.focusSessions,
      notes: initialFresh.notes,
      settings: initialFresh.settings,

      syncQueue: [],
      syncState: isSupabaseConfigured ? 'offline' : 'local',
      lastSyncedAt: null,
      syncError: null,
      supabaseUserEmail: null,
      hydrated: false,

      setHydrated: (value) => setState({ hydrated: value }),

      addCourse: (input) => {
        const ts = nowISO();
        const item: Course = { ...input, id: generateId('crs'), updatedAt: ts, deletedAt: null };
        setState((s) => ({
          courses: [...s.courses, item],
          syncQueue: enqueueSync(s.syncQueue, 'courses', item.id, ts),
        }));
        return item;
      },

      updateCourse: (id, patch) => {
        const ts = nowISO();
        setState((s) => ({
          courses: s.courses.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: ts } : c)),
          syncQueue: enqueueSync(s.syncQueue, 'courses', id, ts),
        }));
      },

      deleteCourse: (id) => {
        const ts = nowISO();
        setState((s) => ({
          courses: s.courses.map((c) => (c.id === id ? { ...c, deletedAt: ts, updatedAt: ts } : c)),
          syncQueue: enqueueSync(s.syncQueue, 'courses', id, ts),
        }));
      },

      recordAttendance: (courseId, status, date = toLocalDateISO(), note = '') => {
        const ts = nowISO();
        const item: AttendanceRecord = {
          id: generateId('att'),
          courseId,
          date,
          status,
          note,
          updatedAt: ts,
          deletedAt: null,
        };
        setState((s) => ({
          attendance: [item, ...s.attendance],
          syncQueue: enqueueSync(s.syncQueue, 'attendance', item.id, ts),
        }));
      },

      deleteAttendance: (id) => {
        const ts = nowISO();
        setState((s) => ({
          attendance: s.attendance.map((a) => (a.id === id ? { ...a, deletedAt: ts, updatedAt: ts } : a)),
          syncQueue: enqueueSync(s.syncQueue, 'attendance', id, ts),
        }));
      },

      addTask: (input) => {
        const ts = nowISO();
        const item: TaskItem = { ...input, id: generateId('tsk'), updatedAt: ts, deletedAt: null };
        setState((s) => ({
          tasks: [item, ...s.tasks],
          syncQueue: enqueueSync(s.syncQueue, 'tasks', item.id, ts),
        }));
        return item;
      },

      updateTask: (id, patch) => {
        const ts = nowISO();
        setState((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: ts } : t)),
          syncQueue: enqueueSync(s.syncQueue, 'tasks', id, ts),
        }));
      },

      deleteTask: (id) => {
        const ts = nowISO();
        setState((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, deletedAt: ts, updatedAt: ts } : t)),
          syncQueue: enqueueSync(s.syncQueue, 'tasks', id, ts),
        }));
      },

      toggleTaskStatus: (id) => {
        const ts = nowISO();
        setState((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== id) return t;
            const nextStatus = t.status === 'Selesai' ? 'Todo' : 'Selesai';
            return { ...t, status: nextStatus, updatedAt: ts };
          }),
          syncQueue: enqueueSync(s.syncQueue, 'tasks', id, ts),
        }));
      },

      toggleTaskPin: (id) => {
        const ts = nowISO();
        setState((s) => {
          const target = s.tasks.find((t) => t.id === id);
          if (!target) return s;
          const pinnedCount = s.tasks.filter((t) => !t.deletedAt && t.pinnedToday && t.status !== 'Selesai').length;
          if (!target.pinnedToday && pinnedCount >= 3) {
            return s;
          }
          return {
            tasks: s.tasks.map((t) => (t.id === id ? { ...t, pinnedToday: !t.pinnedToday, updatedAt: ts } : t)),
            syncQueue: enqueueSync(s.syncQueue, 'tasks', id, ts),
          };
        });
      },

      toggleSubtask: (taskId, subtaskId) => {
        const ts = nowISO();
        setState((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            return {
              ...t,
              subtasks: t.subtasks.map((st) => (st.id === subtaskId ? { ...st, done: !st.done } : st)),
              updatedAt: ts,
            };
          }),
          syncQueue: enqueueSync(s.syncQueue, 'tasks', taskId, ts),
        }));
      },

      addAccount: (input) => {
        const ts = nowISO();
        const item: Account = { ...input, id: generateId('acc'), updatedAt: ts, deletedAt: null };
        setState((s) => ({
          accounts: [...s.accounts, item],
          syncQueue: enqueueSync(s.syncQueue, 'accounts', item.id, ts),
        }));
        return item;
      },

      updateAccount: (id, patch) => {
        const ts = nowISO();
        setState((s) => ({
          accounts: s.accounts.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: ts } : a)),
          syncQueue: enqueueSync(s.syncQueue, 'accounts', id, ts),
        }));
      },

      deleteAccount: (id) => {
        const ts = nowISO();
        setState((s) => ({
          accounts: s.accounts.map((a) => (a.id === id ? { ...a, deletedAt: ts, updatedAt: ts } : a)),
          syncQueue: enqueueSync(s.syncQueue, 'accounts', id, ts),
        }));
      },

      addTransaction: (input) => {
        const ts = nowISO();
        const tx: Transaction = { ...input, id: generateId('trx'), updatedAt: ts, deletedAt: null };
        setState((s) => {
          const nextAccounts = applyTransactionToAccounts(s.accounts, tx, 1);
          let nextQueue = enqueueTransactionSync(s.syncQueue, tx);
          nextQueue = enqueueSync(nextQueue, 'user_settings', s.settings.id, ts);
          return {
            transactions: [tx, ...s.transactions],
            accounts: nextAccounts,
            settings: { ...s.settings, lastWalletId: tx.accountId, updatedAt: ts },
            syncQueue: nextQueue,
          };
        });
        return tx;
      },

      updateTransaction: (id, patch) => {
        const ts = nowISO();
        setState((s) => {
          const existing = s.transactions.find((t) => t.id === id);
          if (!existing) return s;
          const reverted = applyTransactionToAccounts(s.accounts, existing, -1);
          const updated: Transaction = { ...existing, ...patch, updatedAt: ts };
          const applied = applyTransactionToAccounts(reverted, updated, 1);
          return {
            transactions: s.transactions.map((t) => (t.id === id ? updated : t)),
            accounts: applied,
            syncQueue: enqueueTransactionSync(s.syncQueue, updated, existing),
          };
        });
      },

      deleteTransaction: (id) => {
        const ts = nowISO();
        setState((s) => {
          const existing = s.transactions.find((t) => t.id === id);
          if (!existing) return s;
          const reverted = applyTransactionToAccounts(s.accounts, existing, -1);
          const deleted = { ...existing, deletedAt: ts, updatedAt: ts };
          return {
            transactions: s.transactions.map((t) => (t.id === id ? deleted : t)),
            accounts: reverted,
            syncQueue: enqueueTransactionSync(s.syncQueue, deleted, existing),
          };
        });
      },

      confirmPendingTransaction: (id, category, accountId) => {
        const ts = nowISO();
        setState((s) => {
          const existing = s.transactions.find((t) => t.id === id);
          if (!existing || existing.status === 'confirmed') return s;
          const confirmed: Transaction = {
            ...existing,
            status: 'confirmed',
            category: category ?? existing.category,
            accountId: accountId ?? existing.accountId,
            updatedAt: ts,
          };
          const nextAccounts = applyTransactionToAccounts(s.accounts, confirmed, 1);
          return {
            transactions: s.transactions.map((t) => (t.id === id ? confirmed : t)),
            accounts: nextAccounts,
            syncQueue: enqueueTransactionSync(s.syncQueue, confirmed, existing),
          };
        });
      },

      reconcileAccountBalance: (accountId, actualBalance) => {
        const state = getState();
        const account = state.accounts.find((a) => a.id === accountId && !a.deletedAt);
        if (!account) return;
        const diff = Math.round(actualBalance - account.balance);
        if (diff === 0) return;

        state.addTransaction({
          type: diff > 0 ? 'income' : 'expense',
          accountId,
          toAccountId: null,
          amount: Math.abs(diff),
          adminFee: 0,
          category: 'Penyesuaian',
          merchant: `Rekonsiliasi Saldo ${account.name}`,
          note: `Penyesuaian saldo otomatis (${diff > 0 ? '+' : ''}${diff.toLocaleString('id-ID')})`,
          occurredAt: nowISO(),
          source: 'reconcile',
          status: 'confirmed',
          rawText: null,
        });
      },

      ingestNotificationText: (rawText, packageName) => {
        const state = getState();
        const parsed = parseNotificationText(rawText, state.notifRules, packageName);
        if (!parsed) {
          return {
            ok: false,
            message: 'Teks tidak dikenali oleh aturan parser. Cek nominal Rp atau sesuaikan aturan di Pengaturan.',
          };
        }

        const activeAccounts = state.accounts.filter((a) => !a.deletedAt && !a.archived);
        const matchedAccount =
          activeAccounts.find((a) => a.name.toLowerCase() === parsed.accountName.toLowerCase()) ??
          activeAccounts.find((a) => a.name.toLowerCase().includes(parsed.provider.toLowerCase())) ??
          activeAccounts[0];

        if (!matchedAccount) {
          return { ok: false, message: 'Belum ada dompet aktif untuk mencatat transaksi.' };
        }

        const duplicate = state.transactions.some((transaction) =>
          transaction.source === 'notification' &&
          transaction.rawText === parsed.rawText &&
          transaction.accountId === matchedAccount.id &&
          transaction.amount === parsed.amount &&
          transaction.type === parsed.type &&
          Math.abs(
            new Date(transaction.occurredAt).getTime() - new Date(parsed.occurredAt).getTime()
          ) < 2 * 60 * 1000
        );
        if (duplicate) {
          return { ok: false, message: 'Notifikasi transaksi ini sudah pernah dicatat.' };
        }

        const tx = state.addTransaction({
          type: parsed.type,
          accountId: matchedAccount.id,
          toAccountId: null,
          amount: parsed.amount,
          adminFee: 0,
          category: parsed.category,
          merchant: parsed.merchant,
          note: `Auto-catat dari ${parsed.provider}`,
          occurredAt: parsed.occurredAt,
          source: 'notification',
          status: state.settings.autoApproveNotif ? 'confirmed' : 'pending_review',
          rawText: parsed.rawText,
        });

        return {
          ok: true,
          message: state.settings.autoApproveNotif
            ? `Transaksi ${parsed.merchant} (Rp ${parsed.amount.toLocaleString('id-ID')}) otomatis dikonfirmasi.`
            : `Masuk antrean konfirmasi: ${parsed.merchant} (Rp ${parsed.amount.toLocaleString('id-ID')}).`,
          tx,
        };
      },

      importCsvTransactions: (items) => {
        const state = getState();
        let count = 0;
        for (const item of items) {
          state.addTransaction(item);
          count += 1;
        }
        return count;
      },

      addNotifRule: (input) => {
        const ts = nowISO();
        const rule: NotifRule = { ...input, id: generateId('rule'), updatedAt: ts, deletedAt: null };
        setState((s) => ({
          notifRules: [rule, ...s.notifRules],
          syncQueue: enqueueSync(s.syncQueue, 'notif_rules', rule.id, ts),
        }));
      },

      updateNotifRule: (id, patch) => {
        const ts = nowISO();
        setState((s) => ({
          notifRules: s.notifRules.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: ts } : r)),
          syncQueue: enqueueSync(s.syncQueue, 'notif_rules', id, ts),
        }));
      },

      deleteNotifRule: (id) => {
        const ts = nowISO();
        setState((s) => ({
          notifRules: s.notifRules.map((r) => (r.id === id ? { ...r, deletedAt: ts, updatedAt: ts } : r)),
          syncQueue: enqueueSync(s.syncQueue, 'notif_rules', id, ts),
        }));
      },

      addHabit: (input) => {
        const ts = nowISO();
        const habit: Habit = { ...input, id: generateId('hab'), updatedAt: ts, deletedAt: null };
        setState((s) => ({
          habits: [...s.habits, habit],
          syncQueue: enqueueSync(s.syncQueue, 'habits', habit.id, ts),
        }));
      },

      updateHabit: (id, patch) => {
        const ts = nowISO();
        setState((s) => ({
          habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch, updatedAt: ts } : h)),
          syncQueue: enqueueSync(s.syncQueue, 'habits', id, ts),
        }));
      },

      deleteHabit: (id) => {
        const ts = nowISO();
        setState((s) => ({
          habits: s.habits.map((h) => (h.id === id ? { ...h, deletedAt: ts, updatedAt: ts } : h)),
          syncQueue: enqueueSync(s.syncQueue, 'habits', id, ts),
        }));
      },

      toggleHabitLog: (habitId, date = toLocalDateISO()) => {
        const ts = nowISO();
        setState((s) => {
          const existing = s.habitLogs.find((l) => !l.deletedAt && l.habitId === habitId && l.date === date);
          if (existing) {
            const nextCompleted = !existing.completed;
            return {
              habitLogs: s.habitLogs.map((l) =>
                l.id === existing.id ? { ...l, completed: nextCompleted, updatedAt: ts } : l
              ),
              syncQueue: enqueueSync(s.syncQueue, 'habit_logs', existing.id, ts),
            };
          }
          const created: HabitLog = {
            id: generateId('hlog'),
            habitId,
            date,
            completed: true,
            updatedAt: ts,
            deletedAt: null,
          };
          return {
            habitLogs: [...s.habitLogs, created],
            syncQueue: enqueueSync(s.syncQueue, 'habit_logs', created.id, ts),
          };
        });
      },

      addFocusSession: (input) => {
        const ts = nowISO();
        const session: FocusSession = { ...input, id: generateId('foc'), updatedAt: ts, deletedAt: null };
        setState((s) => ({
          focusSessions: [session, ...s.focusSessions],
          syncQueue: enqueueSync(s.syncQueue, 'focus_sessions', session.id, ts),
        }));
      },

      addNote: (input) => {
        const ts = nowISO();
        const note: NoteItem = { ...input, id: generateId('note'), updatedAt: ts, deletedAt: null };
        setState((s) => ({
          notes: [note, ...s.notes],
          syncQueue: enqueueSync(s.syncQueue, 'notes', note.id, ts),
        }));
        return note;
      },

      updateNote: (id, patch) => {
        const ts = nowISO();
        setState((s) => ({
          notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: ts } : n)),
          syncQueue: enqueueSync(s.syncQueue, 'notes', id, ts),
        }));
      },

      deleteNote: (id) => {
        const ts = nowISO();
        setState((s) => ({
          notes: s.notes.map((n) => (n.id === id ? { ...n, deletedAt: ts, updatedAt: ts } : n)),
          syncQueue: enqueueSync(s.syncQueue, 'notes', id, ts),
        }));
      },

      convertNoteToTask: (noteId) => {
        const state = getState();
        const note = state.notes.find((n) => n.id === noteId && !n.deletedAt);
        if (!note) return null;

        const checklistRegex = /^\s*[-*]\s*\[([ xX])\]\s+(.+)$/;
        const subtasks = note.content
          .split('\n')
          .map((line) => line.match(checklistRegex))
          .filter((m): m is RegExpMatchArray => Boolean(m))
          .map((m) => ({
            id: generateId('st'),
            title: (m[2] ?? '').trim(),
            done: (m[1] ?? '').toLowerCase() === 'x',
          }));

        return state.addTask({
          title: note.title || 'Tugas dari Catatan',
          description: note.content,
          courseId: note.courseId,
          category: note.courseId ? 'Kuliah' : 'Personal',
          type: 'Tugas',
          priority: 'Sedang',
          status: 'Todo',
          dueDate: toLocalDateISO(),
          dueTime: '23:59',
          pinnedToday: false,
          subtasks,
        });
      },

      updateSettings: (patch) => {
        const ts = nowISO();
        setState((s) => {
          const nextSettings = { ...s.settings, ...patch, updatedAt: ts };
          return {
            settings: nextSettings,
            syncQueue: enqueueSync(s.syncQueue, 'user_settings', nextSettings.id, ts),
          };
        });
      },

      refreshAuthStatus: async () => {
        if (!isSupabaseConfigured) {
          setState({ syncState: 'local', supabaseUserEmail: null });
          return;
        }
        const user = await getCurrentSupabaseUser();
        const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
        setState({
          supabaseUserEmail: user?.email ?? null,
          syncState: !online ? 'offline' : user ? 'synced' : 'local',
        });
      },

      syncNow: async () => {
        const state = getState();
        if (syncInFlight || state.syncState === 'syncing') return;
        if (!isSupabaseConfigured) {
          setState({ syncState: 'local', syncError: null });
          return;
        }
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setState({ syncState: 'offline', syncError: 'Perangkat sedang offline' });
          return;
        }
        syncInFlight = true;
        setState({ syncState: 'syncing', syncError: null });
        try {
          const result = await runTwoWaySync(
            {
              courses: state.courses,
              attendance: state.attendance,
              tasks: state.tasks,
              accounts: state.accounts,
              transactions: state.transactions,
              notifRules: state.notifRules,
              habits: state.habits,
              habitLogs: state.habitLogs,
              focusSessions: state.focusSessions,
              notes: state.notes,
              settings: state.settings,
            },
            state.syncQueue,
            state.lastSyncedAt === null
          );

          if (result.error) {
            setState({
              syncState: result.error.includes('Belum masuk') ? 'local' : 'error',
              syncError: result.error,
            });
            return;
          }

          if (getState().syncQueue !== state.syncQueue) {
            setState({
              syncState: 'synced',
              lastSyncedAt: result.syncedAt,
              syncError: null,
            });
            setTimeout(() => void getState().syncNow(), 250);
            return;
          }

          setState({
            ...result.merged,
            syncQueue: [],
            syncState: 'synced',
            lastSyncedAt: result.syncedAt,
            syncError: null,
          });
        } finally {
          syncInFlight = false;
        }
      },

      exportAllData: () => {
        const s = getState();
        return JSON.stringify(
          {
            version: 1,
            exportedAt: nowISO(),
            courses: s.courses,
            attendance: s.attendance,
            tasks: s.tasks,
            accounts: s.accounts,
            transactions: s.transactions,
            notifRules: s.notifRules,
            habits: s.habits,
            habitLogs: s.habitLogs,
            focusSessions: s.focusSessions,
            notes: s.notes,
            settings: s.settings,
          },
          null,
          2
        );
      },

      importAllData: (jsonString) => {
        try {
          const parsed = JSON.parse(jsonString) as Record<string, unknown>;
          if (!parsed || typeof parsed !== 'object') {
            return { ok: false, error: 'Format JSON tidak valid.' };
          }
          setState((s) => {
            const importedTables: Array<[SyncTableName, unknown]> = [
              ['courses', parsed.courses],
              ['attendance', parsed.attendance],
              ['tasks', parsed.tasks],
              ['accounts', parsed.accounts],
              ['transactions', parsed.transactions],
              ['notif_rules', parsed.notifRules],
              ['habits', parsed.habits],
              ['habit_logs', parsed.habitLogs],
              ['focus_sessions', parsed.focusSessions],
              ['notes', parsed.notes],
            ];
            let syncQueue = s.syncQueue;
            for (const [table, rows] of importedTables) {
              if (Array.isArray(rows)) syncQueue = enqueueImportedRows(syncQueue, table, rows);
            }
            if (parsed.settings && typeof parsed.settings === 'object') {
              const settings = { ...s.settings, ...(parsed.settings as Partial<UserSettings>) };
              syncQueue = enqueueSync(syncQueue, 'user_settings', settings.id, settings.updatedAt);
            }
            return {
              courses: Array.isArray(parsed.courses) ? (parsed.courses as Course[]) : s.courses,
              attendance: Array.isArray(parsed.attendance) ? (parsed.attendance as AttendanceRecord[]) : s.attendance,
              tasks: Array.isArray(parsed.tasks) ? (parsed.tasks as TaskItem[]) : s.tasks,
              accounts: Array.isArray(parsed.accounts) ? (parsed.accounts as Account[]) : s.accounts,
              transactions: Array.isArray(parsed.transactions) ? (parsed.transactions as Transaction[]) : s.transactions,
              notifRules: Array.isArray(parsed.notifRules) ? (parsed.notifRules as NotifRule[]) : s.notifRules,
              habits: Array.isArray(parsed.habits) ? (parsed.habits as Habit[]) : s.habits,
              habitLogs: Array.isArray(parsed.habitLogs) ? (parsed.habitLogs as HabitLog[]) : s.habitLogs,
              focusSessions: Array.isArray(parsed.focusSessions) ? (parsed.focusSessions as FocusSession[]) : s.focusSessions,
              notes: Array.isArray(parsed.notes) ? (parsed.notes as NoteItem[]) : s.notes,
              settings:
                parsed.settings && typeof parsed.settings === 'object'
                  ? { ...s.settings, ...(parsed.settings as Partial<UserSettings>) }
                  : s.settings,
              syncQueue,
            };
          });
          return { ok: true };
        } catch {
          return { ok: false, error: 'Gagal membaca file JSON backup.' };
        }
      },

      loadDemoData: () => {
        const seed = createSeedData();
        setState({
          ...seed,
          syncQueue: enqueueDataset([], seed),
        });
      },

      resetAllData: () => {
        const fresh = createFreshData();
        setState({
          ...fresh,
          syncQueue: [],
          lastSyncedAt: null,
        });
      },
    }),
    {
      name: 'daelycampus-store-v2',
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({
        courses: state.courses,
        attendance: state.attendance,
        tasks: state.tasks,
        accounts: state.accounts,
        transactions: state.transactions,
        notifRules: state.notifRules,
        habits: state.habits,
        habitLogs: state.habitLogs,
        focusSessions: state.focusSessions,
        notes: state.notes,
        settings: state.settings,
        syncQueue: state.syncQueue,
        lastSyncedAt: state.lastSyncedAt,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<AppState>;
        return {
          ...currentState,
          courses: Array.isArray(persisted.courses) ? persisted.courses : currentState.courses,
          attendance: Array.isArray(persisted.attendance)
            ? persisted.attendance
            : currentState.attendance,
          tasks: Array.isArray(persisted.tasks) ? persisted.tasks : currentState.tasks,
          accounts: Array.isArray(persisted.accounts) ? persisted.accounts : currentState.accounts,
          transactions: Array.isArray(persisted.transactions)
            ? persisted.transactions
            : currentState.transactions,
          notifRules: Array.isArray(persisted.notifRules)
            ? persisted.notifRules
            : currentState.notifRules,
          habits: Array.isArray(persisted.habits) ? persisted.habits : currentState.habits,
          habitLogs: Array.isArray(persisted.habitLogs)
            ? persisted.habitLogs
            : currentState.habitLogs,
          focusSessions: Array.isArray(persisted.focusSessions)
            ? persisted.focusSessions
            : currentState.focusSessions,
          notes: Array.isArray(persisted.notes) ? persisted.notes : currentState.notes,
          syncQueue: Array.isArray(persisted.syncQueue)
            ? persisted.syncQueue
            : currentState.syncQueue,
          lastSyncedAt:
            typeof persisted.lastSyncedAt === 'string' || persisted.lastSyncedAt === null
              ? persisted.lastSyncedAt
              : currentState.lastSyncedAt,
          settings:
            persisted.settings && typeof persisted.settings === 'object'
              ? { ...currentState.settings, ...persisted.settings }
              : currentState.settings,
        };
      },
    }
  )
);
