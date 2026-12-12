import { useState, useEffect, useMemo } from 'react';
import {
  Wallet,
  CheckSquare,
  FileText,
  ArrowRightLeft,
  Utensils,
  Car,
  Coffee,
  Home,
  Printer,
  ShoppingBag,
  Sparkles,
  HeartPulse,
  Banknote,
  Briefcase,
  Award,
  Gift,
  Tag,
} from 'lucide-react';
import { ResponsiveSheet } from './ui/ResponsiveSheet';
import { SegmentedControl } from './ui/SegmentedControl';
import { useAppStore } from '@/store/useAppStore';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type QuickCaptureTab,
  type TaskCategory,
  type TaskPriority,
  type TransactionType,
} from '@/types';
import { addDaysISO, cn, formatRupiah, nowISO, toLocalDateISO } from '@/lib/format';
import { triggerHaptic } from '@/lib/native';

interface QuickCaptureModalProps {
  open: boolean;
  initialTab?: QuickCaptureTab;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const QUICK_AMOUNTS = [10000, 15000, 20000, 25000, 50000];

function getCategoryIcon(cat: string) {
  switch (cat) {
    case 'Makan & Minum':
      return Utensils;
    case 'Transport':
      return Car;
    case 'Kopi & Jajan':
      return Coffee;
    case 'Kos & Tagihan':
      return Home;
    case 'Print & Kuliah':
      return Printer;
    case 'Belanja':
      return ShoppingBag;
    case 'Hiburan':
      return Sparkles;
    case 'Kesehatan':
      return HeartPulse;
    case 'Uang Saku':
      return Banknote;
    case 'Freelance':
    case 'Asisten Lab':
      return Briefcase;
    case 'Beasiswa':
      return Award;
    case 'Hadiah':
      return Gift;
    default:
      return Tag;
  }
}

export function QuickCaptureModal({
  open,
  initialTab = 'transaction',
  onClose,
  onNotify,
}: QuickCaptureModalProps) {
  const rawAccounts = useAppStore((s) => s.accounts);
  const rawCourses = useAppStore((s) => s.courses);
  const accounts = useMemo(
    () => rawAccounts.filter((a) => !a.deletedAt && !a.archived),
    [rawAccounts]
  );
  const courses = useMemo(
    () => rawCourses.filter((c) => !c.deletedAt),
    [rawCourses]
  );
  const lastWalletId = useAppStore((s) => s.settings.lastWalletId);
  const addTransaction = useAppStore((s) => s.addTransaction);
  const addTask = useAppStore((s) => s.addTask);
  const addNote = useAppStore((s) => s.addNote);

  const [tab, setTab] = useState<QuickCaptureTab>(initialTab);

  // Transaction state
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [accountId, setAccountId] = useState<string>(lastWalletId || accounts[0]?.id || '');
  const [toAccountId, setToAccountId] = useState<string>(accounts[1]?.id || accounts[0]?.id || '');
  const [amountStr, setAmountStr] = useState('');
  const [adminFeeStr, setAdminFeeStr] = useState('');
  const [category, setCategory] = useState<string>('Makan & Minum');
  const [merchant, setMerchant] = useState('');

  // Task state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCourseId, setTaskCourseId] = useState<string>('');
  const [taskCategory, setTaskCategory] = useState<TaskCategory>('Kuliah');
  const [taskDueDate, setTaskDueDate] = useState<string>(toLocalDateISO());
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('Sedang');

  // Note state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteCourseId, setNoteCourseId] = useState<string>('');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      if (lastWalletId && accounts.some((a) => a.id === lastWalletId)) {
        setAccountId(lastWalletId);
      } else if (accounts[0]) {
        setAccountId(accounts[0].id);
      }
      if (accounts[1]) {
        setToAccountId(accounts[1].id);
      }
    }
  }, [open, initialTab, lastWalletId]);

  // Raycast-style keyboard switching (1/2/3 when not typing, or Alt+1/2/3 anytime)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if ((e.altKey || !isTyping) && (e.key === '1' || e.key === '2' || e.key === '3')) {
        e.preventDefault();
        const order: QuickCaptureTab[] = ['transaction', 'task', 'note'];
        const picked = order[Number(e.key) - 1];
        if (picked) setTab(picked);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const categories = txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleSaveTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number.parseInt(amountStr.replace(/[^\d]/g, ''), 10) || 0;
    const adminFee = Number.parseInt(adminFeeStr.replace(/[^\d]/g, ''), 10) || 0;
    if (amount <= 0 || !accountId) return;
    if (txType === 'transfer' && (!toAccountId || toAccountId === accountId)) return;

    addTransaction({
      type: txType,
      accountId,
      toAccountId: txType === 'transfer' ? toAccountId : null,
      amount,
      adminFee: txType === 'transfer' ? adminFee : 0,
      category: txType === 'transfer' ? 'Transfer' : category,
      merchant:
        merchant.trim() ||
        (txType === 'transfer'
          ? `Transfer ke ${accounts.find((a) => a.id === toAccountId)?.name ?? 'Dompet'}`
          : category),
      note: '',
      occurredAt: nowISO(),
      source: 'manual',
      status: 'confirmed',
      rawText: null,
    });

    triggerHaptic(12);
    setAmountStr('');
    setAdminFeeStr('');
    setMerchant('');
    onNotify?.(`Transaksi ${formatRupiah(amount)} tersimpan.`);
    onClose();
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    addTask({
      title: taskTitle.trim(),
      description: '',
      courseId: taskCourseId || null,
      category: taskCourseId ? 'Kuliah' : taskCategory,
      type: 'Tugas',
      priority: taskPriority,
      status: 'Todo',
      dueDate: taskDueDate,
      dueTime: '23:59',
      pinnedToday: taskDueDate === toLocalDateISO(),
      subtasks: [],
    });
    triggerHaptic(12);
    setTaskTitle('');
    onNotify?.('Tugas baru ditambahkan.');
    onClose();
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteContent.trim()) return;
    addNote({
      title: noteTitle.trim() || 'Catatan Cepat',
      content: noteContent.trim(),
      courseId: noteCourseId || null,
      pinned: false,
    });
    triggerHaptic(12);
    setNoteTitle('');
    setNoteContent('');
    onNotify?.('Catatan tersimpan.');
    onClose();
  };

  const todayISO = toLocalDateISO();
  const tomorrowISO = addDaysISO(todayISO, 1);

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Command Palette // Quick Capture"
      subtitle="ALT+1..3 GANTI MODE · ENTER SIMPAN"
      maxWidthClass="md:max-w-xl"
    >
      {/* Shared-element sliding mode switcher */}
      <SegmentedControl
        layoutId="quick-capture-tab"
        accent="emerald"
        value={tab}
        onChange={setTab}
        className="w-full mb-4"
        options={[
          { value: 'transaction', label: 'Transaksi', icon: <Wallet className="w-3.5 h-3.5" />, badge: '1' },
          { value: 'task', label: 'Tugas', icon: <CheckSquare className="w-3.5 h-3.5" />, badge: '2' },
          { value: 'note', label: 'Catatan', icon: <FileText className="w-3.5 h-3.5" />, badge: '3' },
        ]}
      />

      {tab === 'transaction' && (
        <form onSubmit={handleSaveTransaction} className="space-y-3.5">
          {/* Tipe transaksi */}
          <SegmentedControl
            layoutId="quick-tx-type"
            size="sm"
            value={txType}
            onChange={(val) => {
              setTxType(val);
              if (val === 'income') setCategory('Uang Saku');
              if (val === 'expense') setCategory('Makan & Minum');
            }}
            className="w-full"
            options={[
              { value: 'expense', label: 'Pengeluaran' },
              { value: 'income', label: 'Pemasukan' },
              { value: 'transfer', label: 'Transfer' },
            ]}
          />

          {/* Nominal */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)]">
                Nominal (IDR)
              </label>
              {amountStr && (
                <span className="font-num text-xs text-[#10B981]">
                  {formatRupiah(Number.parseInt(amountStr, 10) || 0)}
                </span>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-num text-sm text-[var(--text-muted)]">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                placeholder="0"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value.replace(/[^\d]/g, ''))}
                className="w-full h-12 pl-10 pr-3 rounded-lg surface-elevated font-num text-xl font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <div className="grid grid-cols-5 gap-1.5 mt-2">
              {QUICK_AMOUNTS.map((amt) => {
                const selected = amountStr === String(amt);
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setAmountStr(String(amt));
                      triggerHaptic(6);
                    }}
                    className={cn(
                      'min-h-[34px] rounded-md border font-num text-xs transition-colors tap-press',
                      selected
                        ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    )}
                  >
                    {amt / 1000}rb
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dompet */}
          <div className={cn('grid gap-2.5', txType === 'transfer' ? 'grid-cols-2' : 'grid-cols-1')}>
            <div>
              <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                {txType === 'transfer' ? 'Dari Dompet' : 'Dompet'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatRupiah(acc.balance)})
                  </option>
                ))}
              </select>
            </div>
            {txType === 'transfer' && (
              <div>
                <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1 flex items-center gap-1">
                  <ArrowRightLeft className="w-3 h-3" /> Ke Dompet
                </label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {txType === 'transfer' ? (
            <div>
              <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Biaya Admin Opsional (Rp)
              </label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={adminFeeStr}
                onChange={(e) => setAdminFeeStr(e.target.value.replace(/[^\d]/g, ''))}
                className="w-full h-11 px-3 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
              />
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Kategori
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {categories.map((cat) => {
                  const Icon = getCategoryIcon(cat);
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategory(cat);
                        triggerHaptic(6);
                      }}
                      className={cn(
                        'min-h-[38px] px-2 py-1.5 rounded-lg border text-[11px] flex items-center gap-1.5 transition-colors tap-press truncate',
                        active
                          ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981] font-medium'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{cat}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Merchant / Keterangan (Opsional)
            </label>
            <input
              type="text"
              placeholder="Misal: Warteg Bahari, Kopi Kenangan, Print laporan"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] font-semibold text-sm transition-colors shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] tap-press"
          >
            Simpan Transaksi
          </button>
        </form>
      )}

      {tab === 'task' && (
        <form onSubmit={handleSaveTask} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Judul Tugas
            </label>
            <input
              type="text"
              autoFocus
              required
              placeholder="Misal: Kumpul laporan praktikum 5"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Mata Kuliah
              </label>
              <select
                value={taskCourseId}
                onChange={(e) => setTaskCourseId(e.target.value)}
                className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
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
              <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Kategori
              </label>
              <select
                value={taskCourseId ? 'Kuliah' : taskCategory}
                disabled={Boolean(taskCourseId)}
                onChange={(e) => setTaskCategory(e.target.value as TaskCategory)}
                className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] disabled:opacity-60 focus:outline-none focus:border-[#10B981]"
              >
                <option value="Kuliah">Kuliah</option>
                <option value="Organisasi/UKM">Organisasi/UKM</option>
                <option value="Project Pribadi">Project Pribadi</option>
                <option value="Personal">Personal</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              Deadline
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTaskDueDate(todayISO)}
                className={cn(
                  'min-h-[38px] px-3 rounded-lg border text-xs font-medium tap-press',
                  taskDueDate === todayISO
                    ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                )}
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => setTaskDueDate(tomorrowISO)}
                className={cn(
                  'min-h-[38px] px-3 rounded-lg border text-xs font-medium tap-press',
                  taskDueDate === tomorrowISO
                    ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                )}
              >
                Besok
              </button>
              <input
                type="date"
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                className="flex-1 h-[38px] px-2.5 rounded-lg surface-elevated font-num text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              Prioritas
            </label>
            <SegmentedControl
              layoutId="quick-task-prio"
              size="sm"
              value={taskPriority}
              onChange={setTaskPriority}
              className="w-full"
              options={[
                { value: 'Rendah', label: 'Rendah' },
                { value: 'Sedang', label: 'Sedang' },
                { value: 'Tinggi', label: 'Tinggi' },
              ]}
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] font-semibold text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] tap-press"
          >
            Simpan Tugas
          </button>
        </form>
      )}

      {tab === 'note' && (
        <form onSubmit={handleSaveNote} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Judul Catatan
            </label>
            <input
              type="text"
              autoFocus
              placeholder="Misal: Poin penting kuliah Jarkom"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Tag Mata Kuliah
            </label>
            <select
              value={noteCourseId}
              onChange={(e) => setNoteCourseId(e.target.value)}
              className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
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
            <label className="block text-[11px] font-num uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Isi / Checklist (gunakan &quot;- [ ] item&quot;)
            </label>
            <textarea
              rows={4}
              placeholder="- [ ] Pelajari bab 4&#10;- [ ] Siapkan pertanyaan untuk asisten"
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              className="w-full p-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] font-semibold text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] tap-press"
          >
            Simpan Catatan
          </button>
        </form>
      )}
    </ResponsiveSheet>
  );
}
