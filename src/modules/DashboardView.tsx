import { useEffect, useMemo, useState } from 'react';
import {
  Settings,
  Clock,
  Flame,
  Wallet,
  Timer,
  FileText,
  ArrowRight,
  Pin,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { SyncBadge } from '@/components/ui/SyncBadge';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { TactileCheckbox } from '@/components/ui/TactileCheckbox';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import type { NavTab, QuickCaptureTab } from '@/types';
import {
  addDaysISO,
  cn,
  formatDateLongID,
  formatRupiah,
  getCurrentMonthPrefix,
  getDeadlineBadge,
  getGreetingID,
  getRemainingDaysInMonth,
  getTodayDayOfWeek,
  timeToMinutes,
  toLocalDateISO,
} from '@/lib/format';
import { triggerHaptic } from '@/lib/native';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
  onOpenQuickCapture: (tab?: QuickCaptureTab) => void;
}

const GAUGE_SEGMENTS = 16;

export function DashboardView({ onNavigate, onOpenQuickCapture }: DashboardViewProps) {
  const settings = useAppStore((s) => s.settings);
  const rawCourses = useAppStore((s) => s.courses);
  const rawTasks = useAppStore((s) => s.tasks);
  const rawHabits = useAppStore((s) => s.habits);
  const rawHabitLogs = useAppStore((s) => s.habitLogs);
  const rawTransactions = useAppStore((s) => s.transactions);
  const rawFocusSessions = useAppStore((s) => s.focusSessions);

  const courses = useMemo(() => rawCourses.filter((c) => !c.deletedAt), [rawCourses]);
  const tasks = useMemo(() => rawTasks.filter((t) => !t.deletedAt), [rawTasks]);
  const habits = useMemo(
    () => rawHabits.filter((h) => !h.deletedAt && !h.archived),
    [rawHabits]
  );
  const habitLogs = useMemo(
    () => rawHabitLogs.filter((l) => !l.deletedAt && l.completed),
    [rawHabitLogs]
  );
  const transactions = useMemo(
    () => rawTransactions.filter((t) => !t.deletedAt),
    [rawTransactions]
  );
  const focusSessions = useMemo(
    () => rawFocusSessions.filter((f) => !f.deletedAt && f.completed),
    [rawFocusSessions]
  );

  const toggleTaskStatus = useAppStore((s) => s.toggleTaskStatus);
  const toggleHabitLog = useAppStore((s) => s.toggleHabitLog);
  const syncNow = useAppStore((s) => s.syncNow);

  // Live clock for status bar & class progress/countdown
  const [nowDate, setNowDate] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNowDate(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const liveClockStr = useMemo(() => {
    const hh = String(nowDate.getHours()).padStart(2, '0');
    const mm = String(nowDate.getMinutes()).padStart(2, '0');
    const ss = String(nowDate.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss} WIB`;
  }, [nowDate]);

  const todayISO = toLocalDateISO(nowDate);
  const todayDay = getTodayDayOfWeek(nowDate);
  const nowTotalSeconds =
    nowDate.getHours() * 3600 + nowDate.getMinutes() * 60 + nowDate.getSeconds();

  // Kelas hari ini
  const todayCourses = useMemo(
    () =>
      courses
        .filter((c) => c.day === todayDay)
        .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)),
    [courses, todayDay]
  );

  const classHighlight = useMemo(() => {
    for (const c of todayCourses) {
      const startSec = timeToMinutes(c.startTime) * 60;
      const endSec = timeToMinutes(c.endTime) * 60;
      if (nowTotalSeconds >= startSec && nowTotalSeconds <= endSec) {
        const total = Math.max(1, endSec - startSec);
        const pct = Math.min(100, Math.max(0, Math.round(((nowTotalSeconds - startSec) / total) * 100)));
        const remSec = endSec - nowTotalSeconds;
        return { mode: 'ongoing' as const, course: c, pct, remSec };
      }
      if (nowTotalSeconds < startSec) {
        return { mode: 'upcoming' as const, course: c, pct: 0, remSec: startSec - nowTotalSeconds };
      }
    }
    return null;
  }, [todayCourses, nowTotalSeconds]);

  const formatCountdown = (sec: number): string => {
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  // Top 3 prioritas
  const top3Tasks = useMemo(() => {
    const pinned = tasks.filter((t) => t.pinnedToday && t.status !== 'Selesai');
    if (pinned.length >= 3) return pinned.slice(0, 3);
    const others = tasks
      .filter((t) => !t.pinnedToday && t.status !== 'Selesai')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return [...pinned, ...others].slice(0, 3);
  }, [tasks]);

  const doneTasksCount = tasks.filter((t) => t.status === 'Selesai').length;

  // Habit hari ini + streak
  const habitLogSet = useMemo(
    () => new Set(habitLogs.map((l) => `${l.habitId}|${l.date}`)),
    [habitLogs]
  );

  const getHabitStreak = (habitId: string): number => {
    let streak = 0;
    let cursor = habitLogSet.has(`${habitId}|${todayISO}`) ? todayISO : addDaysISO(todayISO, -1);
    while (habitLogSet.has(`${habitId}|${cursor}`)) {
      streak += 1;
      cursor = addDaysISO(cursor, -1);
    }
    return streak;
  };

  const completedHabitsToday = habits.filter((h) => habitLogSet.has(`${h.id}|${todayISO}`)).length;
  const maxActiveStreak = habits.reduce((acc, h) => Math.max(acc, getHabitStreak(h.id)), 0);

  // Keuangan & Aman Belanja Hari Ini
  const monthPrefix = getCurrentMonthPrefix(nowDate);
  const monthlyExpense = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.status === 'confirmed' &&
            t.occurredAt.startsWith(monthPrefix) &&
            (t.type === 'expense' || (t.type === 'transfer' && t.adminFee > 0))
        )
        .reduce((sum, t) => sum + (t.type === 'expense' ? t.amount + t.adminFee : t.adminFee), 0),
    [transactions, monthPrefix]
  );

  const todayExpense = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.status === 'confirmed' &&
            t.occurredAt.startsWith(todayISO) &&
            t.type === 'expense'
        )
        .reduce((sum, t) => sum + t.amount + t.adminFee, 0),
    [transactions, todayISO]
  );

  const remainingBudget = settings.monthlyBudget - monthlyExpense;
  const remainingDays = getRemainingDaysInMonth(nowDate);
  const safeDailySpend = Math.max(0, Math.floor(remainingBudget / remainingDays));
  const usedRatio = Math.min(1, monthlyExpense / Math.max(1, settings.monthlyBudget));
  const remainingPct = Math.max(0, Math.round((1 - usedRatio) * 100));
  const filledSegments = Math.round(usedRatio * GAUGE_SEGMENTS);
  const budgetTone =
    usedRatio >= 0.85 ? 'rose' : usedRatio >= 0.6 ? 'amber' : 'emerald';

  const pendingReviewCount = transactions.filter((t) => t.status === 'pending_review').length;

  const focusMinutesToday = focusSessions
    .filter((f) => f.startedAt.startsWith(todayISO))
    .reduce((sum, f) => sum + f.durationMinutes, 0);

  const courseNameById = (id: string | null) =>
    id ? courses.find((c) => c.id === id)?.name ?? 'Kuliah' : null;

  return (
    <div className="space-y-5">
      {/* Live Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-num text-xs font-semibold text-[var(--text-primary)] tracking-tight">
            {liveClockStr}
          </span>
          <span className="text-[var(--border-strong)]">/</span>
          <SyncBadge onClick={() => void syncNow()} />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenQuickCapture('transaction')}
            className="hidden sm:inline-flex items-center gap-2 h-8 px-3 rounded-lg surface hover:border-[var(--border-strong)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors tap-press"
          >
            <Search className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Quick Capture</span>
            <span className="kbd-chip">⌘K</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onNavigate('settings');
            }}
            aria-label="Pengaturan"
            className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg surface text-[var(--text-secondary)] hover:text-[var(--text-primary)] tap-press"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Greeting & Telemetry Meta */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[var(--text-secondary)]">{formatDateLongID(nowDate)}</p>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-[var(--text-primary)] mt-0.5 truncate">
            {getGreetingID(nowDate)}, {settings.name.split(' ')[0]}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-num text-[10px] tracking-wider uppercase text-[var(--text-secondary)]">
          <span className="px-2 py-1 rounded-md surface-elevated">
            {String(doneTasksCount).padStart(2, '0')}/{String(tasks.length).padStart(2, '0')} DONE
          </span>
          <span className="px-2 py-1 rounded-md surface-elevated text-[#10B981]">
            STREAK {maxActiveStreak}D
          </span>
          <span className="px-2 py-1 rounded-md surface-elevated">
            {focusMinutesToday}M FOCUS
          </span>
        </div>
      </header>

      {/* Akses cepat modul tambahan di Mobile */}
      <section className="grid grid-cols-3 gap-2 md:hidden">
        {[
          { tab: 'habits' as const, label: 'Habit', icon: Flame, meta: `${completedHabitsToday}/${habits.length}` },
          { tab: 'focus' as const, label: 'Fokus', icon: Timer, meta: `${focusMinutesToday}m` },
          { tab: 'notes' as const, label: 'Catatan', icon: FileText, meta: 'MD' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.tab}
              type="button"
              onClick={() => {
                triggerHaptic(6);
                onNavigate(item.tab);
              }}
              className="surface rounded-xl px-3 py-2.5 flex items-center justify-between gap-1 text-xs font-medium text-[var(--text-primary)] min-h-[44px] tap-press"
            >
              <span className="inline-flex items-center gap-1.5">
                <Icon className="w-3.5 h-3.5 text-[#10B981]" />
                <span>{item.label}</span>
              </span>
              <span className="font-num text-[10px] text-[var(--text-muted)]">{item.meta}</span>
            </button>
          );
        })}
      </section>

      {/* Asymmetric Bento Row 1: Class Telemetry (7) + Safe Daily Spend (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Hero Kelas Hari Ini */}
        <SpotlightCard className="lg:col-span-7 p-4 md:p-5">
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#10B981]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Kelas Hari Ini</h2>
              <span className="font-num text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                {todayCourses.length} SLOT
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 transition-colors"
            >
              Timeline <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {classHighlight ? (
            <div
              className={cn(
                'p-3.5 rounded-xl border mb-3.5',
                classHighlight.mode === 'ongoing'
                  ? 'border-[#10B981]/35 bg-[#10B981]/[0.07]'
                  : 'border-sky-500/25 bg-sky-500/[0.06]'
              )}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-num">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 font-semibold tracking-wider uppercase',
                    classHighlight.mode === 'ongoing' ? 'text-[#34D399]' : 'text-sky-400'
                  )}
                >
                  <span
                    className={cn(
                      'w-2 h-2 rounded-full',
                      classHighlight.mode === 'ongoing'
                        ? 'bg-[#10B981] animate-live-dot'
                        : 'bg-sky-400'
                    )}
                  />
                  {classHighlight.mode === 'ongoing' ? 'LIVE // BERLANGSUNG' : 'NEXT // COUNTDOWN'}
                </span>
                <span className="text-[var(--text-primary)] font-semibold">
                  {classHighlight.mode === 'ongoing'
                    ? `-${formatCountdown(classHighlight.remSec)}`
                    : `T-${formatCountdown(classHighlight.remSec)}`}
                </span>
              </div>

              <p className="text-base font-semibold text-[var(--text-primary)] mt-1.5 leading-snug">
                {classHighlight.course.name}
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 flex flex-wrap items-center gap-x-2">
                <span className="font-num text-[var(--text-primary)]">
                  {classHighlight.course.startTime}–{classHighlight.course.endTime} WIB
                </span>
                <span>·</span>
                <span>{classHighlight.course.room}</span>
                <span>·</span>
                <span className="font-num">{classHighlight.course.sks} SKS</span>
              </p>

              {classHighlight.mode === 'ongoing' && (
                <div className="mt-3">
                  <div className="flex justify-between font-num text-[10px] text-[var(--text-secondary)] mb-1">
                    <span>PROGRESS SESI</span>
                    <span className="text-[#34D399]">{classHighlight.pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#10B981] transition-all duration-500"
                      style={{ width: `${classHighlight.pct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3.5 rounded-xl surface-elevated mb-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="font-num text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  STATUS // FREE SLOT
                </p>
                <p className="text-sm font-medium text-[var(--text-primary)] mt-0.5">
                  Tidak ada kelas tersisa hari ini
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('focus')}
                className="px-3 py-1.5 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 text-xs font-medium text-[#34D399] tap-press"
              >
                Mulai Fokus
              </button>
            </div>
          )}

          {todayCourses.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {todayCourses.map((c) => {
                const isLive = classHighlight?.mode === 'ongoing' && classHighlight.course.id === c.id;
                return (
                  <div
                    key={c.id}
                    className={cn(
                      'flex items-center gap-2.5 p-2.5 rounded-lg surface-elevated transition-colors',
                      isLive && 'border-[#10B981]/40'
                    )}
                  >
                    <span
                      className="w-1 h-8 rounded-full shrink-0"
                      style={{ backgroundColor: c.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {c.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">{c.room}</p>
                    </div>
                    <span className="font-num text-[11px] text-[var(--text-primary)] shrink-0">
                      {c.startTime}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </SpotlightCard>

        {/* Hero Aman Belanja Hari Ini */}
        <SpotlightCard className="lg:col-span-5 p-4 md:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#10B981]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Aman Belanja Hari Ini
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1"
              >
                Dompet <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <AnimatedNumber
                value={safeDailySpend}
                formatter={(v) => formatRupiah(v)}
                className={cn(
                  'font-num text-2xl sm:text-3xl font-bold tracking-tight',
                  budgetTone === 'rose'
                    ? 'text-rose-400'
                    : budgetTone === 'amber'
                      ? 'text-amber-400'
                      : 'text-[#10B981]'
                )}
              />
              <span className="font-num text-[11px] text-[var(--text-secondary)]">
                {remainingDays} HARI LAGI
              </span>
            </div>

            {/* Segmented Budget Gauge */}
            <div className="space-y-1.5">
              <div className="flex justify-between font-num text-[10px] text-[var(--text-secondary)]">
                <span>TERPAKAI {formatRupiah(monthlyExpense)}</span>
                <span>SISA {remainingPct}%</span>
              </div>
              <div className="grid grid-cols-16 gap-1">
                {Array.from({ length: GAUGE_SEGMENTS }).map((_, i) => {
                  const active = i < filledSegments;
                  return (
                    <span
                      key={i}
                      className={cn(
                        'h-2 rounded-[2px] transition-colors duration-200',
                        active
                          ? budgetTone === 'rose'
                            ? 'bg-rose-500'
                            : budgetTone === 'amber'
                              ? 'bg-amber-400'
                              : 'bg-[#10B981]'
                          : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)]'
                      )}
                    />
                  );
                })}
              </div>
              <div className="flex justify-between font-num text-[10px] text-[var(--text-muted)]">
                <span>HARI INI: {formatRupiah(todayExpense)}</span>
                <span>TARGET: {formatRupiah(settings.monthlyBudget)}</span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
            {pendingReviewCount > 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:underline font-medium"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{pendingReviewCount} inbox perlu konfirmasi</span>
              </button>
            ) : (
              <span className="font-num text-[11px] text-[var(--text-secondary)]">
                SISA: {formatRupiah(Math.max(0, remainingBudget))}
              </span>
            )}
            <button
              type="button"
              onClick={() => onOpenQuickCapture('transaction')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] text-xs font-semibold tap-press"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" /> Catat
            </button>
          </div>
        </SpotlightCard>
      </div>

      {/* Asymmetric Bento Row 2: Top 3 Priorities (7) + Habits & Focus (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Top 3 Prioritas */}
        <SpotlightCard className="lg:col-span-7 p-4 md:p-5">
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2">
              <Pin className="w-4 h-4 text-[#10B981]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Top 3 Prioritas</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1"
            >
              Semua Tugas <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {top3Tasks.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
              Semua prioritas hari ini selesai.
              <button
                type="button"
                onClick={() => onOpenQuickCapture('task')}
                className="ml-2 text-[#10B981] font-semibold hover:underline"
              >
                + Tambah tugas
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {top3Tasks.map((task) => {
                const badge = getDeadlineBadge(task.dueDate, todayISO);
                const cName = courseNameById(task.courseId);
                const done = task.status === 'Selesai';
                return (
                  <div
                    key={task.id}
                    className="flex items-start gap-3 p-3 rounded-xl surface-elevated hover:border-[var(--border-strong)] transition-colors"
                  >
                    <TactileCheckbox
                      checked={done}
                      burst
                      onChange={() => {
                        triggerHaptic(10);
                        toggleTaskStatus(task.id);
                      }}
                      ariaLabel={`Tandai selesai ${task.title}`}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          'text-sm font-medium leading-snug transition-all duration-200',
                          done
                            ? 'text-[var(--text-muted)] line-through decoration-[#10B981]'
                            : 'text-[var(--text-primary)]'
                        )}
                      >
                        {task.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--text-secondary)]">
                        <span>{cName ?? task.category}</span>
                        <span>·</span>
                        <span className="font-num">{task.dueTime} WIB</span>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded font-num text-[10px] font-medium',
                            badge.tone === 'danger' && 'bg-rose-500/15 text-rose-400',
                            badge.tone === 'warn' && 'bg-amber-500/15 text-amber-400',
                            badge.tone === 'accent' && 'bg-[#10B981]/15 text-[#34D399]',
                            badge.tone === 'muted' && 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                          )}
                        >
                          {badge.label}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SpotlightCard>

        {/* Strip Habit Harian */}
        <SpotlightCard className="lg:col-span-5 p-4 md:p-5 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#10B981]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Strip Habit Harian
                </h2>
                <span className="font-num text-[10px] text-[#34D399]">
                  {completedHabitsToday}/{habits.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1"
              >
                Heatmap <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {habits.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-3">Belum ada habit aktif.</p>
            ) : (
              <div className="space-y-2">
                {habits.map((habit) => {
                  const done = habitLogSet.has(`${habit.id}|${todayISO}`);
                  const streak = getHabitStreak(habit.id);
                  return (
                    <div
                      key={habit.id}
                      onClick={() => {
                        triggerHaptic(10);
                        toggleHabitLog(habit.id, todayISO);
                      }}
                      className={cn(
                        'min-h-[46px] px-3 py-2 rounded-xl border cursor-pointer flex items-center justify-between gap-2.5 transition-colors tap-press',
                        done
                          ? 'border-[#10B981]/35 bg-[#10B981]/[0.08]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TactileCheckbox
                          size="sm"
                          checked={done}
                          burst
                          onChange={() => {
                            triggerHaptic(10);
                            toggleHabitLog(habit.id, todayISO);
                          }}
                          ariaLabel={`Centang ${habit.title}`}
                        />
                        <span
                          className={cn(
                            'text-xs font-medium truncate transition-colors',
                            done
                              ? 'text-[var(--text-secondary)] line-through decoration-[#10B981]/70'
                              : 'text-[var(--text-primary)]'
                          )}
                        >
                          {habit.title}
                        </span>
                      </div>
                      <span className="font-num text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-secondary)] shrink-0">
                        {streak}D
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </SpotlightCard>
      </div>
    </div>
  );
}
