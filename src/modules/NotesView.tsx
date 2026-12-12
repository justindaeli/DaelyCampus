import { useMemo, useState } from 'react';
import { Plus, Pin, ArrowUpRight, Pencil, Trash2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { TactileCheckbox } from '@/components/ui/TactileCheckbox';
import type { NoteItem } from '@/types';
import { cn, formatDateShortID } from '@/lib/format';
import { triggerHaptic } from '@/lib/native';

interface NotesViewProps {
  onNotify: (msg: string) => void;
  onConvertedToTask?: () => void;
}

export function NotesView({ onNotify, onConvertedToTask }: NotesViewProps) {
  const rawNotes = useAppStore((s) => s.notes);
  const rawCourses = useAppStore((s) => s.courses);
  const notes = useMemo(() => rawNotes.filter((n) => !n.deletedAt), [rawNotes]);
  const courses = useMemo(() => rawCourses.filter((c) => !c.deletedAt), [rawCourses]);

  const addNote = useAppStore((s) => s.addNote);
  const updateNote = useAppStore((s) => s.updateNote);
  const deleteNote = useAppStore((s) => s.deleteNote);
  const convertNoteToTask = useAppStore((s) => s.convertNoteToTask);

  const [filterCourse, setFilterCourse] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<NoteItem | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [courseId, setCourseId] = useState('');

  const filteredNotes = useMemo(() => {
    return notes
      .filter((n) => {
        if (filterCourse === 'all') return true;
        if (filterCourse === 'general') return n.courseId === null;
        return n.courseId === filterCourse;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [notes, filterCourse]);

  const openAdd = () => {
    setEditing(null);
    setTitle('');
    setContent('');
    setCourseId('');
    setFormOpen(true);
  };

  const openEdit = (note: NoteItem) => {
    setEditing(note);
    setTitle(note.title);
    setContent(note.content);
    setCourseId(note.courseId ?? '');
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !content.trim()) return;
    if (editing) {
      updateNote(editing.id, {
        title: title.trim() || 'Catatan Tanpa Judul',
        content,
        courseId: courseId || null,
      });
      onNotify('Catatan diperbarui.');
    } else {
      addNote({
        title: title.trim() || 'Catatan Baru',
        content,
        courseId: courseId || null,
        pinned: false,
      });
      onNotify('Catatan baru tersimpan.');
    }
    setFormOpen(false);
  };

  const toggleChecklistLine = (note: NoteItem, lineIdx: number) => {
    const lines = note.content.split('\n');
    const line = lines[lineIdx];
    if (!line) return;
    if (/^\s*[-*]\s*\[ \]/.test(line)) {
      lines[lineIdx] = line.replace('[ ]', '[x]');
    } else if (/^\s*[-*]\s*\[[xX]\]/.test(line)) {
      lines[lineIdx] = line.replace(/\[[xX]\]/, '[ ]');
    }
    updateNote(note.id, { content: lines.join('\n') });
    triggerHaptic(8);
  };

  const getCourseName = (id: string | null) =>
    id ? courses.find((c) => c.id === id)?.name ?? 'Kuliah' : 'Umum';

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Catatan Cepat
          </h1>
          <p className="font-num text-xs text-[var(--text-secondary)] mt-0.5">
            MARKDOWN CHECKLIST · KONVERSI 1-KLIK KE TUGAS
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[38px] px-3.5 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] text-xs font-semibold inline-flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] tap-press"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" /> Catatan Baru
        </button>
      </header>

      <div>
        <select
          value={filterCourse}
          onChange={(e) => setFilterCourse(e.target.value)}
          className="h-9 px-3 rounded-lg surface text-xs text-[var(--text-primary)]"
        >
          <option value="all">Semua Mata Kuliah</option>
          <option value="general">Umum</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {filteredNotes.length === 0 ? (
        <div className="surface rounded-xl p-8 text-center text-xs text-[var(--text-secondary)]">
          Belum ada catatan untuk filter ini.
        </div>
      ) : (
        /* Masonry / Bento columns layout */
        <div className="columns-1 md:columns-2 gap-4 space-y-4">
          {filteredNotes.map((note) => {
            const lines = note.content.split('\n');
            return (
              <div key={note.id} className="break-inside-avoid">
                <SpotlightCard className="p-4 group">
                  <article className="flex flex-col justify-between gap-3">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-num text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                            {getCourseName(note.courseId)}
                          </span>
                          <h2 className="text-sm font-semibold text-[var(--text-primary)] mt-1.5 leading-snug">
                            {note.title}
                          </h2>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateNote(note.id, { pinned: !note.pinned })}
                            title="Pin catatan"
                            className={cn(
                              'w-8 h-8 flex items-center justify-center rounded-md tap-press',
                              note.pinned
                                ? 'text-[#10B981] bg-[#10B981]/12'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                            )}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(note)}
                            aria-label={`Edit ${note.title}`}
                            className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] tap-press"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteNote(note.id);
                              onNotify('Catatan dihapus.');
                            }}
                            aria-label={`Hapus ${note.title}`}
                            className="w-8 h-8 flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 tap-press"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                        {lines.map((line, idx) => {
                          const checkMatch = line.match(/^\s*[-*]\s*\[([ xX])\]\s*(.*)$/);
                          if (checkMatch) {
                            const checked = (checkMatch[1] ?? '').toLowerCase() === 'x';
                            return (
                              <div
                                key={idx}
                                onClick={() => toggleChecklistLine(note, idx)}
                                className="flex items-start gap-2 py-0.5 cursor-pointer hover:text-[var(--text-primary)]"
                              >
                                <TactileCheckbox
                                  size="sm"
                                  burst={false}
                                  checked={checked}
                                  onChange={() => toggleChecklistLine(note, idx)}
                                  ariaLabel={`Checklist ${checkMatch[2] ?? ''}`}
                                  className="mt-0.5"
                                />
                                <span
                                  className={cn(
                                    'transition-colors',
                                    checked && 'line-through opacity-60'
                                  )}
                                >
                                  {checkMatch[2]}
                                </span>
                              </div>
                            );
                          }
                          if (line.startsWith('# ')) {
                            return (
                              <p key={idx} className="font-semibold text-[var(--text-primary)]">
                                {line.slice(2)}
                              </p>
                            );
                          }
                          return (
                            <p key={idx} className="whitespace-pre-wrap break-words">
                              {line}
                            </p>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                      <span className="font-num text-[10px] text-[var(--text-muted)]">
                        UPD {formatDateShortID(note.updatedAt.slice(0, 10))}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const task = convertNoteToTask(note.id);
                          if (task) {
                            triggerHaptic(12);
                            onNotify(`Catatan diubah menjadi tugas "${task.title}".`);
                            onConvertedToTask?.();
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg surface-elevated text-xs font-medium text-[#34D399] hover:border-[#10B981]/50 tap-press"
                      >
                        <span>→ Jadi Tugas</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                </SpotlightCard>
              </div>
            );
          })}
        </div>
      )}

      <ResponsiveSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Catatan' : 'Catatan Baru'}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Judul</label>
            <input
              type="text"
              required
              placeholder="Ringkasan materi / checklist"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Mata Kuliah</label>
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
            >
              <option value="">Umum</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Isi Catatan (gunakan &quot;- [ ] item&quot; untuk checklist)
            </label>
            <textarea
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="# Poin Penting&#10;- [ ] Kerjakan soal latihan 1&#10;- [ ] Review slide minggu 4"
              className="w-full p-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#10B981] text-[#041B11] font-semibold text-sm tap-press"
          >
            Simpan Catatan
          </button>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
