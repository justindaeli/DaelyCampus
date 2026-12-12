import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Play, Pause, RotateCcw, CheckCircle2, Lock, Maximize2, Minimize2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { addDaysISO, cn, formatTime24WIB, toLocalDateISO } from '@/lib/format';
import { releaseWakeLock, requestWakeLock, sendNativeNotification, triggerHaptic } from '@/lib/native';

interface FocusViewProps {
  onNotify: (msg: string) => void;
  zenMode?: boolean;
  onToggleZenMode?: () => void;
}

type FocusPhase = 'focus' | 'break';

const RING_RADIUS = 112;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const TICK_COUNT = 60;

export function FocusView({ onNotify, zenMode = false, onToggleZenMode }: FocusViewProps) {
  const prefersReduced = useReducedMotion();
  const rawTasks = useAppStore((s) => s.tasks);
  const rawFocusSessions = useAppStore((s) => s.focusSessions);
  const tasks = useMemo(
    () => rawTasks.filter((t) => !t.deletedAt && t.status !== 'Selesai'),
    [rawTasks]
  );
  const focusSessions = useMemo(
    () => rawFocusSessions.filter((f) => !f.deletedAt && f.completed),
    [rawFocusSessions]
  );
  const addFocusSession = useAppStore((s) => s.addFocusSession);

  const [presetKey, setPresetKey] = useState<'25' | '50' | 'custom'>('25');
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [phase, setPhase] = useState<FocusPhase>('focus');
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');

  const [running, setRunning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const endTimestampRef = useRef<number | null>(null);
  const startedAtIsoRef = useRef<string | null>(null);

  const applyPreset = (fMin: number, bMin: number, key: '25' | '50' | 'custom') => {
    setRunning(false);
    endTimestampRef.current = null;
    void releaseWakeLock().then(() => setWakeLockActive(false));
    setPresetKey(key);
    setFocusMinutes(fMin);
    setBreakMinutes(bMin);
    setPhase('focus');
    setRemainingSeconds(fMin * 60);
  };

  useEffect(() => {
    if (!running) return;

    const tick = () => {
      if (!endTimestampRef.current) return;
      const diffSec = Math.max(0, Math.ceil((endTimestampRef.current - Date.now()) / 1000));
      setRemainingSeconds(diffSec);

      if (diffSec <= 0) {
        setRunning(false);
        endTimestampRef.current = null;
        void releaseWakeLock().then(() => setWakeLockActive(false));
        triggerHaptic(30);

        if (phase === 'focus') {
          const linkedTask = tasks.find((t) => t.id === linkedTaskId);
          addFocusSession({
            taskId: linkedTask?.id ?? null,
            taskTitle: linkedTask?.title ?? 'Sesi Deep Work',
            durationMinutes: focusMinutes,
            startedAt: startedAtIsoRef.current ?? new Date().toISOString(),
            endedAt: new Date().toISOString(),
            completed: true,
          });

          void sendNativeNotification({
            title: 'Sesi Fokus Selesai',
            body: `${focusMinutes} menit fokus selesai. Saatnya istirahat ${breakMinutes} menit.`,
          });
          onNotify(`Sesi fokus ${focusMinutes} menit tercatat!`);
          setPhase('break');
          setRemainingSeconds(breakMinutes * 60);
        } else {
          void sendNativeNotification({
            title: 'Istirahat Selesai',
            body: 'Siap kembali ke sesi fokus berikutnya.',
          });
          onNotify('Istirahat selesai. Siap lanjut fokus.');
          setPhase('focus');
          setRemainingSeconds(focusMinutes * 60);
        }
      }
    };

    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [running, phase, focusMinutes, breakMinutes, linkedTaskId, tasks, addFocusSession, onNotify]);

  useEffect(() => {
    return () => {
      void releaseWakeLock();
    };
  }, []);

  const handleStartPause = async () => {
    if (running) {
      setRunning(false);
      endTimestampRef.current = null;
      await releaseWakeLock();
      setWakeLockActive(false);
      return;
    }

    endTimestampRef.current = Date.now() + remainingSeconds * 1000;
    if (!startedAtIsoRef.current) {
      startedAtIsoRef.current = new Date().toISOString();
    }
    setRunning(true);
    const locked = await requestWakeLock();
    setWakeLockActive(locked);
    triggerHaptic(10);
  };

  const handleReset = async () => {
    setRunning(false);
    endTimestampRef.current = null;
    startedAtIsoRef.current = null;
    await releaseWakeLock();
    setWakeLockActive(false);
    setRemainingSeconds((phase === 'focus' ? focusMinutes : breakMinutes) * 60);
  };

  const totalPhaseSeconds = Math.max(1, (phase === 'focus' ? focusMinutes : breakMinutes) * 60);
  const progress = Math.min(1, Math.max(0, 1 - remainingSeconds / totalPhaseSeconds));
  const strokeOffset = RING_CIRCUMFERENCE * (1 - progress);

  const mm = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const ss = String(remainingSeconds % 60).padStart(2, '0');

  const todayISO = toLocalDateISO();
  const weekCutoff = addDaysISO(todayISO, -6);

  const todayMinutes = useMemo(
    () =>
      focusSessions
        .filter((f) => f.startedAt.startsWith(todayISO))
        .reduce((sum, f) => sum + f.durationMinutes, 0),
    [focusSessions, todayISO]
  );

  const weeklyMinutes = useMemo(
    () =>
      focusSessions
        .filter((f) => f.startedAt.slice(0, 10) >= weekCutoff)
        .reduce((sum, f) => sum + f.durationMinutes, 0),
    [focusSessions, weekCutoff]
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Focus Mode (Pomodoro & Deep Work)
          </h1>
          <p className="font-num text-xs text-[var(--text-secondary)] mt-0.5">
            PRECISION INSTRUMENT TIMER · TIMESTAMP-SYNCED
          </p>
        </div>

        {onToggleZenMode && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onToggleZenMode();
            }}
            className={cn(
              'min-h-[38px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 tap-press',
              zenMode
                ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#34D399]'
                : 'surface text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            )}
          >
            {zenMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{zenMode ? 'Keluar Zen' : 'Zen / Full Focus'}</span>
            {zenMode && <span className="hidden md:inline kbd-chip ml-1">ESC</span>}
          </button>
        )}
      </header>

      <div className={cn('grid grid-cols-1 gap-4', !zenMode && 'lg:grid-cols-12')}>
        {/* Circular Precision Instrument Timer */}
        <SpotlightCard
          className={cn(
            'p-6 sm:p-8 flex flex-col items-center text-center space-y-6',
            zenMode ? 'max-w-xl w-full mx-auto' : 'lg:col-span-7'
          )}
        >
          {/* Presets */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <SegmentedControl
              layoutId="focus-preset"
              size="sm"
              value={presetKey}
              onChange={(val) => {
                if (val === '25') applyPreset(25, 5, '25');
                if (val === '50') applyPreset(50, 10, '50');
                if (val === 'custom') setPresetKey('custom');
              }}
              options={[
                { value: '25', label: '25 / 5' },
                { value: '50', label: '50 / 10' },
                { value: 'custom', label: 'Custom' },
              ]}
            />

            {presetKey === 'custom' && (
              <div className="flex items-center gap-1.5 px-2.5 h-9 rounded-lg surface-elevated text-xs">
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={focusMinutes}
                  onChange={(e) => {
                    const val = Math.max(5, Math.min(120, Number(e.target.value) || 25));
                    applyPreset(val, breakMinutes, 'custom');
                  }}
                  className="w-12 bg-transparent font-num text-center text-[var(--text-primary)] focus:outline-none"
                />
                <span className="font-num text-[var(--text-muted)]">MIN</span>
              </div>
            )}
          </div>

          {/* Circular Precision Ring SVG */}
          <div className="relative w-[264px] h-[264px] sm:w-[292px] sm:h-[292px] flex items-center justify-center select-none">
            {/* Ambient subtle breathing glow behind ring when active */}
            {running && !prefersReduced && (
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0.25, scale: 0.94 }}
                animate={{ opacity: [0.22, 0.45, 0.22], scale: [0.95, 1.03, 0.95] }}
                transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute inset-6 rounded-full"
                style={{
                  background:
                    phase === 'focus'
                      ? 'radial-gradient(circle, rgba(16,185,129,0.22) 0%, transparent 70%)'
                      : 'radial-gradient(circle, rgba(56,189,248,0.20) 0%, transparent 70%)',
                }}
              />
            )}

            <svg
              viewBox="0 0 280 280"
              className="w-full h-full -rotate-90"
              aria-hidden="true"
            >
              {/* 60 subtle instrument tick marks around the perimeter */}
              {Array.from({ length: TICK_COUNT }).map((_, i) => {
                const angle = (i / TICK_COUNT) * 360;
                const isMajor = i % 5 === 0;
                const rOuter = 132;
                const rInner = isMajor ? 123 : 127;
                const rad = (angle * Math.PI) / 180;
                const x1 = 140 + rInner * Math.cos(rad);
                const y1 = 140 + rInner * Math.sin(rad);
                const x2 = 140 + rOuter * Math.cos(rad);
                const y2 = 140 + rOuter * Math.sin(rad);
                return (
                  <line
                    key={i}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="currentColor"
                    strokeWidth={isMajor ? 1.5 : 1}
                    className={
                      isMajor
                        ? 'text-[var(--text-secondary)] opacity-55'
                        : 'text-[var(--text-muted)] opacity-25'
                    }
                  />
                );
              })}

              {/* Base track ring */}
              <circle
                cx="140"
                cy="140"
                r={RING_RADIUS}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth="5"
              />

              {/* Progress arc */}
              <circle
                cx="140"
                cy="140"
                r={RING_RADIUS}
                fill="none"
                stroke={phase === 'focus' ? '#10B981' : '#38BDF8'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeOffset}
                className="transition-[stroke-dashoffset] duration-300 ease-out"
              />
            </svg>

            {/* Center readout */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={cn(
                  'font-num text-[10px] uppercase tracking-[0.2em] font-semibold inline-flex items-center gap-1.5',
                  phase === 'focus' ? 'text-[#34D399]' : 'text-sky-400'
                )}
              >
                {running && (
                  <span
                    className={cn(
                      'w-1.5 h-1.5 rounded-full animate-live-dot',
                      phase === 'focus' ? 'bg-[#10B981]' : 'bg-sky-400'
                    )}
                  />
                )}
                {phase === 'focus' ? 'DEEP WORK' : 'ISTIRAHAT'}
              </span>
              <div className="font-num text-5xl sm:text-6xl font-bold tracking-tight text-[var(--text-primary)] mt-1">
                {mm}:{ss}
              </div>
              <span className="font-num text-[10px] text-[var(--text-muted)] mt-1.5">
                {Math.round(progress * 100)}% COMPLETE
              </span>
            </div>
          </div>

          {/* Linked task selector */}
          <div className="w-full max-w-sm">
            <label className="block font-num text-[10px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 text-left">
              Kaitkan Tugas Aktif (Opsional)
            </label>
            <select
              value={linkedTaskId}
              onChange={(e) => setLinkedTaskId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg surface-elevated text-xs text-[var(--text-primary)]"
            >
              <option value="">Sesi Deep Work Umum</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void handleStartPause()}
              className="min-h-[44px] px-7 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] font-semibold text-sm inline-flex items-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] tap-press"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{running ? 'Jeda' : 'Mulai Fokus'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleReset()}
              aria-label="Reset timer"
              className="min-h-[44px] min-w-[44px] rounded-lg surface-elevated text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center tap-press"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {wakeLockActive && (
            <p className="font-num text-[10px] text-[#34D399] inline-flex items-center gap-1">
              <Lock className="w-3 h-3" /> SCREEN WAKE LOCK ACTIVE
            </p>
          )}
        </SpotlightCard>

        {/* Stats & History (hidden in Zen Mode) */}
        {!zenMode && (
          <section className="lg:col-span-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <SpotlightCard className="p-4">
                <p className="font-num text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                  FOKUS HARI INI
                </p>
                <p className="font-num text-2xl font-bold text-[#34D399] mt-1">
                  {todayMinutes}{' '}
                  <span className="text-xs font-sans font-normal text-[var(--text-secondary)]">
                    mnt
                  </span>
                </p>
              </SpotlightCard>
              <SpotlightCard className="p-4">
                <p className="font-num text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                  7 HARI TERAKHIR
                </p>
                <p className="font-num text-2xl font-bold text-[var(--text-primary)] mt-1">
                  {(weeklyMinutes / 60).toFixed(1)}{' '}
                  <span className="text-xs font-sans font-normal text-[var(--text-secondary)]">
                    jam
                  </span>
                </p>
              </SpotlightCard>
            </div>

            <SpotlightCard className="p-4 space-y-2.5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Sesi Terakhir</h2>
              {focusSessions.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] py-3">Belum ada sesi tercatat.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {focusSessions.slice(0, 10).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg surface-elevated text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                        <span className="truncate text-[var(--text-primary)]">{s.taskTitle}</span>
                      </div>
                      <div className="text-right shrink-0 font-num">
                        <span className="text-[#34D399] font-semibold">{s.durationMinutes}m</span>
                        <span className="block text-[10px] text-[var(--text-muted)]">
                          {formatTime24WIB(s.endedAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SpotlightCard>
          </section>
        )}
      </div>
    </div>
  );
}
