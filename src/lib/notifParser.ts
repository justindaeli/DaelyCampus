import type { NotifRule, TransactionType } from '@/types';

export interface ParsedNotification {
  provider: string;
  accountName: string;
  type: TransactionType;
  amount: number;
  merchant: string;
  category: string;
  occurredAt: string;
  matchedRuleId: string;
  matchedRuleName: string;
  rawText: string;
}

const BASE_UPDATED_AT = '2026-01-01T00:00:00.000Z';

export const DEFAULT_NOTIF_RULES: NotifRule[] = [
  {
    id: 'rule_gopay_out',
    name: 'GoPay Pembayaran / QRIS',
    provider: 'GoPay',
    packageName: 'com.gojek.gopay',
    keywords: ['gopay', 'bayar', 'pembayaran', 'qris', 'transaksi berhasil'],
    type: 'expense',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:di|ke|merchant)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:berhasil|pakai|menggunakan|pada|sebesar|senilai|Rp|IDR)|[.,]|$)',
    defaultAccountName: 'GoPay',
    defaultCategory: 'Makan & Minum',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_gopay_in',
    name: 'GoPay Top-Up / Saldo Masuk',
    provider: 'GoPay',
    packageName: 'com.gojek.gopay',
    keywords: ['gopay', 'top up', 'top-up', 'masuk', 'berhasil ditambah', 'terima saldo'],
    type: 'income',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:dari|via|melalui)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:berhasil|pada)|[.,]|$)',
    defaultAccountName: 'GoPay',
    defaultCategory: 'Uang Saku',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_seabank_in',
    name: 'SeaBank Dana Masuk',
    provider: 'SeaBank',
    packageName: 'id.co.bankbkemobile.digitalbank',
    keywords: ['seabank', 'menerima', 'dana masuk', 'transfer masuk', 'kredit'],
    type: 'income',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:dari)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:ke|sebesar|pada|berhasil)|[.,]|$)',
    defaultAccountName: 'SeaBank',
    defaultCategory: 'Uang Saku',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_seabank_out',
    name: 'SeaBank Transfer Keluar / Bayar',
    provider: 'SeaBank',
    packageName: 'id.co.bankbkemobile.digitalbank',
    keywords: ['seabank', 'transfer ke', 'berhasil transfer', 'pembayaran', 'qris', 'top up'],
    type: 'expense',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:ke|di)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:sebesar|senilai|berhasil|pada|Rp|IDR)|[.,]|$)',
    defaultAccountName: 'SeaBank',
    defaultCategory: 'Belanja',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_dana_in',
    name: 'DANA Terima Saldo / Top-Up',
    provider: 'DANA',
    packageName: 'id.dana',
    keywords: ['dana', 'berhasil terima', 'saldo masuk', 'top up berhasil', 'isi saldo'],
    type: 'income',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:dari|via)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:berhasil|pada)|[.,]|$)',
    defaultAccountName: 'DANA',
    defaultCategory: 'Uang Saku',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_dana_out',
    name: 'DANA Pembayaran / Kirim',
    provider: 'DANA',
    packageName: 'id.dana',
    keywords: ['dana', 'bayar', 'kirim', 'pembayaran', 'qris'],
    type: 'expense',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:di|ke)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|pada|Rp|IDR)|[.,]|$)',
    defaultAccountName: 'DANA',
    defaultCategory: 'Makan & Minum',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_ovo_out',
    name: 'OVO Pembayaran / QRIS',
    provider: 'OVO',
    packageName: 'ovo.id',
    keywords: ['ovo', 'pembayaran', 'bayar', 'qris', 'transaksi'],
    type: 'expense',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:di|ke)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:berhasil|menggunakan|pada|sebesar|Rp|IDR)|[.,]|$)',
    defaultAccountName: 'OVO',
    defaultCategory: 'Kopi & Jajan',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_shopeepay_out',
    name: 'ShopeePay Pembayaran / Transfer',
    provider: 'ShopeePay',
    packageName: 'com.shopee.id',
    keywords: ['shopeepay', 'pembayaran', 'bayar', 'qris', 'transfer'],
    type: 'expense',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:di|ke)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|pada|Rp|IDR)|[.,]|$)',
    defaultAccountName: 'ShopeePay',
    defaultCategory: 'Belanja',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_bca_in',
    name: 'BCA Transfer Masuk',
    provider: 'BCA',
    packageName: 'com.bca',
    keywords: ['bca', 'dana masuk', 'kredit', 'transfer masuk', 'menerima'],
    type: 'income',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:dari)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:ke|sebesar|pada)|[.,]|$)',
    defaultAccountName: 'Bank Lain',
    defaultCategory: 'Uang Saku',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_bca_out',
    name: 'BCA m-BCA / QRIS / Debit',
    provider: 'BCA',
    packageName: 'com.bca',
    keywords: ['bca', 'm-bca', 'mybca', 'qris', 'debit', 'pembayaran', 'transfer'],
    type: 'expense',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:di|ke|merchant)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|senilai|pada|Rp|IDR)|[.,]|$)',
    defaultAccountName: 'Bank Lain',
    defaultCategory: 'Belanja',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_mandiri_out',
    name: "Livin' by Mandiri Transaksi",
    provider: 'Mandiri',
    packageName: 'id.bmri.livin',
    keywords: ['mandiri', 'livin', 'qris', 'pembayaran', 'transfer', 'debit'],
    type: 'expense',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:di|ke)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|senilai|pada|Rp|IDR)|[.,]|$)',
    defaultAccountName: 'Bank Lain',
    defaultCategory: 'Belanja',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_bri_out',
    name: 'BRI / BRImo Transaksi',
    provider: 'BRI',
    packageName: 'id.co.bri.brimo',
    keywords: ['bri', 'brimo', 'qris', 'pembayaran', 'transfer'],
    type: 'expense',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:di|ke)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|senilai|pada|Rp|IDR)|[.,]|$)',
    defaultAccountName: 'Bank Lain',
    defaultCategory: 'Belanja',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
  {
    id: 'rule_qris_generic',
    name: 'QRIS Umum',
    provider: 'QRIS',
    packageName: '',
    keywords: ['qris', 'pembayaran berhasil', 'transaksi berhasil'],
    type: 'expense',
    amountRegex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchantRegex: '(?:di|ke|merchant)\\s+([A-Za-z0-9\\s&.\'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|senilai|pada|Rp|IDR)|[.,]|$)',
    defaultAccountName: 'GoPay',
    defaultCategory: 'Makan & Minum',
    enabled: true,
    updatedAt: BASE_UPDATED_AT,
    deletedAt: null,
  },
];

export function parseIndonesianAmount(rawNumber: string): number {
  let cleaned = rawNumber.trim().replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;

  // Hilangkan desimal ,00 atau .00 di akhir (misal 25.000,00 atau 25,000.00)
  if (/,\d{2}$/.test(cleaned)) {
    cleaned = cleaned.replace(/,\d{2}$/, '');
  } else if (/\.\d{2}$/.test(cleaned) && cleaned.includes(',')) {
    cleaned = cleaned.replace(/\.\d{2}$/, '');
  }

  const digitsOnly = cleaned.replace(/[.,]/g, '');
  const parsed = Number.parseInt(digitsOnly, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function guessCategoryFromText(text: string, fallback: string, type: TransactionType): string {
  if (type === 'income') {
    const lower = text.toLowerCase();
    if (lower.includes('beasiswa')) return 'Beasiswa';
    if (lower.includes('asisten') || lower.includes('lab')) return 'Asisten Lab';
    if (lower.includes('freelance') || lower.includes('project')) return 'Freelance';
    return fallback || 'Uang Saku';
  }

  const lower = text.toLowerCase();
  if (/(fotokopi|print|gramedia|atk|buku|kertas|jilid)/.test(lower)) {
    return 'Print & Kuliah';
  }
  if (/(\bkopi\b|kenangan|janji jiwa|fore|starbucks|point coffee|boba|mixue|chatime|cafe|roastery)/.test(lower)) {
    return 'Kopi & Jajan';
  }
  if (/(warteg|warung|kantin|geprek|mie|bakso|soto|padang|nasi|ayam|gofood|grabfood|shopeefood|mcd|kfc|hokben)/.test(lower)) {
    return 'Makan & Minum';
  }
  if (/(gojek|goride|gocar|grab|maxim|transjakarta|mrt|krl|kai|bensin|pertamina|parkir|tol)/.test(lower)) {
    return 'Transport';
  }
  if (/(fotokopi|print|gramedia|atk|kampus|buku|kertas)/.test(lower)) {
    return 'Print & Kuliah';
  }
  if (/(kos|listrik|pln|wifi|indihome|biznet|pulsa|paket data|telkomsel|indosat|xl|by\.u)/.test(lower)) {
    return 'Kos & Tagihan';
  }
  if (/(indomaret|alfamart|alfamidi|tokopedia|shopee|blibli|lazada|uniqlo)/.test(lower)) {
    return 'Belanja';
  }
  if (/(apotek|kimia farma|halodoc|klinik)/.test(lower)) {
    return 'Kesehatan';
  }
  return fallback || 'Lainnya';
}

function extractTimeFromText(text: string, baseDate = new Date()): string {
  const match = text.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:WIB|WITA|WIT)?\b/i);
  if (!match) return baseDate.toISOString();
  const hh = Number.parseInt(match[1] ?? '0', 10);
  const mm = Number.parseInt(match[2] ?? '0', 10);
  const dt = new Date(baseDate);
  dt.setHours(hh, mm, 0, 0);
  return dt.toISOString();
}

function detectIncomeCue(lowerText: string): boolean {
  return /(dana masuk|transfer masuk|saldo masuk|berhasil terima|menerima|top up berhasil|top-up berhasil|isi saldo berhasil|berhasil ditambah|kredit sebesar)/.test(
    lowerText
  );
}

function detectTransferCue(lowerText: string): boolean {
  return /(top up gopay|top-up gopay|top up dana|top up ovo|top up shopeepay|isi saldo gopay|isi saldo dana)/.test(
    lowerText
  );
}

function safeRegexMatch(pattern: string, input: string): RegExpMatchArray | null {
  if (!pattern.trim()) return null;
  try {
    const regex = new RegExp(pattern, 'i');
    return input.match(regex);
  } catch {
    return null;
  }
}

export function parseNotificationText(
  rawText: string,
  rules: NotifRule[] = DEFAULT_NOTIF_RULES,
  packageName?: string
): ParsedNotification | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const activeRules = rules.filter((r) => r.enabled && !r.deletedAt);
  const isIncomeHint = detectIncomeCue(lower);
  const isTopUpTransferHint = detectTransferCue(lower);

  let bestRule: NotifRule | null = null;
  let bestScore = -1;

  for (const rule of activeRules) {
    let score = 0;

    if (packageName && rule.packageName && packageName.toLowerCase() === rule.packageName.toLowerCase()) {
      score += 10;
    }

    const providerLower = rule.provider.toLowerCase();
    if (providerLower && lower.includes(providerLower)) {
      score += 6;
    }

    let keywordHits = 0;
    for (const kw of rule.keywords) {
      const k = kw.trim().toLowerCase();
      if (k && lower.includes(k)) {
        keywordHits += 1;
      }
    }

    if (keywordHits === 0 && score === 0) continue;
    score += keywordHits * 2;

    // Prioritaskan aturan income saat teks jelas menunjukkan dana masuk
    if (isIncomeHint && rule.type === 'income') {
      score += 5;
    } else if (!isIncomeHint && rule.type === 'expense') {
      score += 2;
    }

    // Kurangi skor aturan generic jika ada aturan spesifik
    if (rule.provider.toLowerCase() === 'qris') {
      score -= 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  if (!bestRule || bestScore < 2) {
    return null;
  }

  const amountMatch =
    safeRegexMatch(bestRule.amountRegex, trimmed) ??
    trimmed.match(/(?:Rp|IDR)\s*([\d.,]+)/i);

  const amountRaw = amountMatch?.[1] ?? '';
  const amount = parseIndonesianAmount(amountRaw);
  if (amount <= 0) {
    return null;
  }

  const merchantMatch = safeRegexMatch(bestRule.merchantRegex, trimmed);
  let merchant = (merchantMatch?.[1] ?? '').trim();
  merchant = merchant.replace(/[\s.,:-]+$/, '').trim();
  if (!merchant) {
    merchant = bestRule.provider;
  }

  let finalType: TransactionType = bestRule.type;
  if (isTopUpTransferHint && bestRule.provider !== 'GoPay' && bestRule.provider !== 'DANA') {
    finalType = 'transfer';
  }

  const category = guessCategoryFromText(
    `${merchant} ${trimmed}`,
    bestRule.defaultCategory,
    finalType
  );

  return {
    provider: bestRule.provider,
    accountName: bestRule.defaultAccountName || bestRule.provider,
    type: finalType,
    amount,
    merchant,
    category,
    occurredAt: extractTimeFromText(trimmed),
    matchedRuleId: bestRule.id,
    matchedRuleName: bestRule.name,
    rawText: trimmed,
  };
}
