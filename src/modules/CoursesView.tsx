import { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Bell,
  AlertTriangle,
  Pencil,
  Trash2,
  Check,
  MapPin,
  User,
  CalendarDays,
  ImageUp,
  LoaderCircle,
  ListTree,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import {
  DAY_NAMES_ID,
  type AttendanceStatus,
  type Course,
  type DayOfWeek,
} from '@/types';
import { cn, formatDateShortID, getTodayDayOfWeek, timeToMinutes } from '@/lib/format';
import { sendNativeNotification, triggerHaptic } from '@/lib/native';
import { analyzeScheduleImage, type ScheduleImageCourse } from '@/lib/supabase';

const DAYS: DayOfWeek[] = [1, 2, 3, 4, 5, 6];
const ACCENT_COLORS = ['#10B981', '#38BDF8', '#F59E0B', '#A78BFA', '#F43F5E', '#14B8A6'];

interface CoursesViewProps {
  onNotify: (msg: string) => void;
}

export function CoursesView({ onNotify }: CoursesViewProps) {
  const rawCourses = useAppStore((s) => s.courses);
  const rawAttendance = useAppStore((s) => s.attendance);
  const courses = useMemo(() => rawCourses.filter((c) => !c.deletedAt), [rawCourses]);
  const attendance = useMemo(() => rawAttendance.filter((a) => !a.deletedAt), [rawAttendance]);
  const reminderMinutes = useAppStore((s) => s.settings.classReminderMinutes);

  const addCourse = useAppStore((s) => s.addCourse);
  const updateCourse = useAppStore((s) => s.updateCourse);
  const deleteCourse = useAppStore((s) => s.deleteCourse);
  const recordAttendance = useAppStore((s) => s.recordAttendance);
  const deleteAttendance = useAppStore((s) => s.deleteAttendance);

  const todayDay = getTodayDayOfWeek();
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(() =>
    (todayDay >= 1 && todayDay <= 6 ? todayDay : 1) as DayOfWeek
  );
  const [desktopLayout, setDesktopLayout] = useState<'timeline' | 'weekly'>('timeline');

  const [formOpen, setFormOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [attendanceCourseId, setAttendanceCourseId] = useState<string | null>(null);
  const [scheduleDrafts, setScheduleDrafts] = useState<ScheduleImageCourse[]>([]);
  const [selectedDrafts, setSelectedDrafts] = useState<number[]>([]);
  const [scheduleAiBusy, setScheduleAiBusy] = useState(false);
  const [scheduleAiError, setScheduleAiError] = useState<string | null>(null);
  const scheduleImageInput = useRef<HTMLInputElement>(null);

  // Course form fields
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [day, setDay] = useState<DayOfWeek>(1);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('10:30');
  const [room, setRoom] = useState('');
  const [lecturer, setLecturer] = useState('');
  const [sks, setSks] = useState(3);
  const [maxAbsence, setMaxAbsence] = useState(3);
  const [color, setColor] = useState('#10B981');
  const [reminderEnabled, setReminderEnabled] = useState(true);

  const totalSks = useMemo(() => courses.reduce((sum, c) => sum + c.sks, 0), [courses]);

  const handleScheduleImage = async (file?: File) => {
    if (!file) return;
    setScheduleAiError(null);
    setScheduleAiBusy(true);
    try {
      const extracted = await analyzeScheduleImage(file);
      setScheduleDrafts(extracted);
      setSelectedDrafts(extracted.map((_, index) => index));
    } catch (error) {
      setScheduleAiError(error instanceof Error ? error.message : 'Gagal menganalisis gambar jadwal.');
    } finally {
      setScheduleAiBusy(false);
      if (scheduleImageInput.current) scheduleImageInput.current.value = '';
    }
  };

  const findMatchingCourse = (draft: ScheduleImageCourse) => {
    const normalize = (value: string) => value.trim().toLocaleLowerCase('id-ID');
    const codeMatches = draft.code
      ? courses.filter((course) => normalize(course.code) === normalize(draft.code))
      : [];
    const sameDayCodeMatches = codeMatches.filter((course) => course.day === draft.day);
    if (sameDayCodeMatches.length === 1) return sameDayCodeMatches[0];
    if (sameDayCodeMatches.length > 1) return undefined;
    if (codeMatches.length === 1) return codeMatches[0];
    if (codeMatches.length > 1) return undefined;

    const nameMatches = courses.filter((course) => normalize(course.name) === normalize(draft.name));
    const sameDayNameMatches = nameMatches.filter((course) => course.day === draft.day);
    if (sameDayNameMatches.length === 1) return sameDayNameMatches[0];
    if (sameDayNameMatches.length > 1) return undefined;
    return nameMatches.length === 1 ? nameMatches[0] : undefined;
  };

  const hasDraftConflict = (draft: ScheduleImageCourse, index: number) => {
    const start = timeToMinutes(draft.startTime);
    const end = timeToMinutes(draft.endTime);
    return courses.some((course) => {
      const matching = findMatchingCourse(draft);
      return (
        course.id !== matching?.id &&
        course.day === draft.day &&
        start < timeToMinutes(course.endTime) &&
        end > timeToMinutes(course.startTime)
      );
    }) || scheduleDrafts.some((other, otherIndex) =>
      otherIndex !== index &&
      selectedDrafts.includes(otherIndex) &&
      other.day === draft.day &&
      start < timeToMinutes(other.endTime) &&
      end > timeToMinutes(other.startTime)
    );
  };

  const applyScheduleDrafts = () => {
    let added = 0;
    let updated = 0;
    selectedDrafts.forEach((index) => {
      const draft = scheduleDrafts[index];
      if (!draft) return;
      const payload = {
        name: draft.name,
        code: draft.code.toUpperCase(),
        day: draft.day as DayOfWeek,
        startTime: draft.startTime,
        endTime: draft.endTime,
        room: draft.room || 'Ruang belum diisi',
        lecturer: draft.lecturer || '-',
        sks: draft.sks,
      };
      const existing = findMatchingCourse(draft);
      if (existing) {
        updateCourse(existing.id, payload);
        updated += 1;
      } else {
        addCourse({
          ...payload,
          color: ACCENT_COLORS[index % ACCENT_COLORS.length] ?? '#10B981',
          maxAbsence: 3,
          reminderEnabled: true,
        });
        added += 1;
      }
    });
    onNotify(`${added} mata kuliah ditambahkan, ${updated} jadwal diperbarui.`);
    setScheduleDrafts([]);
    setSelectedDrafts([]);
  };

  const getAbsenceStats = (course: Course) => {
    const records = attendance.filter((a) => a.courseId === course.id);
    const hadir = records.filter((r) => r.status === 'Hadir').length;
    const izin = records.filter((r) => r.status === 'Izin').length;
    const sakit = records.filter((r) => r.status === 'Sakit').length;
    const alfa = records.filter((r) => r.status === 'Alfa').length;
    const totalAbsent = izin + sakit + alfa;
    const remaining = Math.max(0, course.maxAbsence - totalAbsent);
    return { hadir, izin, sakit, alfa, totalAbsent, remaining, records };
  };

  const openAddForm = (presetDay?: DayOfWeek) => {
    setEditingCourse(null);
    setName('');
    setCode('');
    setDay(presetDay ?? selectedDay);
    setStartTime('08:00');
    setEndTime('10:30');
    setRoom('');
    setLecturer('');
    setSks(3);
    setMaxAbsence(3);
    setColor('#10B981');
    setReminderEnabled(true);
    setFormOpen(true);
  };

  const openEditForm = (course: Course) => {
    setEditingCourse(course);
    setName(course.name);
    setCode(course.code);
    setDay(course.day);
    setStartTime(course.startTime);
    setEndTime(course.endTime);
    setRoom(course.room);
    setLecturer(course.lecturer);
    setSks(course.sks);
    setMaxAbsence(course.maxAbsence);
    setColor(course.color);
    setReminderEnabled(course.reminderEnabled);
    setFormOpen(true);
  };

  const handleSubmitCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const payload = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      day,
      startTime,
      endTime,
      room: room.trim() || 'Ruang belum diisi',
      lecturer: lecturer.trim() || '-',
      sks: Math.max(1, Math.min(6, sks)),
      maxAbsence: Math.max(1, Math.min(10, maxAbsence)),
      color,
      reminderEnabled,
    };

    if (editingCourse) {
      updateCourse(editingCourse.id, payload);
      onNotify('Mata kuliah diperbarui.');
    } else {
      addCourse(payload);
      onNotify('Mata kuliah ditambahkan.');
    }
    setFormOpen(false);
  };

  const handleTestReminder = async (course: Course) => {
    const sent = await sendNativeNotification({
      title: `Pengingat Kelas (${reminderMinutes} menit lagi)`,
      body: `${course.name} • ${course.startTime}–${course.endTime} WIB di ${course.room}`,
    });
    onNotify(
      sent
        ? `Notifikasi pengingat untuk ${course.name} terkirim.`
        : `Pengingat lokal aktif (${reminderMinutes} menit sebelum ${course.startTime} WIB).`
    );
  };

  const attendanceCourse = courses.find((c) => c.id === attendanceCourseId) ?? null;

  const isCourseLive = (course: Course): boolean => {
    if (course.day !== todayDay) return false;
    const s = timeToMinutes(course.startTime);
    const e = timeToMinutes(course.endTime);
    return nowMinutes >= s && nowMinutes <= e;
  };

  const renderAttendanceMeter = (course: Course, stats: ReturnType<typeof getAbsenceStats>) => {
    const slots = Math.min(10, Math.max(1, course.maxAbsence));
    const isDanger = stats.totalAbsent >= course.maxAbsence;
    const isWarn = !isDanger && stats.remaining === 1;

    return (
      <div
        className={cn(
          'rounded-lg px-3 py-2 border flex items-center justify-between gap-2.5',
          isDanger
            ? 'border-rose-500/40 bg-rose-500/[0.08]'
            : isWarn
              ? 'border-amber-500/35 bg-amber-500/[0.07]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
        )}
      >
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 font-num text-[10px]">
            {(isDanger || isWarn) && (
              <AlertTriangle
                className={cn('w-3 h-3 shrink-0', isDanger ? 'text-rose-400' : 'text-amber-400')}
              />
            )}
            <span
              className={cn(
                'font-semibold',
                isDanger
                  ? 'text-rose-400'
                  : isWarn
                    ? 'text-amber-400'
                    : 'text-[var(--text-secondary)]'
              )}
            >
              ABSEN {stats.totalAbsent}/{course.maxAbsence}
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="text-[#34D399]">HADIR {stats.hadir}</span>
          </div>

          {/* Segmented Instrument Pill Blocks */}
          <div className="flex items-center gap-1">
            {Array.from({ length: slots }).map((_, idx) => {
              const used = idx < stats.totalAbsent;
              return (
                <span
                  key={idx}
                  className={cn(
                    'h-1.5 w-5 rounded-[2px] transition-colors',
                    used
                      ? isDanger
                        ? 'bg-rose-500'
                        : isWarn
                          ? 'bg-amber-400'
                          : 'bg-sky-400'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-strong)]'
                  )}
                />
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAttendanceCourseId(course.id)}
          className="px-2.5 py-1 rounded-md surface text-[11px] font-semibold text-[#10B981] hover:border-[#10B981]/50 shrink-0 tap-press"
        >
          Absensi
        </button>
      </div>
    );
  };

  const renderCourseCard = (course: Course) => {
    const stats = getAbsenceStats(course);
    const live = isCourseLive(course);

    return (
      <SpotlightCard
        key={course.id}
        className={cn('p-3.5', live && 'border-[#10B981]/45')}
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className="w-1 self-stretch rounded-full shrink-0 mt-0.5"
                style={{ backgroundColor: course.color }}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {live && (
                    <span className="inline-flex items-center gap-1 font-num text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[#10B981]/15 text-[#34D399]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-live-dot" />
                      LIVE
                    </span>
                  )}
                  {course.code && (
                    <span className="font-num text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                      {course.code}
                    </span>
                  )}
                  <span className="font-num text-[10px] text-[var(--text-muted)]">
                    {course.sks} SKS
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)] mt-1 leading-snug">
                  {course.name}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => openEditForm(course)}
                aria-label={`Edit ${course.name}`}
                className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] tap-press"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteCourse(course.id);
                  onNotify(`Mata kuliah ${course.name} dihapus.`);
                }}
                aria-label={`Hapus ${course.name}`}
                className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 tap-press"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-[var(--text-secondary)]">
            <p className="font-num text-[var(--text-primary)] sm:col-span-2">
              {course.startTime}–{course.endTime} WIB
            </p>
            <p className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
              <span className="truncate">{course.room}</span>
            </p>
            <p className="flex items-center gap-1.5 truncate">
              <User className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
              <span className="truncate">{course.lecturer}</span>
            </p>
          </div>

          {renderAttendanceMeter(course, stats)}

          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                recordAttendance(course.id, 'Hadir');
                onNotify(`Kehadiran ${course.name} tercatat.`);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg surface-elevated text-xs font-medium text-[var(--text-primary)] hover:border-[#10B981]/50 tap-press"
            >
              <Check className="w-3.5 h-3.5 text-[#10B981]" /> Hadir Hari Ini
            </button>

            <button
              type="button"
              onClick={() => void handleTestReminder(course)}
              className={cn(
                'inline-flex items-center gap-1 px-2 py-1.5 rounded-md font-num text-[11px] transition-colors tap-press',
                course.reminderEnabled
                  ? 'text-[#34D399] hover:bg-[#10B981]/10'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
              )}
              title={`Uji notifikasi ${reminderMinutes} menit sebelum kelas`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>-{reminderMinutes}M</span>
            </button>
          </div>
        </div>
      </SpotlightCard>
    );
  };

  const timelineCourses = useMemo(
    () =>
      courses
        .filter((c) => c.day === selectedDay)
        .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)),
    [courses, selectedDay]
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Jadwal Kuliah & Absensi
          </h1>
          <p className="font-num text-xs text-[var(--text-secondary)] mt-0.5">
            {courses.length} MATKUL · {totalSks} SKS TERDAFTAR
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={scheduleImageInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => void handleScheduleImage(event.target.files?.[0])}
          />
          <div className="hidden md:block">
            <SegmentedControl
              layoutId="course-layout-mode"
              size="sm"
              value={desktopLayout}
              onChange={setDesktopLayout}
              options={[
                { value: 'timeline', label: 'Timeline', icon: <ListTree className="w-3.5 h-3.5" /> },
                { value: 'weekly', label: 'Grid Mingguan', icon: <CalendarDays className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>
          <button
            type="button"
            onClick={() => scheduleImageInput.current?.click()}
            disabled={scheduleAiBusy}
            className="min-h-[38px] px-3 rounded-lg surface text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#10B981]/50 disabled:opacity-60 tap-press"
          >
            {scheduleAiBusy
              ? <LoaderCircle className="w-4 h-4 animate-spin" />
              : <ImageUp className="w-4 h-4" />}
            {scheduleAiBusy ? 'Membaca...' : 'Baca Foto dengan AI'}
          </button>
          <button
            type="button"
            onClick={() => openAddForm()}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] text-xs font-semibold inline-flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] tap-press"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Tambah Matkul
          </button>
        </div>
      </header>

      <p className="text-[11px] text-[var(--text-muted)] -mt-3">
        Gambar jadwal dikirim ke Google Gemini untuk dianalisis. Pastikan Anda sudah masuk ke akun sinkronisasi.
      </p>
      {scheduleAiError && (
        <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {scheduleAiError}
        </div>
      )}
      {scheduleDrafts.length > 0 && (
        <section className="surface rounded-xl p-4 space-y-3" aria-label="Pratinjau hasil pembacaan jadwal">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Periksa jadwal yang terbaca</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Jadwal dengan kode atau nama yang sama akan memperbarui jadwal tersimpan.
              </p>
            </div>
            <button
              type="button"
              onClick={applyScheduleDrafts}
              disabled={selectedDrafts.length === 0}
              className="min-h-[36px] px-3 rounded-lg bg-[#10B981] text-[#041B11] text-xs font-semibold disabled:opacity-50"
            >
              Terapkan {selectedDrafts.length} pilihan
            </button>
          </div>
          <div className="space-y-2">
            {scheduleDrafts.map((draft, index) => {
              const matching = findMatchingCourse(draft);
              const conflict = hasDraftConflict(draft, index);
              return (
                <label key={`${draft.code}-${draft.day}-${index}`} className="flex items-start gap-3 rounded-lg border border-[var(--border-subtle)] p-3">
                  <input
                    type="checkbox"
                    checked={selectedDrafts.includes(index)}
                    onChange={(event) => setSelectedDrafts((selected) =>
                      event.target.checked
                        ? [...selected, index]
                        : selected.filter((item) => item !== index)
                    )}
                    className="mt-1 accent-[#10B981]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      {draft.name}
                      {matching && <span className="text-[10px] text-sky-300">Akan diperbarui</span>}
                      {conflict && <span className="text-[10px] text-amber-300">Periksa bentrok</span>}
                    </span>
                    <span className="mt-1 block text-[11px] text-[var(--text-secondary)]">
                      {draft.code && `${draft.code} · `}{DAY_NAMES_ID[draft.day as DayOfWeek]} · {draft.startTime}–{draft.endTime}
                      {draft.room && ` · ${draft.room}`}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>
      )}

      {/* Shared-Element Day Picker (always on Mobile, and in Timeline mode on Desktop) */}
      <div className={cn(desktopLayout === 'weekly' && 'md:hidden')}>
        <SegmentedControl
          layoutId="course-day-picker"
          accent="emerald"
          size="sm"
          value={String(selectedDay)}
          onChange={(v) => setSelectedDay(Number(v) as DayOfWeek)}
          className="w-full"
          options={DAYS.map((d) => ({
            value: String(d),
            label: DAY_NAMES_ID[d].slice(0, 3),
            badge: courses.filter((c) => c.day === d).length,
          }))}
        />
      </div>

      {/* Vertical Timeline View (Mobile always + Desktop when timeline mode active) */}
      <div className={cn(desktopLayout === 'weekly' && 'md:hidden')}>
        {timelineCourses.length === 0 ? (
          <div className="surface rounded-xl p-8 text-center text-xs text-[var(--text-secondary)]">
            Tidak ada kuliah pada hari {DAY_NAMES_ID[selectedDay]}.
          </div>
        ) : (
          <div className="relative pl-5 sm:pl-20 space-y-3.5">
            {/* Vertical timeline rail */}
            <div
              aria-hidden="true"
              className="absolute left-[7px] sm:left-[68px] top-3 bottom-3 w-px bg-[var(--border-strong)]"
            />
            {timelineCourses.map((course) => {
              const live = isCourseLive(course);
              return (
                <div key={course.id} className="relative">
                  {/* Desktop left time label */}
                  <span className="hidden sm:block absolute -left-20 top-4 w-14 text-right font-num text-xs font-semibold text-[var(--text-secondary)]">
                    {course.startTime}
                  </span>
                  {/* Timeline marker dot */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute -left-[17px] sm:-left-[16px] top-5 w-2.5 h-2.5 rounded-full border-2 border-[var(--bg-canvas)]',
                      live ? 'bg-[#10B981] animate-live-dot ring-4 ring-[#10B981]/20' : ''
                    )}
                    style={!live ? { backgroundColor: course.color } : undefined}
                  />
                  {renderCourseCard(course)}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Weekly Grid */}
      {desktopLayout === 'weekly' && (
        <div className="hidden md:grid grid-cols-2 xl:grid-cols-3 gap-4">
          {DAYS.map((d) => {
            const dayCourses = courses
              .filter((c) => c.day === d)
              .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
            const isTodayCol = d === todayDay;
            return (
              <div key={d} className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <h2
                      className={cn(
                        'font-num text-xs font-semibold uppercase tracking-wider',
                        isTodayCol ? 'text-[#34D399]' : 'text-[var(--text-secondary)]'
                      )}
                    >
                      {DAY_NAMES_ID[d]}
                    </h2>
                    {isTodayCol && (
                      <span className="font-num text-[9px] px-1.5 py-0.5 rounded bg-[#10B981]/15 text-[#34D399]">
                        TODAY
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddForm(d)}
                    className="text-[11px] text-[var(--text-secondary)] hover:text-[#10B981]"
                  >
                    + Tambah
                  </button>
                </div>
                {dayCourses.length === 0 ? (
                  <div className="surface rounded-xl p-4 text-xs text-[var(--text-muted)] border-dashed">
                    Kosong
                  </div>
                ) : (
                  <div className="space-y-2.5">{dayCourses.map(renderCourseCard)}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Matkul */}
      <ResponsiveSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingCourse ? 'Edit Mata Kuliah' : 'Tambah Mata Kuliah'}
      >
        <form onSubmit={handleSubmitCourse} className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Nama Matkul</label>
              <input
                type="text"
                required
                placeholder="Misal: Struktur Data"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Kode</label>
              <input
                type="text"
                placeholder="IF2110"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full h-11 px-3 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Hari</label>
              <select
                value={day}
                onChange={(e) => setDay(Number(e.target.value) as DayOfWeek)}
                className="w-full h-11 px-2.5 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {DAY_NAMES_ID[d]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Mulai</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full h-11 px-2.5 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Selesai</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full h-11 px-2.5 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Ruangan / Link</label>
              <input
                type="text"
                placeholder="Gedung B R.201 / Zoom"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Dosen</label>
              <input
                type="text"
                placeholder="Nama dosen pengampu"
                value={lecturer}
                onChange={(e) => setLecturer(e.target.value)}
                className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">SKS</label>
              <input
                type="number"
                min={1}
                max={6}
                value={sks}
                onChange={(e) => setSks(Number(e.target.value))}
                className="w-full h-11 px-3 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Batas Maks. Absen
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={maxAbsence}
                onChange={(e) => setMaxAbsence(Number(e.target.value))}
                className="w-full h-11 px-3 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Warna Label</label>
            <div className="flex items-center gap-2">
              {ACCENT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  className={cn(
                    'w-7 h-7 rounded-full border-2 transition-transform tap-press',
                    color === hex ? 'border-white scale-110' : 'border-transparent'
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] pt-1">
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="accent-[#10B981] w-4 h-4"
            />
            <span>Aktifkan pengingat {reminderMinutes} menit sebelum kelas</span>
          </label>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] font-semibold text-sm tap-press"
          >
            {editingCourse ? 'Simpan Perubahan' : 'Tambah Mata Kuliah'}
          </button>
        </form>
      </ResponsiveSheet>

      {/* Sheet Tracker Absensi */}
      <ResponsiveSheet
        open={Boolean(attendanceCourse)}
        onClose={() => setAttendanceCourseId(null)}
        title={attendanceCourse ? `Absensi: ${attendanceCourse.name}` : 'Absensi'}
        subtitle={
          attendanceCourse
            ? `BATAS MAKS. KETIDAKHADIRAN: ${attendanceCourse.maxAbsence}X`
            : undefined
        }
      >
        {attendanceCourse && (() => {
          const stats = getAbsenceStats(attendanceCourse);
          const statuses: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alfa'];
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  ['Hadir', stats.hadir, 'text-[#34D399]'],
                  ['Izin', stats.izin, 'text-sky-400'],
                  ['Sakit', stats.sakit, 'text-amber-400'],
                  ['Alfa', stats.alfa, 'text-rose-400'],
                ].map(([label, val, cls]) => (
                  <div key={String(label)} className="surface-elevated rounded-lg p-2.5">
                    <p className="text-[11px] text-[var(--text-secondary)]">{label}</p>
                    <p className={cn('font-num text-lg font-semibold mt-0.5', String(cls))}>{val}</p>
                  </div>
                ))}
              </div>

              <div>
                <p className="text-xs text-[var(--text-secondary)] mb-2">Catat pertemuan hari ini:</p>
                <div className="grid grid-cols-4 gap-2">
                  {statuses.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        recordAttendance(attendanceCourse.id, st);
                        onNotify(`Status ${st} tercatat untuk ${attendanceCourse.name}.`);
                      }}
                      className="min-h-[42px] rounded-lg surface-elevated hover:border-[#10B981] text-xs font-medium text-[var(--text-primary)] tap-press"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-num text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Riwayat Absensi
                </p>
                {stats.records.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">Belum ada catatan.</p>
                ) : (
                  stats.records.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg surface-elevated text-xs"
                    >
                      <div>
                        <span className="font-num text-[var(--text-primary)]">
                          {formatDateShortID(rec.date)}
                        </span>
                        <span className="ml-2 font-medium text-[#34D399]">{rec.status}</span>
                        {rec.note && (
                          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{rec.note}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteAttendance(rec.id)}
                        className="text-[var(--text-secondary)] hover:text-rose-400 p-1"
                        aria-label="Hapus riwayat"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })()}
      </ResponsiveSheet>
    </div>
  );
}
