import { useMemo, useState } from 'react';
import {
  Plus,
  Landmark,
  Smartphone,
  Banknote,
  Scale,
  ClipboardPaste,
  FileSpreadsheet,
  Check,
  Trash2,
  ArrowRightLeft,
  ArrowUpRight,
  ArrowDownLeft,
  Inbox,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type Account,
  type AccountType,
  type Transaction,
} from '@/types';
import {
  cn,
  formatDateShortID,
  formatRupiah,
  formatTime24WIB,
  getCurrentMonthPrefix,
  getRemainingDaysInMonth,
} from '@/lib/format';
import { buildCsvPreview, parseCsvText, type CsvColumnMapping } from '@/lib/csvParser';
import { triggerHaptic } from '@/lib/native';

interface WalletViewProps {
  onOpenQuickTransaction: () => void;
  onNotify: (msg: string) => void;
}

const SAMPLE_NOTIFS = [
  'GoPay: Pembayaran QRIS sebesar Rp24.500 di Warteg Bahari Margonda berhasil pada 12:15 WIB.',
  'SeaBank: Kamu menerima dana masuk sebesar Rp500.000 dari ORANG TUA pada 08:30 WIB.',
  'DANA: Pembayaran QRIS Rp 18.000 di Kopi Kenangan Stasiun berhasil.',
];

const QUICK_INBOX_EXPENSE_CATS = [
  'Makan & Minum',
  'Kopi & Jajan',
  'Transport',
  'Belanja',
  'Print & Kuliah',
] as const;

const GAUGE_SEGMENTS = 16;

export function WalletView({ onOpenQuickTransaction, onNotify }: WalletViewProps) {
  const rawAccounts = useAppStore((s) => s.accounts);
  const rawTransactions = useAppStore((s) => s.transactions);
  const accounts = useMemo(
    () => rawAccounts.filter((a) => !a.deletedAt && !a.archived),
    [rawAccounts]
  );
  const transactions = useMemo(
    () => rawTransactions.filter((t) => !t.deletedAt),
    [rawTransactions]
  );
  const monthlyBudget = useAppStore((s) => s.settings.monthlyBudget);

  const addAccount = useAppStore((s) => s.addAccount);
  const reconcileAccountBalance = useAppStore((s) => s.reconcileAccountBalance);
  const confirmPendingTransaction = useAppStore((s) => s.confirmPendingTransaction);
  const deleteTransaction = useAppStore((s) => s.deleteTransaction);
  const ingestNotificationText = useAppStore((s) => s.ingestNotificationText);
  const importCsvTransactions = useAppStore((s) => s.importCsvTransactions);

  // Sheets
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [reconcileTarget, setReconcileTarget] = useState<Account | null>(null);
  const [actualBalanceStr, setActualBalanceStr] = useState('');
  const [newAccOpen, setNewAccOpen] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<AccountType>('ewallet');
  const [newAccBalance, setNewAccBalance] = useState('0');
  const [newAccColor, setNewAccColor] = useState('#10B981');

  // CSV Import state
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [csvAccountId, setCsvAccountId] = useState<string>(accounts[0]?.id ?? '');
  const [csvMapping, setCsvMapping] = useState<CsvColumnMapping>({
    dateIndex: 0,
    descriptionIndex: 1,
    amountIndex: 2,
    debitIndex: -1,
    creditIndex: -1,
  });

  // Pending review category overrides
  const [pendingCategories, setPendingCategories] = useState<Record<string, string>>({});

  const totalBalance = useMemo(() => accounts.reduce((s, a) => s + a.balance, 0), [accounts]);
  const pendingTransactions = useMemo(
    () => transactions.filter((t) => t.status === 'pending_review'),
    [transactions]
  );
  const confirmedTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.status === 'confirmed')
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    [transactions]
  );

  const monthPrefix = getCurrentMonthPrefix();
  const monthlyExpense = useMemo(
    () =>
      confirmedTransactions
        .filter(
          (t) =>
            t.occurredAt.startsWith(monthPrefix) &&
            (t.type === 'expense' || (t.type === 'transfer' && t.adminFee > 0))
        )
        .reduce((sum, t) => sum + (t.type === 'expense' ? t.amount + t.adminFee : t.adminFee), 0),
    [confirmedTransactions, monthPrefix]
  );

  const monthlyIncome = useMemo(
    () =>
      confirmedTransactions
        .filter((t) => t.occurredAt.startsWith(monthPrefix) && t.type === 'income')
        .reduce((sum, t) => sum + t.amount, 0),
    [confirmedTransactions, monthPrefix]
  );

  const remainingBudget = monthlyBudget - monthlyExpense;
  const remainingDays = getRemainingDaysInMonth();
  const safeDailySpend = Math.max(0, Math.floor(remainingBudget / remainingDays));
  const usedRatio = Math.min(1, monthlyExpense / Math.max(1, monthlyBudget));
  const remainingPct = Math.max(0, Math.round((1 - usedRatio) * 100));
  const filledSegments = Math.round(usedRatio * GAUGE_SEGMENTS);
  const budgetTone =
    usedRatio >= 0.85 ? 'rose' : usedRatio >= 0.6 ? 'amber' : 'emerald';

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of confirmedTransactions) {
      if (!t.occurredAt.startsWith(monthPrefix)) continue;
      if (t.type === 'expense') {
        map.set(t.category, (map.get(t.category) ?? 0) + t.amount + t.adminFee);
      } else if (t.type === 'transfer' && t.adminFee > 0) {
        map.set('Biaya Admin', (map.get('Biaya Admin') ?? 0) + t.adminFee);
      }
    }
    return Array.from(map.entries())
      .map(([cat, total]) => ({ cat, total }))
      .sort((a, b) => b.total - a.total);
  }, [confirmedTransactions, monthPrefix]);

  const groupedTransactions = useMemo(() => {
    const groups = new Map<string, Transaction[]>();
    for (const t of confirmedTransactions) {
      const dateKey = t.occurredAt.slice(0, 10);
      const list = groups.get(dateKey) ?? [];
      list.push(t);
      groups.set(dateKey, list);
    }
    return Array.from(groups.entries());
  }, [confirmedTransactions]);

  const accountName = (id: string | null) =>
    accounts.find((a) => a.id === id)?.name ?? 'Dompet';

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) return;
    const res = ingestNotificationText(pasteText.trim());
    onNotify(res.message);
    if (res.ok) {
      setPasteText('');
      setPasteOpen(false);
    }
  };

  const handleReconcileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcileTarget) return;
    const actual = Number.parseInt(actualBalanceStr.replace(/[^\d-]/g, ''), 10);
    if (Number.isNaN(actual)) return;
    reconcileAccountBalance(reconcileTarget.id, actual);
    onNotify(`Saldo ${reconcileTarget.name} disesuaikan ke ${formatRupiah(actual)}.`);
    setReconcileTarget(null);
  };

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim()) return;
    addAccount({
      name: newAccName.trim(),
      type: newAccType,
      balance: Number.parseInt(newAccBalance.replace(/[^\d-]/g, ''), 10) || 0,
      color: newAccColor,
      archived: false,
    });
    setNewAccName('');
    setNewAccBalance('0');
    setNewAccOpen(false);
    onNotify('Dompet baru ditambahkan.');
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvText(text);
    setCsvHeaders(parsed.headers);
    setCsvRows(parsed.rows);
    if (accounts[0] && !csvAccountId) setCsvAccountId(accounts[0].id);

    const lowerHeaders = parsed.headers.map((h) => h.toLowerCase());
    const dateIdx = Math.max(0, lowerHeaders.findIndex((h) => /tgl|tanggal|date|waktu/.test(h)));
    const descIdx = Math.max(
      0,
      lowerHeaders.findIndex((h) => /ket|desc|merchant|uraian|berita/.test(h))
    );
    const debitIdx = lowerHeaders.findIndex((h) => /debit|keluar|out/.test(h));
    const creditIdx = lowerHeaders.findIndex((h) => /kredit|credit|masuk|in/.test(h));
    const amtIdx =
      debitIdx >= 0 || creditIdx >= 0
        ? -1
        : Math.max(0, lowerHeaders.findIndex((h) => /nominal|jumlah|amount|nilai/.test(h)));

    setCsvMapping({
      dateIndex: dateIdx,
      descriptionIndex: descIdx,
      amountIndex: amtIdx,
      debitIndex: debitIdx,
      creditIndex: creditIdx,
    });
  };

  const csvPreview = useMemo(() => {
    if (csvRows.length === 0 || !csvAccountId) return [];
    return buildCsvPreview(csvRows, csvMapping, transactions, csvAccountId);
  }, [csvRows, csvMapping, transactions, csvAccountId]);

  const handleConfirmCsvImport = () => {
    const toImport = csvPreview.filter((r) => !r.isDuplicate);
    if (toImport.length === 0) {
      onNotify('Tidak ada baris baru untuk diimpor.');
      return;
    }
    const count = importCsvTransactions(
      toImport.map((r) => ({
        type: r.type,
        accountId: csvAccountId,
        toAccountId: null,
        amount: r.amount,
        adminFee: 0,
        category: r.type === 'income' ? 'Uang Saku' : 'Belanja',
        merchant: r.description,
        note: 'Import CSV mutasi',
        occurredAt: r.occurredAt,
        source: 'csv',
        status: 'confirmed',
        rawText: null,
      }))
    );
    setCsvHeaders([]);
    setCsvRows([]);
    setCsvOpen(false);
    onNotify(`${count} transaksi CSV berhasil diimpor.`);
  };

  const AccountIcon = (type: AccountType) => {
    if (type === 'bank') return Landmark;
    if (type === 'ewallet') return Smartphone;
    return Banknote;
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Dompet & Keuangan
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Total saldo:{' '}
            <AnimatedNumber
              value={totalBalance}
              formatter={(v) => formatRupiah(v)}
              className="font-num font-semibold text-[var(--text-primary)]"
            />
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPasteOpen(true)}
            className="min-h-[38px] px-3 rounded-lg surface text-xs font-medium text-[var(--text-primary)] hover:border-[#10B981]/50 inline-flex items-center gap-1.5 tap-press"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Tempel Notifikasi</span>
          </button>
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="min-h-[38px] px-3 rounded-lg surface text-xs font-medium text-[var(--text-primary)] hover:border-[#10B981]/50 inline-flex items-center gap-1.5 tap-press"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span className="hidden sm:inline">Import CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickTransaction}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] text-xs font-semibold inline-flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] tap-press"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Catat
          </button>
        </div>
      </header>

      {/* Antrean Perlu Konfirmasi — Developer Notification Inbox */}
      {pendingTransactions.length > 0 && (
        <section className="rounded-xl border border-amber-500/35 bg-amber-500/[0.06] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Inbox className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Perlu Konfirmasi
              </h2>
              <span className="font-num text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                {pendingTransactions.length} INBOX
              </span>
            </div>
            <span className="font-num text-[10px] tracking-wider uppercase text-amber-400">
              AUTO-CATAT
            </span>
          </div>

          <div className="space-y-2.5">
            {pendingTransactions.map((tx) => {
              const selectedCat = pendingCategories[tx.id] ?? tx.category;
              const catList = tx.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
              const quickCats =
                tx.type === 'income' ? INCOME_CATEGORIES.slice(0, 4) : QUICK_INBOX_EXPENSE_CATS;
              return (
                <div key={tx.id} className="surface rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {tx.merchant}
                      </p>
                      <p className="font-num text-[11px] text-[var(--text-secondary)] mt-0.5">
                        {accountName(tx.accountId)} · {formatTime24WIB(tx.occurredAt)}
                      </p>
                    </div>
                    <p
                      className={cn(
                        'font-num text-sm font-bold shrink-0',
                        tx.type === 'income' ? 'text-[#34D399]' : 'text-[var(--text-primary)]'
                      )}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatRupiah(tx.amount)}
                    </p>
                  </div>

                  {tx.rawText && (
                    <p className="font-num text-[11px] text-[var(--text-secondary)] bg-[var(--bg-elevated)] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] break-words">
                      {tx.rawText}
                    </p>
                  )}

                  {/* 1-tap category pills right on the inbox card */}
                  <div className="flex flex-wrap gap-1.5">
                    {quickCats.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          triggerHaptic(6);
                          setPendingCategories((prev) => ({ ...prev, [tx.id]: cat }));
                        }}
                        className={cn(
                          'px-2 py-1 rounded-md border text-[11px] transition-colors tap-press',
                          selectedCat === cat
                            ? 'border-[#10B981] bg-[#10B981]/15 text-[#34D399] font-medium'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        )}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <select
                      value={selectedCat}
                      onChange={(e) =>
                        setPendingCategories((prev) => ({ ...prev, [tx.id]: e.target.value }))
                      }
                      className="h-9 px-2.5 rounded-lg surface-elevated text-xs text-[var(--text-primary)] flex-1 min-w-[130px]"
                    >
                      {catList.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        confirmPendingTransaction(tx.id, selectedCat);
                        onNotify(`Transaksi ${tx.merchant} dikonfirmasi.`);
                      }}
                      className="h-9 px-3.5 rounded-lg bg-[#10B981] text-[#041B11] text-xs font-semibold inline-flex items-center gap-1 tap-press"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" /> Konfirmasi
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteTransaction(tx.id);
                        onNotify('Antrean transaksi dihapus.');
                      }}
                      aria-label="Abaikan transaksi"
                      className="h-9 w-9 flex items-center justify-center rounded-lg surface-elevated text-[var(--text-secondary)] hover:text-rose-400 tap-press"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Aman Belanja Hari Ini (Segmented Adaptive Gauge) + Cashflow Bento */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <SpotlightCard className="lg:col-span-6 p-4 md:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-num text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
              AMAN BELANJA HARI INI
            </p>
            <span
              className={cn(
                'font-num text-[10px] px-2 py-0.5 rounded font-semibold',
                budgetTone === 'rose'
                  ? 'bg-rose-500/15 text-rose-400'
                  : budgetTone === 'amber'
                    ? 'bg-amber-500/15 text-amber-400'
                    : 'bg-[#10B981]/15 text-[#34D399]'
              )}
            >
              SISA {remainingPct}%
            </span>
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
              ÷ {remainingDays} HARI
            </span>
          </div>

          <div className="grid grid-cols-16 gap-1">
            {Array.from({ length: GAUGE_SEGMENTS }).map((_, i) => {
              const active = i < filledSegments;
              return (
                <span
                  key={i}
                  className={cn(
                    'h-2 rounded-[2px] transition-colors',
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
          <p className="font-num text-[11px] text-[var(--text-secondary)]">
            Sisa {formatRupiah(Math.max(0, remainingBudget))} dari target {formatRupiah(monthlyBudget)}
          </p>
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-3 p-4 flex flex-col justify-between">
          <p className="font-num text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            PENGELUARAN BULAN INI
          </p>
          <AnimatedNumber
            value={monthlyExpense}
            formatter={(v) => formatRupiah(v)}
            className="font-num text-xl sm:text-2xl font-bold text-[var(--text-primary)] my-2 block"
          />
          <p className="text-[11px] text-[var(--text-muted)]">
            Transfer antar dompet tidak menggandakan pengeluaran
          </p>
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-3 p-4 flex flex-col justify-between">
          <p className="font-num text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            PEMASUKAN BULAN INI
          </p>
          <AnimatedNumber
            value={monthlyIncome}
            formatter={(v) => formatRupiah(v)}
            className="font-num text-xl sm:text-2xl font-bold text-[#34D399] my-2 block"
          />
          <p className="text-[11px] text-[var(--text-muted)]">
            Total arus masuk terkonfirmasi
          </p>
        </SpotlightCard>
      </section>

      {/* Multi-Dompet — Horizontal Scrollable Sleek Mini-Cards di HP, Grid di Desktop */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Daftar Dompet{' '}
            <span className="font-num text-xs font-normal text-[var(--text-muted)]">
              ({accounts.length})
            </span>
          </h2>
          <button
            type="button"
            onClick={() => setNewAccOpen(true)}
            className="text-xs text-[#10B981] font-semibold hover:underline"
          >
            + Dompet Baru
          </button>
        </div>

        <div className="flex md:grid md:grid-cols-3 lg:grid-cols-4 gap-2.5 overflow-x-auto md:overflow-visible no-scrollbar snap-x snap-mandatory pb-1 md:pb-0">
          {accounts.map((acc) => {
            const Icon = AccountIcon(acc.type);
            return (
              <SpotlightCard
                key={acc.id}
                className="min-w-[172px] sm:min-w-[190px] md:min-w-0 shrink-0 snap-start"
              >
                {/* Thin brand identity top strip */}
                <div className="h-[2.5px] w-full" style={{ backgroundColor: acc.color }} />
                <div className="p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-xs font-semibold text-[var(--text-primary)] truncate">
                        {acc.name}
                      </span>
                      <span className="block font-num text-[9px] uppercase tracking-wider text-[var(--text-muted)] mt-0.5">
                        {acc.type}
                      </span>
                    </div>
                    <div className="w-7 h-7 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    </div>
                  </div>

                  <AnimatedNumber
                    value={acc.balance}
                    formatter={(v) => formatRupiah(v)}
                    className="font-num text-base font-bold text-[var(--text-primary)]"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      setReconcileTarget(acc);
                      setActualBalanceStr(String(acc.balance));
                    }}
                    className="text-[11px] text-[var(--text-secondary)] hover:text-[#10B981] inline-flex items-center gap-1 w-fit transition-colors tap-press"
                  >
                    <Scale className="w-3 h-3" /> Sesuaikan Saldo
                  </button>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      </section>

      {/* Progress Bar Kategori + Riwayat Transaksi */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <SpotlightCard className="lg:col-span-5 p-4 space-y-3 h-fit">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Pengeluaran per Kategori
          </h2>
          {categoryBreakdown.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-3">
              Belum ada pengeluaran bulan ini.
            </p>
          ) : (
            <div className="space-y-3">
              {categoryBreakdown.map(({ cat, total }) => {
                const pct = Math.min(100, Math.round((total / Math.max(1, monthlyExpense)) * 100));
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-primary)]">{cat}</span>
                      <span className="font-num text-[var(--text-secondary)]">
                        {formatRupiah(total)} · {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div className="h-full rounded-full bg-[#10B981]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-7 p-4 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Riwayat Transaksi</h2>
          {groupedTransactions.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-4 text-center">
              Belum ada transaksi tercatat.
            </p>
          ) : (
            <div className="space-y-4">
              {groupedTransactions.map(([dateKey, items]) => (
                <div key={dateKey} className="space-y-2">
                  <p className="font-num text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {formatDateShortID(dateKey)}
                  </p>
                  <div className="space-y-1.5">
                    {items.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-lg surface-elevated hover:border-[var(--border-strong)] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                            {tx.type === 'transfer' ? (
                              <ArrowRightLeft className="w-3.5 h-3.5 text-sky-400" />
                            ) : tx.type === 'income' ? (
                              <ArrowDownLeft className="w-3.5 h-3.5 text-[#34D399]" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                              {tx.merchant || tx.category}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">
                              {tx.type === 'transfer'
                                ? `${accountName(tx.accountId)} → ${accountName(tx.toAccountId)}`
                                : `${accountName(tx.accountId)} · ${tx.category}`}
                              {tx.adminFee > 0 && ` · Admin ${formatRupiah(tx.adminFee)}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <p
                              className={cn(
                                'font-num text-xs font-semibold',
                                tx.type === 'income'
                                  ? 'text-[#34D399]'
                                  : tx.type === 'transfer'
                                    ? 'text-sky-400'
                                    : 'text-[var(--text-primary)]'
                              )}
                            >
                              {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                              {formatRupiah(tx.amount)}
                            </p>
                            <p className="font-num text-[10px] text-[var(--text-muted)]">
                              {formatTime24WIB(tx.occurredAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              deleteTransaction(tx.id);
                              onNotify('Transaksi dihapus & saldo dikembalikan.');
                            }}
                            aria-label="Hapus transaksi"
                            className="p-1.5 text-[var(--text-secondary)] hover:text-rose-400 tap-press"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SpotlightCard>
      </div>

      {/* Sheet Tempel Teks Notifikasi / Struk */}
      <ResponsiveSheet
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        title="Tempel Teks Notifikasi / Struk"
        subtitle="DIPROSES 100% LOKAL · TANPA AKSES PIN ATAU OTP"
      >
        <form onSubmit={handlePasteSubmit} className="space-y-3">
          <textarea
            rows={4}
            required
            placeholder="Tempel notifikasi GoPay, SeaBank, DANA, OVO, ShopeePay, BCA, Mandiri, BRI, atau QRIS..."
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            className="w-full p-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#10B981]"
          />

          <div className="space-y-1.5">
            <p className="text-[11px] text-[var(--text-secondary)]">Coba cepat contoh notifikasi:</p>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_NOTIFS.map((sample, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPasteText(sample)}
                  className="px-2.5 py-1 rounded-md surface-elevated text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] tap-press"
                >
                  Contoh #{i + 1}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] font-semibold text-sm tap-press"
          >
            Ekstrak & Catat Otomatis
          </button>
        </form>
      </ResponsiveSheet>

      {/* Sheet Rekonsiliasi Saldo */}
      <ResponsiveSheet
        open={Boolean(reconcileTarget)}
        onClose={() => setReconcileTarget(null)}
        title={reconcileTarget ? `Sesuaikan Saldo ${reconcileTarget.name}` : 'Sesuaikan Saldo'}
        subtitle="SELISIH OTOMATIS DIBUATKAN 1 TRANSAKSI PENYESUAIAN"
      >
        {reconcileTarget && (
          <form onSubmit={handleReconcileSubmit} className="space-y-3.5">
            <div className="p-3 rounded-lg surface-elevated flex justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Saldo di DaelyCampus</span>
              <span className="font-num font-semibold text-[var(--text-primary)]">
                {formatRupiah(reconcileTarget.balance)}
              </span>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Saldo Asli Saat Ini (Rp)
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={actualBalanceStr}
                onChange={(e) => setActualBalanceStr(e.target.value.replace(/[^\d]/g, ''))}
                className="w-full h-12 px-3 rounded-lg surface-elevated font-num text-lg font-semibold text-[var(--text-primary)]"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#041B11] font-semibold text-sm tap-press"
            >
              Terapkan Penyesuaian
            </button>
          </form>
        )}
      </ResponsiveSheet>

      {/* Sheet Tambah Dompet */}
      <ResponsiveSheet
        open={newAccOpen}
        onClose={() => setNewAccOpen(false)}
        title="Tambah Dompet Baru"
      >
        <form onSubmit={handleAddAccount} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Nama Dompet</label>
            <input
              type="text"
              required
              placeholder="Misal: BCA Tahapan, Blu, Jago"
              value={newAccName}
              onChange={(e) => setNewAccName(e.target.value)}
              className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Tipe</label>
              <select
                value={newAccType}
                onChange={(e) => setNewAccType(e.target.value as AccountType)}
                className="w-full h-11 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
              >
                <option value="bank">Bank</option>
                <option value="ewallet">E-Wallet</option>
                <option value="cash">Tunai</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Saldo Awal (Rp)</label>
              <input
                type="text"
                inputMode="numeric"
                value={newAccBalance}
                onChange={(e) => setNewAccBalance(e.target.value.replace(/[^\d]/g, ''))}
                className="w-full h-11 px-3 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Warna Strip</label>
            <div className="flex gap-2">
              {['#10B981', '#F97316', '#0EA5E9', '#8B5CF6', '#EF4444', '#64748B'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewAccColor(c)}
                  className={cn(
                    'w-7 h-7 rounded-full border-2 tap-press',
                    newAccColor === c ? 'border-white' : 'border-transparent'
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#10B981] text-[#041B11] font-semibold text-sm tap-press"
          >
            Simpan Dompet
          </button>
        </form>
      </ResponsiveSheet>

      {/* Sheet Import CSV Mutasi */}
      <ResponsiveSheet
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Import CSV Mutasi Bank / E-Wallet"
        subtitle="AUTO-MAPPING KOLOM + DETEKSI DUPLIKAT"
        maxWidthClass="md:max-w-2xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Target Dompet</label>
              <select
                value={csvAccountId}
                onChange={(e) => setCsvAccountId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg surface-elevated text-xs text-[var(--text-primary)]"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Pilih File .CSV</label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleCsvFile(e)}
                className="w-full text-xs text-[var(--text-secondary)] file:mr-2 file:py-2 file:px-3 file:rounded-md file:border-0 file:bg-[var(--bg-elevated)] file:text-[var(--text-primary)]"
              />
            </div>
          </div>

          {csvHeaders.length > 0 && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Kolom Tanggal</label>
                  <select
                    value={csvMapping.dateIndex}
                    onChange={(e) =>
                      setCsvMapping((m) => ({ ...m, dateIndex: Number(e.target.value) }))
                    }
                    className="w-full h-9 px-2 rounded-md surface-elevated text-xs"
                  >
                    {csvHeaders.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Kolom Keterangan</label>
                  <select
                    value={csvMapping.descriptionIndex}
                    onChange={(e) =>
                      setCsvMapping((m) => ({ ...m, descriptionIndex: Number(e.target.value) }))
                    }
                    className="w-full h-9 px-2 rounded-md surface-elevated text-xs"
                  >
                    {csvHeaders.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Nominal / Debit</label>
                  <select
                    value={csvMapping.debitIndex >= 0 ? csvMapping.debitIndex : csvMapping.amountIndex}
                    onChange={(e) =>
                      setCsvMapping((m) => ({
                        ...m,
                        amountIndex: Number(e.target.value),
                        debitIndex: -1,
                        creditIndex: -1,
                      }))
                    }
                    className="w-full h-9 px-2 rounded-md surface-elevated text-xs"
                  >
                    {csvHeaders.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Kredit (Opsional)</label>
                  <select
                    value={csvMapping.creditIndex}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setCsvMapping((m) => ({
                        ...m,
                        creditIndex: val,
                        debitIndex: val >= 0 ? m.amountIndex : -1,
                      }));
                    }}
                    className="w-full h-9 px-2 rounded-md surface-elevated text-xs"
                  >
                    <option value={-1}>Tidak terpisah</option>
                    {csvHeaders.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto rounded-lg border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                {csvPreview.slice(0, 30).map((row) => (
                  <div
                    key={row.rowIndex}
                    className={cn(
                      'px-3 py-2 flex items-center justify-between gap-2 text-xs',
                      row.isDuplicate && 'opacity-50'
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[var(--text-primary)]">{row.description}</p>
                      <p className="font-num text-[10px] text-[var(--text-secondary)]">
                        {row.occurredAt.slice(0, 10)} {row.isDuplicate ? '· Duplikat (dilewati)' : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'font-num font-semibold shrink-0',
                        row.type === 'income' ? 'text-[#34D399]' : 'text-[var(--text-primary)]'
                      )}
                    >
                      {row.type === 'income' ? '+' : '-'}
                      {formatRupiah(row.amount)}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleConfirmCsvImport}
                className="w-full min-h-[44px] rounded-lg bg-[#10B981] text-[#041B11] font-semibold text-sm tap-press"
              >
                Import {csvPreview.filter((r) => !r.isDuplicate).length} Transaksi Baru
              </button>
            </>
          )}
        </div>
      </ResponsiveSheet>
    </div>
  );
}
