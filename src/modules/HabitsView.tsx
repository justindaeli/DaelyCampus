import { useMemo, useState } from 'react';
import { Plus, Flame, Trophy, Trash2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { TactileCheckbox } from '@/components/ui/TactileCheckbox';
import { addDaysISO, cn, formatDateShortID, toLocalDateISO } from '@/lib/format';
import { triggerHaptic } from '@/lib/native';

interface HabitsViewProps {
  onNotify: (msg: string) => void;
}

const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function HabitsView({ onNotify }: HabitsViewProps) {
  const rawHabits = useAppStore((s) => s.habits);
  const rawHabitLogs = useAppStore((s) => s.habitLogs);
  const habits = useMemo(
    () => rawHabits.filter((h) => !h.deletedAt && !h.archived),
    [rawHabits]
  );
  const habitLogs = useMemo(
    () => rawHabitLogs.filter((l) => !l.deletedAt && l.completed),
    [rawHabitLogs]
  );

  const addHabit = useAppStore((s) => s.addHabit);
  const deleteHabit = useAppStore((s) => s.deleteHabit);
  const toggleHabitLog = useAppStore((s) => s.toggleHabitLog);

  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [targetDays, setTargetDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [color, setColor] = useState('#10B981');
  const [inspectedCell, setInspectedCell] = useState<{
    habitId: string;
    date: string;
    completed: boolean;
  } | null>(null);

  const todayISO = toLocalDateISO();

  // 28 hari terakhir (oldest -> newest)
  const last28Days = useMemo(() => {
    const arr: string[] = [];
    for (let i = 27; i >= 0; i -= 1) {
      arr.push(addDaysISO(todayISO, -i));
    }
    return arr;
  }, [todayISO]);

  const logSet = useMemo(
    () => new Set(habitLogs.map((l) => `${l.habitId}|${l.date}`)),
    [habitLogs]
  );

  const getCurrentStreak = (habitId: string): number => {
    let streak = 0;
    let cursor = logSet.has(`${habitId}|${todayISO}`) ? todayISO : addDaysISO(todayISO, -1);
    while (logSet.has(`${habitId}|${cursor}`)) {
      streak += 1;
      cursor = addDaysISO(cursor, -1);
    }
    return streak;
  };

  const getBestStreak = (habitId: string): number => {
    const dates = habitLogs
      .filter((l) => l.habitId === habitId)
      .map((l) => l.date)
      .sort();
    let best = 0;
    let current = 0;
    let prev: string | null = null;
    for (const d of dates) {
      if (prev && addDaysISO(prev, 1) === d) {
        current += 1;
      } else if (prev !== d) {
        current = 1;
      }
      best = Math.max(best, current);
      prev = d;
    }
    return best;
  };

  // Hitung intensitas warna bertingkat ala GitHub Contribution Graph berdasarkan panjang run berturut-turut
  const getCellIntensity = (habitId: string, date: string): number => {
    if (!logSet.has(`${habitId}|${date}`)) return 0;
    let run = 1;
    let cursor = addDaysISO(date, -1);
    while (run < 4 && logSet.has(`${habitId}|${cursor}`)) {
      run += 1;
      cursor = addDaysISO(cursor, -1);
    }
    return run; // 1..4
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addHabit({
      title: title.trim(),
      targetDays: targetDays.length > 0 ? targetDays : [0, 1, 2, 3, 4, 5, 6],
      color,
      archived: false,
    });
    setTitle('');
    setFormOpen(false);
    onNotify('Habit baru ditambahkan.');
  };

  const toggleDayChoice = (d: number) => {
    setTargetDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()
    );
  };

  const intensityOpacity = [0, 0.45, 0.65, 0.85, 1];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Habit & Rutinitas
          </h1>
          <p className="font-num text-xs text-[var(--text-secondary)] mt-0.5">
            CONTRIBUTION GRAPH · 28 HARI TERAKHIR
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFormOpen(true)}
          className="min-h-[38px] px-3.5 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] text-xs font-semibold inline-flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] tap-press"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" /> Habit Baru
        </button>
      </header>

      {habits.length === 0 ? (
        <div className="surface rounded-xl p-8 text-center text-xs text-[var(--text-secondary)]">
          Belum ada habit. Mulai bangun rutinitas harian pertama Anda.
        </div>
      ) : (
        <div className="space-y-3.5">
          {habits.map((habit) => {
            const doneToday = logSet.has(`${habit.id}|${todayISO}`);
            const streak = getCurrentStreak(habit.id);
            const best = getBestStreak(habit.id);
            const completed28 = last28Days.filter((d) => logSet.has(`${habit.id}|${d}`)).length;
            const activeTip = inspectedCell?.habitId === habit.id ? inspectedCell : null;

            return (
              <SpotlightCard key={habit.id} className="p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <TactileCheckbox
                      checked={doneToday}
                      burst
                      onChange={() => {
                        triggerHaptic(10);
                        toggleHabitLog(habit.id, todayISO);
                      }}
                      ariaLabel={`Centang ${habit.title}`}
                    />
                    <div className="min-w-0">
                      <h2
                        className={cn(
                          'text-sm font-semibold truncate transition-colors',
                          doneToday
                            ? 'text-[var(--text-secondary)] line-through decoration-[#10B981]'
                            : 'text-[var(--text-primary)]'
                        )}
                      >
                        {habit.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-2.5 mt-1 font-num text-[11px] text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1 text-[#34D399] font-semibold">
                          <Flame className="w-3.5 h-3.5" /> STREAK {streak}D
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Trophy className="w-3 h-3" /> BEST {best}D
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {completed28}/28 ({Math.round((completed28 / 28) * 100)}%)
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      deleteHabit(habit.id);
                      onNotify('Habit dihapus.');
                    }}
                    aria-label={`Hapus ${habit.title}`}
                    className="p-2 text-[var(--text-secondary)] hover:text-rose-400 tap-press"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Refined GitHub-style 28-day heatmap */}
                <div className="space-y-2">
                  <div className="grid grid-cols-14 sm:grid-cols-28 gap-1">
                    {last28Days.map((d) => {
                      const level = getCellIntensity(habit.id, d);
                      const completed = level > 0;
                      const isToday = d === todayISO;
                      const isSelected = activeTip?.date === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          onMouseEnter={() =>
                            setInspectedCell({ habitId: habit.id, date: d, completed })
                          }
                          onFocus={() =>
                            setInspectedCell({ habitId: habit.id, date: d, completed })
                          }
                          onClick={() => {
                            triggerHaptic(6);
                            toggleHabitLog(habit.id, d);
                            setInspectedCell({ habitId: habit.id, date: d, completed: !completed });
                          }}
                          aria-label={`${formatDateShortID(d)} — ${completed ? 'Selesai' : 'Belum'}`}
                          className={cn(
                            'aspect-square rounded-[4px] border transition-transform hover:scale-110 focus:outline-none',
                            completed
                              ? 'border-transparent'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]',
                            isToday && 'ring-1 ring-[var(--text-primary)]/50',
                            isSelected && 'ring-1 ring-[#34D399]'
                          )}
                          style={
                            completed
                              ? {
                                  backgroundColor: habit.color,
                                  opacity: intensityOpacity[level] ?? 1,
                                }
                              : undefined
                          }
                        />
                      );
                    })}
                  </div>

                  {/* Interactive Tooltip / Legend Footer */}
                  <div className="flex items-center justify-between gap-2 text-[10px] font-num text-[var(--text-muted)]">
                    <span>
                      {activeTip ? (
                        <span className="text-[var(--text-primary)]">
                          {formatDateShortID(activeTip.date)} ·{' '}
                          <span className={activeTip.completed ? 'text-[#34D399]' : 'text-[var(--text-muted)]'}>
                            {activeTip.completed ? 'SELESAI' : 'BELUM'}
                          </span>
                        </span>
                      ) : (
                        'HOVER / TAP KOTAK UNTUK DETAIL TANGGAL'
                      )}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span>LESS</span>
                      {[0, 1, 2, 3, 4].map((lv) => (
                        <span
                          key={lv}
                          className={cn(
                            'w-2.5 h-2.5 rounded-[2px]',
                            lv === 0 && 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)]'
                          )}
                          style={
                            lv > 0
                              ? { backgroundColor: habit.color, opacity: intensityOpacity[lv] }
                              : undefined
                          }
                        />
                      ))}
                      <span>MORE</span>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}

      <ResponsiveSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Tambah Habit Baru"
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Nama Habit</label>
            <input
              type="text"
              required
              placeholder="Misal: Baca buku 15 menit"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Target Hari</label>
            <div className="grid grid-cols-7 gap-1.5">
              {DAY_LABELS.map((lbl, idx) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => toggleDayChoice(idx)}
                  className={cn(
                    'min-h-[38px] rounded-md border text-xs font-medium tap-press',
                    targetDays.includes(idx)
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#34D399]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  )}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Warna Heatmap</label>
            <div className="flex gap-2">
              {['#10B981', '#38BDF8', '#F59E0B', '#A78BFA', '#F43F5E'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  className={cn(
                    'w-7 h-7 rounded-full border-2 tap-press',
                    color === hex ? 'border-white' : 'border-transparent'
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#10B981] text-[#041B11] font-semibold text-sm tap-press"
          >
            Simpan Habit
          </button>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
