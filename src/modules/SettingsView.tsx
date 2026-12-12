import { useMemo, useState } from 'react';
import {
  Cloud,
  RefreshCw,
  Sun,
  Moon,
  Download,
  Upload,
  RotateCcw,
  Sparkles,
  Plus,
  Trash2,
  FlaskConical,
  LogOut,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { parseNotificationText } from '@/lib/notifParser';
import {
  isSupabaseConfigured,
  signInSupabase,
  signOutSupabase,
  signUpSupabase,
} from '@/lib/supabase';
import { cn, formatRupiah, formatTime24WIB } from '@/lib/format';
import type { NotifRule, TransactionType } from '@/types';

interface SettingsViewProps {
  onNotify: (msg: string) => void;
}

export function SettingsView({ onNotify }: SettingsViewProps) {
  const settings = useAppStore((s) => s.settings);
  const rawNotifRules = useAppStore((s) => s.notifRules);
  const notifRules = useMemo(
    () => rawNotifRules.filter((r) => !r.deletedAt),
    [rawNotifRules]
  );
  const syncState = useAppStore((s) => s.syncState);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);
  const syncError = useAppStore((s) => s.syncError);
  const supabaseUserEmail = useAppStore((s) => s.supabaseUserEmail);

  const updateSettings = useAppStore((s) => s.updateSettings);
  const addNotifRule = useAppStore((s) => s.addNotifRule);
  const updateNotifRule = useAppStore((s) => s.updateNotifRule);
  const deleteNotifRule = useAppStore((s) => s.deleteNotifRule);
  const refreshAuthStatus = useAppStore((s) => s.refreshAuthStatus);
  const syncNow = useAppStore((s) => s.syncNow);
  const exportAllData = useAppStore((s) => s.exportAllData);
  const importAllData = useAppStore((s) => s.importAllData);
  const loadDemoData = useAppStore((s) => s.loadDemoData);
  const resetAllData = useAppStore((s) => s.resetAllData);

  // Auth form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Sandbox parser
  const [sandboxText, setSandboxText] = useState(
    'GoPay: Pembayaran QRIS sebesar Rp18.500 di Kopi Kenangan Margonda berhasil pada 09:15 WIB.'
  );
  const sandboxResult = useMemo(
    () => parseNotificationText(sandboxText, notifRules),
    [sandboxText, notifRules]
  );

  // Rule editor sheet
  const [ruleOpen, setRuleOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<NotifRule | null>(null);
  const [rName, setRName] = useState('');
  const [rProvider, setRProvider] = useState('');
  const [rPackage, setRPackage] = useState('');
  const [rKeywords, setRKeywords] = useState('');
  const [rType, setRType] = useState<TransactionType>('expense');
  const [rAmountRegex, setRAmountRegex] = useState('(?:Rp|IDR)\\s*([\\d.,]+)');
  const [rMerchantRegex, setRMerchantRegex] = useState(
    "(?:di|ke)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|pada)|[.,]|$)"
  );
  const [rAccount, setRAccount] = useState('GoPay');
  const [rCategory, setRCategory] = useState('Makan & Minum');

  const openAddRule = () => {
    setEditingRule(null);
    setRName('');
    setRProvider('');
    setRPackage('');
    setRKeywords('');
    setRType('expense');
    setRAmountRegex('(?:Rp|IDR)\\s*([\\d.,]+)');
    setRMerchantRegex(
      "(?:di|ke)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|pada)|[.,]|$)"
    );
    setRAccount('GoPay');
    setRCategory('Makan & Minum');
    setRuleOpen(true);
  };

  const openEditRule = (rule: NotifRule) => {
    setEditingRule(rule);
    setRName(rule.name);
    setRProvider(rule.provider);
    setRPackage(rule.packageName);
    setRKeywords(rule.keywords.join(', '));
    setRType(rule.type);
    setRAmountRegex(rule.amountRegex);
    setRMerchantRegex(rule.merchantRegex);
    setRAccount(rule.defaultAccountName);
    setRCategory(rule.defaultCategory);
    setRuleOpen(true);
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rName.trim() || !rProvider.trim()) return;
    const payload = {
      name: rName.trim(),
      provider: rProvider.trim(),
      packageName: rPackage.trim(),
      keywords: rKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      type: rType,
      amountRegex: rAmountRegex.trim() || '(?:Rp|IDR)\\s*([\\d.,]+)',
      merchantRegex: rMerchantRegex.trim(),
      defaultAccountName: rAccount.trim() || rProvider.trim(),
      defaultCategory: rCategory.trim() || 'Lainnya',
      enabled: editingRule?.enabled ?? true,
    };

    if (editingRule) {
      updateNotifRule(editingRule.id, payload);
      onNotify('Aturan parser diperbarui.');
    } else {
      addNotifRule(payload);
      onNotify('Aturan parser baru ditambahkan.');
    }
    setRuleOpen(false);
  };

  const handleAuth = async (mode: 'signin' | 'signup') => {
    if (!email.trim() || !password) return;
    setAuthBusy(true);
    const res =
      mode === 'signin'
        ? await signInSupabase(email.trim(), password)
        : await signUpSupabase(email.trim(), password);
    setAuthBusy(false);
    if (res.error) {
      onNotify(`Gagal: ${res.error}`);
    } else {
      onNotify(
        mode === 'signin'
          ? 'Berhasil masuk akun Sync.'
          : 'Pendaftaran berhasil. Cek email verifikasi jika diaktifkan.'
      );
      await refreshAuthStatus();
      await syncNow();
    }
  };

  const handleExportJson = () => {
    const content = exportAllData();
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daelycampus-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('File backup JSON berhasil diunduh.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importAllData(text);
    onNotify(res.ok ? 'Backup JSON berhasil dipulihkan.' : res.error ?? 'Gagal impor.');
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <header>
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
          Pengaturan, Sync & Parser Notifikasi
        </h1>
        <p className="font-num text-xs text-[var(--text-secondary)] mt-0.5">
          PREFERENSI WORKSTATION · CLOUD SYNC · REGEX SANDBOX
        </p>
      </header>

      {/* 1. Profil & Tampilan */}
      <SpotlightCard className="p-4 md:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Profil & Tampilan</h2>
          <SegmentedControl
            layoutId="settings-theme-toggle"
            size="sm"
            value={settings.theme}
            onChange={(t) => updateSettings({ theme: t })}
            options={[
              { value: 'dark', label: 'OLED Dark', icon: <Moon className="w-3.5 h-3.5" /> },
              { value: 'light', label: 'Paper Light', icon: <Sun className="w-3.5 h-3.5" /> },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Nama Mahasiswa</label>
            <input
              type="text"
              value={settings.name}
              onChange={(e) => updateSettings({ name: e.target.value })}
              className="w-full h-10 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Jurusan / Prodi</label>
            <input
              type="text"
              value={settings.major}
              onChange={(e) => updateSettings({ major: e.target.value })}
              className="w-full h-10 px-3 rounded-lg surface-elevated text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">Semester</label>
            <input
              type="number"
              min={1}
              max={14}
              value={settings.semester}
              onChange={(e) => updateSettings({ semester: Math.max(1, Number(e.target.value) || 1) })}
              className="w-full h-10 px-3 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Target Budget Bulanan (Rp)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={settings.monthlyBudget}
              onChange={(e) =>
                updateSettings({
                  monthlyBudget: Number.parseInt(e.target.value.replace(/[^\d]/g, ''), 10) || 0,
                })
              }
              className="w-full h-10 px-3 rounded-lg surface-elevated font-num text-sm text-[var(--text-primary)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={settings.autoApproveNotif}
              onChange={(e) => updateSettings({ autoApproveNotif: e.target.checked })}
              className="accent-[#10B981] w-4 h-4"
            />
            <span>Auto-Approve hasil tangkapan notifikasi (langsung potong saldo)</span>
          </label>

          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span>Pengingat kelas:</span>
            <input
              type="number"
              min={5}
              max={60}
              value={settings.classReminderMinutes}
              onChange={(e) =>
                updateSettings({ classReminderMinutes: Math.max(5, Number(e.target.value) || 15) })
              }
              className="w-16 h-8 px-2 rounded-md surface-elevated font-num text-center text-[var(--text-primary)]"
            />
            <span>menit sebelumnya</span>
          </div>
        </div>
      </SpotlightCard>

      {/* 2. Cloud Sync Supabase */}
      <SpotlightCard className="p-4 md:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#10B981]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Sinkronisasi Cloud (Supabase)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={!isSupabaseConfigured || syncState === 'syncing'}
            className="min-h-[36px] px-3 rounded-lg surface-elevated text-xs font-medium text-[#34D399] disabled:opacity-50 inline-flex items-center gap-1.5 tap-press"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', syncState === 'syncing' && 'animate-spin')} />
            <span>Sinkronkan Sekarang</span>
          </button>
        </div>

        {!isSupabaseConfigured ? (
          <div className="p-3 rounded-lg surface-elevated text-xs text-[var(--text-secondary)] space-y-1">
            <p className="font-num text-[11px] font-semibold text-[#34D399]">
              STATUS // MODE LOKAL (INDEXEDDB)
            </p>
            <p>
              Variabel <code className="font-num text-[#34D399]">VITE_SUPABASE_URL</code> dan{' '}
              <code className="font-num text-[#34D399]">VITE_SUPABASE_ANON_KEY</code> belum diisi di{' '}
              <code className="font-num">.env</code>. Aplikasi tetap berjalan 100% offline-first.
            </p>
          </div>
        ) : supabaseUserEmail ? (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg surface-elevated text-xs">
            <div>
              <p className="text-[var(--text-primary)] font-medium">{supabaseUserEmail}</p>
              <p className="text-[var(--text-secondary)] font-num mt-0.5">
                Sync terakhir: {lastSyncedAt ? formatTime24WIB(lastSyncedAt) : 'Belum pernah'}
              </p>
              <p className="text-[var(--text-secondary)] mt-1">
                Sinkron otomatis saat online dan aplikasi kembali aktif; data tersimpan lokal saat offline.
              </p>
              {syncError && <p className="text-rose-400 mt-0.5">{syncError}</p>}
            </div>
            <button
              type="button"
              onClick={async () => {
                await signOutSupabase();
                await refreshAuthStatus();
                onNotify('Keluar dari akun Sync.');
              }}
              className="px-3 py-1.5 rounded-md border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-rose-400 inline-flex items-center gap-1 tap-press"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="email"
              placeholder="Email akun sync"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 px-3 rounded-lg surface-elevated text-xs text-[var(--text-primary)]"
            />
            <input
              type="password"
              placeholder="Kata sandi"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 px-3 rounded-lg surface-elevated text-xs text-[var(--text-primary)]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleAuth('signin')}
                className="flex-1 h-10 rounded-lg bg-[#10B981] text-[#041B11] text-xs font-semibold tap-press"
              >
                Masuk
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleAuth('signup')}
                className="flex-1 h-10 rounded-lg surface-elevated text-xs font-medium text-[var(--text-primary)] tap-press"
              >
                Daftar
              </button>
            </div>
          </div>
        )}
      </SpotlightCard>

      {/* 3. Aturan & Sandbox Parser Notifikasi */}
      <SpotlightCard className="p-4 md:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-[#10B981]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Aturan & Sandbox Parser Notifikasi
            </h2>
          </div>
          <button
            type="button"
            onClick={openAddRule}
            className="min-h-[36px] px-3 rounded-lg surface-elevated text-xs font-medium text-[#34D399] inline-flex items-center gap-1 tap-press"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Aturan
          </button>
        </div>

        <div className="p-3 rounded-lg surface-elevated space-y-2.5">
          <label className="block font-num text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            LIVE REGEX SANDBOX
          </label>
          <textarea
            rows={2}
            value={sandboxText}
            onChange={(e) => setSandboxText(e.target.value)}
            className="w-full p-2.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] font-num"
          />
          {sandboxResult ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <span className="font-num text-[9px] uppercase text-[var(--text-muted)] block">
                  PROVIDER
                </span>
                <span className="font-semibold text-[#34D399]">{sandboxResult.provider}</span>
              </div>
              <div className="p-2 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <span className="font-num text-[9px] uppercase text-[var(--text-muted)] block">
                  NOMINAL
                </span>
                <span className="font-num font-semibold text-[var(--text-primary)]">
                  {formatRupiah(sandboxResult.amount)}
                </span>
              </div>
              <div className="p-2 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <span className="font-num text-[9px] uppercase text-[var(--text-muted)] block">
                  MERCHANT
                </span>
                <span className="truncate block text-[var(--text-primary)]">{sandboxResult.merchant}</span>
              </div>
              <div className="p-2 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <span className="font-num text-[9px] uppercase text-[var(--text-muted)] block">
                  TIPE / KATEGORI
                </span>
                <span className="text-[var(--text-primary)]">
                  {sandboxResult.type === 'income' ? 'Masuk' : 'Keluar'} · {sandboxResult.category}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-amber-400">
              Belum cocok dengan aturan aktif. Pastikan ada nominal Rp/IDR dan kata kunci provider.
            </p>
          )}
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {notifRules.map((rule) => (
            <div
              key={rule.id}
              className="flex items-center justify-between gap-2 p-2.5 rounded-lg surface-elevated text-xs"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) => updateNotifRule(rule.id, { enabled: e.target.checked })}
                    className="accent-[#10B981]"
                  />
                  <span className="font-medium text-[var(--text-primary)] truncate">{rule.name}</span>
                  <span className="font-num text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    {rule.type}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate font-num">
                  KW: {rule.keywords.join(', ')}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditRule(rule)}
                  className="px-2 py-1 rounded text-[11px] text-[#34D399] hover:bg-[#10B981]/10 tap-press"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => deleteNotifRule(rule.id)}
                  aria-label={`Hapus aturan ${rule.name}`}
                  className="p-1 text-[var(--text-secondary)] hover:text-rose-400 tap-press"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </SpotlightCard>

      {/* 4. Backup, Demo & Reset */}
      <SpotlightCard className="p-4 md:p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Backup & Manajemen Data</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[40px] px-3.5 rounded-lg surface-elevated text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:border-[#10B981]/50 tap-press"
          >
            <Download className="w-3.5 h-3.5 text-[#10B981]" /> Export Backup JSON
          </button>

          <label className="min-h-[40px] px-3.5 rounded-lg surface-elevated text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer hover:border-[#10B981]/50 tap-press">
            <Upload className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Import Backup JSON</span>
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportJson(e)}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => {
              loadDemoData();
              onNotify('Data demo mahasiswa dimuat ulang.');
            }}
            className="min-h-[40px] px-3.5 rounded-lg surface-elevated text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 tap-press"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Muat Data Demo
          </button>

          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="min-h-[40px] px-3.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-xs font-medium text-rose-400 inline-flex items-center gap-1.5 tap-press"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Data Lokal
          </button>
        </div>
      </SpotlightCard>

      <ResponsiveSheet
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        title="Reset data lokal?"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-primary)]">
            Data aplikasi yang tersimpan di perangkat ini akan dihapus dan kembali ke kondisi kosong.
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Data di akun cloud tidak dihapus; data tersebut dapat kembali saat sinkronisasi berikutnya.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetConfirmOpen(false)}
              className="min-h-[40px] px-3 rounded-lg surface-elevated text-xs font-medium text-[var(--text-primary)]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                resetAllData();
                setResetConfirmOpen(false);
                onNotify('Data lokal direset. Data cloud tetap tersimpan.');
              }}
              className="min-h-[40px] px-3 rounded-lg bg-rose-500 text-white text-xs font-semibold"
            >
              Reset lokal
            </button>
          </div>
        </div>
      </ResponsiveSheet>

      {/* Rule Editor Sheet */}
      <ResponsiveSheet
        open={ruleOpen}
        onClose={() => setRuleOpen(false)}
        title={editingRule ? 'Edit Aturan Parser' : 'Tambah Aturan Parser'}
      >
        <form onSubmit={handleSaveRule} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Nama Aturan</label>
              <input
                type="text"
                required
                value={rName}
                onChange={(e) => setRName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg surface-elevated text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Provider</label>
              <input
                type="text"
                required
                placeholder="GoPay / SeaBank / BCA"
                value={rProvider}
                onChange={(e) => setRProvider(e.target.value)}
                className="w-full h-10 px-3 rounded-lg surface-elevated text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Tipe</label>
              <select
                value={rType}
                onChange={(e) => setRType(e.target.value as TransactionType)}
                className="w-full h-10 px-2.5 rounded-lg surface-elevated text-xs"
              >
                <option value="expense">Pengeluaran</option>
                <option value="income">Pemasukan</option>
                <option value="transfer">Transfer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Dompet Default</label>
              <input
                type="text"
                value={rAccount}
                onChange={(e) => setRAccount(e.target.value)}
                className="w-full h-10 px-3 rounded-lg surface-elevated text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Kata Kunci (pisahkan dengan koma)
            </label>
            <input
              type="text"
              value={rKeywords}
              onChange={(e) => setRKeywords(e.target.value)}
              placeholder="gopay, qris, pembayaran"
              className="w-full h-10 px-3 rounded-lg surface-elevated text-xs"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Regex Nominal (grup tangkap 1)
            </label>
            <input
              type="text"
              value={rAmountRegex}
              onChange={(e) => setRAmountRegex(e.target.value)}
              className="w-full h-10 px-3 rounded-lg surface-elevated font-num text-xs"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Regex Merchant (opsional, grup tangkap 1)
            </label>
            <input
              type="text"
              value={rMerchantRegex}
              onChange={(e) => setRMerchantRegex(e.target.value)}
              className="w-full h-10 px-3 rounded-lg surface-elevated font-num text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Android Package (Opsional)</label>
              <input
                type="text"
                value={rPackage}
                onChange={(e) => setRPackage(e.target.value)}
                placeholder="com.gojek.gopay"
                className="w-full h-10 px-3 rounded-lg surface-elevated font-num text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Kategori Default</label>
              <input
                type="text"
                value={rCategory}
                onChange={(e) => setRCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-lg surface-elevated text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-[#10B981] text-[#041B11] font-semibold text-sm tap-press"
          >
            Simpan Aturan
          </button>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
