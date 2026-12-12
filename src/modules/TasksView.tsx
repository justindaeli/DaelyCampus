import { useMemo, useState } from 'react';
import {
  Plus,
  LayoutList,
  Columns3,
  Pin,
  Trash2,
  Pencil,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { TactileCheckbox } from '@/components/ui/TactileCheckbox';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type {
  SubtaskItem,
  TaskCategory,
  TaskItem,
  TaskPriority,
  TaskStatus,
  TaskType,
} from '@/types';
import { cn, generateId, getDeadlineBadge, toLocalDateISO } from '@/lib/format';
import { triggerHaptic } from '@/lib/native';

interface TasksViewProps {
  onNotify: (msg: string) => void;
}

const STATUSES: TaskStatus[] = ['Todo', 'Dikerjakan', 'Selesai'];
const TASK_TYPES: TaskType[] = ['Tugas', 'Praktikum', 'Laporan', 'Kuis', 'UTS/UAS'];
const CATEGORIES: TaskCategory[] = ['Kuliah', 'Organisasi/UKM', 'Project Pribadi', 'Personal'];

export function TasksView({ onNotify }: TasksViewProps) {
  const rawTasks = useAppStore((s) => s.tasks);
  const rawCourses = useAppStore((s) => s.courses);
  const tasks = useMemo(() => rawTasks.filter((t) => !t.deletedAt), [rawTasks]);
  const courses = useMemo(() => rawCourses.filter((c) => !c.deletedAt), [rawCourses]);

  const addTask = useAppStore((s) => s.addTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const toggleTaskStatus = useAppStore((s) => s.toggleTaskStatus);
  const toggleTaskPin = useAppStore((s) => s.toggleTaskPin);
  const toggleSubtask = useAppStore((s) => s.toggleSubtask);

  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [filterCourse, setFilterCourse] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState('');
  const [category, setCategory] = useState<TaskCategory>('Kuliah');
  const [type, setType] = useState<TaskType>('Tugas');
  const [priority, setPriority] = useState<TaskPriority>('Sedang');
  const [status, setStatus] = useState<TaskStatus>('Todo');
  const [dueDate, setDueDate] = useState(toLocalDateISO());
  const [dueTime, setDueTime] = useState('23:59');
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([]);
  const [newSubtask, setNewSubtask] = useState('');

  const todayISO = toLocalDateISO();

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (filterCourse !== 'all') {
          if (filterCourse === 'non-course' && t.courseId !== null) return false;
          if (filterCourse !== 'non-course' && t.courseId !== filterCourse) return false;
        }
        if (filterStatus !== 'all' && t.status !== filterStatus) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'Selesai' && b.status !== 'Selesai') return 1;
        if (a.status !== 'Selesai' && b.status === 'Selesai') return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [tasks, filterCourse, filterStatus]);

  const openAddForm = (presetStatus: TaskStatus = 'Todo') => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setCourseId('');
    setCategory('Kuliah');
    setType('Tugas');
    setPriority('Sedang');
    setStatus(presetStatus);
    setDueDate(toLocalDateISO());
    setDueTime('23:59');
    setSubtasks([]);
    setNewSubtask('');
    setFormOpen(true);
  };

  const openEditForm = (task: TaskItem) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description);
    setCourseId(task.courseId ?? '');
    setCategory(task.category);
    setType(task.type);
    setPriority(task.priority);
    setStatus(task.status);
    setDueDate(task.dueDate);
    setDueTime(task.dueTime);
    setSubtasks(task.subtasks);
    setNewSubtask('');
    setFormOpen(true);
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      description: description.trim(),
      courseId: courseId || null,
      category: courseId ? ('Kuliah' as TaskCategory) : category,
      type,
      priority,
      status,
      dueDate,
      dueTime,
      pinnedToday: editingTask?.pinnedToday ?? false,
      subtasks,
    };

    if (editingTask) {
      updateTask(editingTask.id, payload);
      onNotify('Tugas diperbarui.');
    } else {
      addTask(payload);
      onNotify('Tugas baru dibuat.');
    }
    setFormOpen(false);
  };

  const addSubtaskDraft = () => {
    if (!newSubtask.trim()) return;
    setSubtasks((prev) => [...prev, { id: generateId('st'), title: newSubtask.trim(), done: false }]);
    setNewSubtask('');
  };

  const getCourseName = (id: string | null) =>
    id ? courses.find((c) => c.id === id)?.name ?? 'Kuliah' : null;

  const renderTaskCard = (task: TaskItem) => {
    const badge = getDeadlineBadge(task.dueDate, todayISO);
    const cName = getCourseName(task.courseId);
    const doneSub = task.subtasks.filter((s) => s.done).length;
    const isDone = task.status === 'Selesai';

    return (
      <SpotlightCard
        key={task.id}
        className={cn('p-3.5 transition-opacity', isDone && 'opacity-70')}
      >
        <div className="space-y-2.5">
          <div className="flex items-start gap-2.5">
            <TactileCheckbox
              checked={isDone}
              burst={task.pinnedToday}
              onChange={() => {
                triggerHaptic(10);
                toggleTaskStatus(task.id);
              }}
              ariaLabel={`Ubah status ${task.title}`}
              className="mt-0.5"
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className="font-num text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)] font-medium">
                  {task.type}
                </span>
                <span
                  className={cn(
                    'font-num text-[10px] px-1.5 py-0.5 rounded font-medium',
                    task.priority === 'Tinggi' && 'bg-rose-500/15 text-rose-400',
                    task.priority === 'Sedang' && 'bg-amber-500/15 text-amber-400',
                    task.priority === 'Rendah' && 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  )}
                >
                  {task.priority}
                </span>
                <span
                  className={cn(
                    'font-num text-[10px] px-1.5 py-0.5 rounded font-medium',
                    badge.tone === 'danger' && 'bg-rose-500/15 text-rose-400',
                    badge.tone === 'warn' && 'bg-amber-500/15 text-amber-400',
                    badge.tone === 'accent' && 'bg-[#10B981]/15 text-[#34D399]',
                    badge.tone === 'muted' && 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  )}
                >
                  {badge.label}
                </span>
              </div>

              <p
                className={cn(
                  'text-sm font-medium leading-snug transition-colors',
                  isDone
                    ? 'text-[var(--text-muted)] line-through decoration-[#10B981]'
                    : 'text-[var(--text-primary)]'
                )}
              >
                {task.title}
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {cName ?? task.category} ·{' '}
                <span className="font-num">
                  {task.dueDate} {task.dueTime} WIB
                </span>
              </p>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  toggleTaskPin(task.id);
                  onNotify(
                    task.pinnedToday ? 'Lepas dari Top 3 Hari Ini.' : 'Disematkan ke Top 3 Hari Ini.'
                  );
                }}
                title="Pin ke Top 3 Hari Ini"
                className={cn(
                  'w-8 h-8 flex items-center justify-center rounded-md tap-press',
                  task.pinnedToday
                    ? 'text-[#10B981] bg-[#10B981]/12'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                )}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openEditForm(task)}
                aria-label={`Edit ${task.title}`}
                className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] tap-press"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTask(task.id);
                  onNotify('Tugas dihapus.');
                }}
                aria-label={`Hapus ${task.title}`}
                className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 tap-press"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {task.subtasks.length > 0 && (
            <div className="pl-7 space-y-1.5">
              <p className="text-[10px] font-num uppercase tracking-wider text-[var(--text-muted)]">
                SUBTUGAS {String(doneSub).padStart(2, '0')}/{String(task.subtasks.length).padStart(2, '0')}
              </p>
              {task.subtasks.map((st) => (
                <div
                  key={st.id}
                  onClick={() => {
                    triggerHaptic(6);
                    toggleSubtask(task.id, st.id);
                  }}
                  className="flex items-center gap-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer py-0.5"
                >
                  <TactileCheckbox
                    size="sm"
                    burst={false}
                    checked={st.done}
                    onChange={() => {
                      triggerHaptic(6);
                      toggleSubtask(task.id, st.id);
                    }}
                    ariaLabel={`Subtugas ${st.title}`}
                  />
                  <span className={cn(st.done && 'line-through opacity-65')}>{st.title}</span>
                </div>
              ))}
            </div>
          )}

          {/* Quick status switcher */}
          <div className="pl-7 flex items-center gap-1.5 pt-0.5">
            {STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => updateTask(task.id, { status: st })}
                className={cn(
                  'px-2 py-0.5 rounded font-num text-[10px] border transition-colors tap-press',
                  task.status === st
                    ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#34D399] font-medium'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </SpotlightCard>
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Tugas, Praktikum & Deadline
          </h1>
          <p className="font-num text-xs text-[var(--text-secondary)] mt-0.5">
            {String(tasks.filter((t) => t.status !== 'Selesai').length).padStart(2, '0')} AKTIF ·{' '}
            {String(tasks.filter((t) => t.status === 'Selesai').length).padStart(2, '0')} SELESAI
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden md:block">
            <SegmentedControl
              layoutId="task-view-mode"
              size="sm"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'list', label: 'List', icon: <LayoutList className="w-3.5 h-3.5" /> },
                { value: 'kanban', label: 'Kanban', icon: <Columns3 className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>

          <button
            type="button"
            onClick={() => openAddForm()}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] text-xs font-semibold inline-flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] tap-press"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Tugas Baru
            <span className="hidden md:inline font-num text-[10px] px-1 py-0.5 rounded bg-black/15">
              N
            </span>
          </button>
        </div>
      </header>

      {/* Filters with sliding status segmented control */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="overflow-x-auto no-scrollbar max-w-full">
          <SegmentedControl
            layoutId="task-status-filter"
            size="sm"
            value={filterStatus}
            onChange={setFilterStatus}
            options={[
              { value: 'all', label: 'Semua' },
              { value: 'Todo', label: 'Todo' },
              { value: 'Dikerjakan', label: 'Dikerjakan' },
              { value: 'Selesai', label: 'Selesai' },
            ]}
          />
        </div>

        <select
          value={filterCourse}
          onChange={(e) => setFilterCourse(e.target.value)}
          className="h-9 px-3 rounded-lg surface text-xs text-[var(--text-primary)]"
        >
          <option value="all">Semua Mata Kuliah / Kategori</option>
          <option value="non-course">Organisasi / Pribadi</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Content */}
      {viewMode === 'kanban' ? (
        <div className="hidden md:grid grid-cols-3 gap-4">
          {STATUSES.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col);
            return (
              <div key={col} className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="font-num text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    {col} <span className="ml-1 text-[var(--text-muted)]">({colTasks.length})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => openAddForm(col)}
                    className="text-[11px] text-[var(--text-secondary)] hover:text-[#10B981]"
                  >
                    + Tambah
                  </button>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map(renderTaskCard)}
                  {colTasks.length === 0 && (
                    <div className="surface rounded-xl p-4 text-xs text-[var(--text-muted)] border-dashed">
                      Tidak ada tugas
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className={cn('space-y-2.5', viewMode === 'kanban' && 'md:hidden')}>
        {filteredTasks.length === 0 ? (
          <div className="surface rounded-xl p-8 text-center text-xs text-[var(--text-secondary)]">
            Tidak ada tugas yang cocok dengan filter.
          </div>
        ) : (
          filteredTasks.map(renderTaskCard)
        )}
      </div>

      {/* Form Sheet */}
      <ResponsiveSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingTask ? 'Edit Tugas' : 'Tugas Baru'}
      >
        <form onSubmit={handleSaveTask} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Judul</label>
            <input
              type="text"
              required
              placeholder="Misal: Laporan Praktikum 5"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Mata Kuliah</label>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full h-11 px-2.5 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
              >
                <option value="">Non-Matkul</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Kategori</label>
              <select
                value={courseId ? 'Kuliah' : category}
                disabled={Boolean(courseId)}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
                className="w-full h-11 px-2.5 rounded-lg surface-elevated text-sm text-[var(--text-primary)] disabled:opacity-60"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Tipe</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as TaskType)}
                className="w-full h-11 px-2 rounded-lg surface-elevated text-xs text-[var(--text-primary)]"
              >
                {TASK_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Prioritas</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full h-11 px-2 rounded-lg surface-elevated text-xs text-[var(--text-primary)]"
              >
                <option value="Rendah">Rendah</option>
                <option value="Sedang">Sedang</option>
                <option value="Tinggi">Tinggi</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full h-11 px-2 rounded-lg surface-elevated text-xs text-[var(--text-primary)]"
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Tanggal Deadline</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-11 px-3 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Jam (WIB)</label>
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full h-11 px-3 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Deskripsi</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detail tugas atau tautan referensi..."
              className="w-full p-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Subtugas</label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Tambah subtugas..."
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSubtaskDraft();
                  }
                }}
                className="flex-1 h-10 px-3 rounded-lg surface-elevated text-xs text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={addSubtaskDraft}
                className="px-3 rounded-lg surface-elevated text-xs font-medium text-[#10B981] tap-press"
              >
                Tambah
              </button>
            </div>
            {subtasks.length > 0 && (
              <div className="mt-2 space-y-1">
                {subtasks.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-md surface-elevated text-xs"
                  >
                    <span>{st.title}</span>
                    <button
                      type="button"
                      onClick={() => setSubtasks((prev) => prev.filter((x) => x.id !== st.id))}
                      className="text-[var(--text-secondary)] hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] font-semibold text-sm tap-press"
          >
            {editingTask ? 'Simpan Perubahan' : 'Simpan Tugas'}
          </button>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
