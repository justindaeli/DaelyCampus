import type { DayOfWeek } from '@/types';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function generateId(prefix = 'dc'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function toLocalDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseDateISO: string, days: number): string {
  const [y = 2026, m = 1, d = 1] = baseDateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return toLocalDateISO(dt);
}

export function getTodayDayOfWeek(date: Date = new Date()): DayOfWeek | 0 {
  const jsDay = date.getDay(); // 0=Sun, 1=Mon..6=Sat
  return jsDay as DayOfWeek | 0;
}

export function formatRupiah(amount: number, showSign = false): string {
  const abs = Math.round(Math.abs(amount));
  const formatted = abs.toLocaleString('id-ID');
  if (showSign) {
    if (amount > 0) return `+Rp ${formatted}`;
    if (amount < 0) return `-Rp ${formatted}`;
  }
  return amount < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function formatCompactRupiah(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1).replace('.', ',');
    return `${sign}Rp ${val}jt`;
  }
  if (abs >= 1_000) {
    const val = Math.round(abs / 1_000);
    return `${sign}Rp ${val}rb`;
  }
  return `${sign}Rp ${Math.round(abs)}`;
}

export function formatDateLongID(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatDateShortID(dateISO: string): string {
  const [y = 2026, m = 1, d = 1] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

export function formatTime24WIB(isoOrTime: string): string {
  if (/^\d{2}:\d{2}$/.test(isoOrTime)) {
    return `${isoOrTime} WIB`;
  }
  const dt = new Date(isoOrTime);
  if (Number.isNaN(dt.getTime())) return isoOrTime;
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} WIB`;
}

export function getGreetingID(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export interface DeadlineBadgeInfo {
  label: string;
  tone: 'danger' | 'warn' | 'accent' | 'muted';
  daysDiff: number;
}

export function getDeadlineBadge(dueDateISO: string, todayISO = toLocalDateISO()): DeadlineBadgeInfo {
  const [ty = 2026, tm = 1, td = 1] = todayISO.split('-').map(Number);
  const [dy = 2026, dm = 1, dd = 1] = dueDateISO.split('-').map(Number);
  const tMs = new Date(ty, tm - 1, td).getTime();
  const dMs = new Date(dy, dm - 1, dd).getTime();
  const diff = Math.round((dMs - tMs) / 86_400_000);

  if (diff < 0) return { label: 'Terlewat', tone: 'danger', daysDiff: diff };
  if (diff === 0) return { label: 'Hari Ini', tone: 'warn', daysDiff: 0 };
  if (diff === 1) return { label: 'Besok', tone: 'accent', daysDiff: 1 };
  if (diff <= 3) return { label: `H-${diff}`, tone: 'accent', daysDiff: diff };
  return { label: `H-${diff}`, tone: 'muted', daysDiff: diff };
}

export function timeToMinutes(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function getRemainingDaysInMonth(date: Date = new Date()): number {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return Math.max(1, lastDay - date.getDate() + 1);
}

export function getCurrentMonthPrefix(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}
