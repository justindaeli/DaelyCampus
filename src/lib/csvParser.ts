import type { Transaction, TransactionType } from '@/types';
import { parseIndonesianAmount } from './notifParser';

export interface CsvParseResult {
  headers: string[];
  rows: string[][];
}

export interface CsvColumnMapping {
  dateIndex: number;
  descriptionIndex: number;
  amountIndex: number;
  creditIndex: number; // -1 jika hanya 1 kolom nominal
  debitIndex: number; // -1 jika hanya 1 kolom nominal
}

export interface CsvPreviewRow {
  rowIndex: number;
  occurredAt: string;
  description: string;
  amount: number;
  type: TransactionType;
  isDuplicate: boolean;
}

export function parseCsvText(text: string): CsvParseResult {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) return { headers: [], rows: [] };

  const firstLine = lines[0] ?? '';
  const delimiter = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitLine(firstLine);
  const rows = lines.slice(1).map(splitLine);
  return { headers, rows };
}

function parseFlexibleDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return new Date().toISOString();

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const dt = new Date(trimmed);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }

  // DD/MM/YYYY atau DD-MM-YYYY
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (dmy) {
    const d = Number.parseInt(dmy[1] ?? '1', 10);
    const m = Number.parseInt(dmy[2] ?? '1', 10);
    let y = Number.parseInt(dmy[3] ?? '2026', 10);
    if (y < 100) y += 2000;
    const dt = new Date(y, m - 1, d, 12, 0, 0);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }

  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? new Date().toISOString() : fallback.toISOString();
}

export function buildCsvPreview(
  rows: string[][],
  mapping: CsvColumnMapping,
  existingTransactions: Transaction[],
  targetAccountId: string
): CsvPreviewRow[] {
  const existingKeys = new Set(
    existingTransactions
      .filter((t) => !t.deletedAt && t.accountId === targetAccountId)
      .map((t) => {
        const dateKey = t.occurredAt.slice(0, 10);
        const descKey = (t.merchant || t.note).trim().toLowerCase();
        return `${dateKey}|${t.amount}|${descKey}`;
      })
  );

  const preview: CsvPreviewRow[] = [];

  rows.forEach((cols, idx) => {
    const rawDate = cols[mapping.dateIndex] ?? '';
    const rawDesc = cols[mapping.descriptionIndex] ?? 'Transaksi CSV';
    const occurredAt = parseFlexibleDate(rawDate);

    let amount = 0;
    let type: TransactionType = 'expense';

    if (mapping.debitIndex >= 0 || mapping.creditIndex >= 0) {
      const debitVal = mapping.debitIndex >= 0 ? parseIndonesianAmount(cols[mapping.debitIndex] ?? '') : 0;
      const creditVal = mapping.creditIndex >= 0 ? parseIndonesianAmount(cols[mapping.creditIndex] ?? '') : 0;
      if (creditVal > 0 && debitVal === 0) {
        amount = creditVal;
        type = 'income';
      } else {
        amount = debitVal || creditVal;
        type = 'expense';
      }
    } else if (mapping.amountIndex >= 0) {
      const rawAmt = (cols[mapping.amountIndex] ?? '').trim();
      const isNegative = rawAmt.startsWith('-') || /\bDB\b/i.test(rawAmt);
      const isCredit = rawAmt.startsWith('+') || /\bCR\b/i.test(rawAmt);
      amount = parseIndonesianAmount(rawAmt);
      type = isCredit && !isNegative ? 'income' : 'expense';
    }

    if (amount <= 0) return;

    const dedupeKey = `${occurredAt.slice(0, 10)}|${amount}|${rawDesc.trim().toLowerCase()}`;
    preview.push({
      rowIndex: idx + 1,
      occurredAt,
      description: rawDesc.trim() || 'Transaksi CSV',
      amount,
      type,
      isDuplicate: existingKeys.has(dedupeKey),
    });
  });

  return preview;
}
