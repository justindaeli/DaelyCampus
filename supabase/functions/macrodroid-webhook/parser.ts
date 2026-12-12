// Pure TypeScript notification parser for Supabase Edge Function (Deno & Node compatible)
// Selaras dengan src/lib/notifParser.ts agar hasil parsing server & frontend konsisten 100%.

export type TransactionType = 'expense' | 'income' | 'transfer';

export interface NotifRuleRow {
  id: string;
  name: string;
  provider: string;
  package_name: string;
  keywords: string[];
  type: TransactionType;
  amount_regex: string;
  merchant_regex: string;
  default_account_name: string;
  default_category: string;
  enabled: boolean;
}

export interface AccountRow {
  id: string;
  name: string;
  archived?: boolean;
  deleted_at?: string | null;
}

export interface MacroDroidWebhookPayload {
  app_name?: string;
  title?: string;
  text?: string;
  occurred_at?: string;
  package_name?: string;
  user_id?: string;
}

export interface ParsedWebhookTransaction {
  type: TransactionType;
  account_id: string;
  account_name: string;
  provider: string;
  amount: number;
  category: string;
  merchant: string;
  note: string;
  occurred_at: string;
  raw_text: string;
  matched_rule_id: string;
  matched_rule_name: string;
}

export const SENSITIVE_OTP_REGEX =
  /\b(otp|kode\s+verifikasi|kode\s+rahasia|pin\s+transaksi|jangan\s+berikan|verification\s+code)\b/i;

export const DEFAULT_WEBHOOK_NOTIF_RULES: NotifRuleRow[] = [
  {
    id: 'rule_gopay_out',
    name: 'GoPay Pembayaran / QRIS',
    provider: 'GoPay',
    package_name: 'com.gojek.gopay',
    keywords: ['gopay', 'bayar', 'pembayaran', 'qris', 'transaksi berhasil'],
    type: 'expense',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:di|ke|merchant)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|pakai|menggunakan|pada|sebesar|senilai|Rp|IDR)|[.,]|$)",
    default_account_name: 'GoPay',
    default_category: 'Makan & Minum',
    enabled: true,
  },
  {
    id: 'rule_gopay_in',
    name: 'GoPay Top-Up / Saldo Masuk',
    provider: 'GoPay',
    package_name: 'com.gojek.gopay',
    keywords: ['gopay', 'top up', 'top-up', 'masuk', 'berhasil ditambah', 'terima saldo'],
    type: 'income',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:dari|via|melalui)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|pada)|[.,]|$)",
    default_account_name: 'GoPay',
    default_category: 'Uang Saku',
    enabled: true,
  },
  {
    id: 'rule_seabank_in',
    name: 'SeaBank Dana Masuk',
    provider: 'SeaBank',
    package_name: 'id.co.bankbkemobile.digitalbank',
    keywords: ['seabank', 'menerima', 'dana masuk', 'transfer masuk', 'kredit'],
    type: 'income',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:dari)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:ke|sebesar|pada|berhasil)|[.,]|$)",
    default_account_name: 'SeaBank',
    default_category: 'Uang Saku',
    enabled: true,
  },
  {
    id: 'rule_seabank_out',
    name: 'SeaBank Transfer Keluar / Bayar',
    provider: 'SeaBank',
    package_name: 'id.co.bankbkemobile.digitalbank',
    keywords: ['seabank', 'transfer ke', 'berhasil transfer', 'pembayaran', 'qris', 'top up'],
    type: 'expense',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:ke|di)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:sebesar|senilai|berhasil|pada|Rp|IDR)|[.,]|$)",
    default_account_name: 'SeaBank',
    default_category: 'Belanja',
    enabled: true,
  },
  {
    id: 'rule_dana_in',
    name: 'DANA Terima Saldo / Top-Up',
    provider: 'DANA',
    package_name: 'id.dana',
    keywords: ['dana', 'berhasil terima', 'saldo masuk', 'top up berhasil', 'isi saldo'],
    type: 'income',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:dari|via)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|pada)|[.,]|$)",
    default_account_name: 'DANA',
    default_category: 'Uang Saku',
    enabled: true,
  },
  {
    id: 'rule_dana_out',
    name: 'DANA Pembayaran / Kirim',
    provider: 'DANA',
    package_name: 'id.dana',
    keywords: ['dana', 'bayar', 'kirim', 'pembayaran', 'qris'],
    type: 'expense',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:di|ke)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|pada|Rp|IDR)|[.,]|$)",
    default_account_name: 'DANA',
    default_category: 'Makan & Minum',
    enabled: true,
  },
  {
    id: 'rule_ovo_out',
    name: 'OVO Pembayaran / QRIS',
    provider: 'OVO',
    package_name: 'ovo.id',
    keywords: ['ovo', 'pembayaran', 'bayar', 'qris', 'transaksi'],
    type: 'expense',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:di|ke)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|menggunakan|pada|sebesar|Rp|IDR)|[.,]|$)",
    default_account_name: 'OVO',
    default_category: 'Kopi & Jajan',
    enabled: true,
  },
  {
    id: 'rule_shopeepay_out',
    name: 'ShopeePay Pembayaran / Transfer',
    provider: 'ShopeePay',
    package_name: 'com.shopee.id',
    keywords: ['shopeepay', 'pembayaran', 'bayar', 'qris', 'transfer'],
    type: 'expense',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:di|ke)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|pada|Rp|IDR)|[.,]|$)",
    default_account_name: 'ShopeePay',
    default_category: 'Belanja',
    enabled: true,
  },
  {
    id: 'rule_bca_in',
    name: 'BCA Transfer Masuk',
    provider: 'BCA',
    package_name: 'com.bca',
    keywords: ['bca', 'dana masuk', 'kredit', 'transfer masuk', 'menerima'],
    type: 'income',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:dari)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:ke|sebesar|pada)|[.,]|$)",
    default_account_name: 'Bank Lain',
    default_category: 'Uang Saku',
    enabled: true,
  },
  {
    id: 'rule_bca_out',
    name: 'BCA m-BCA / QRIS / Debit',
    provider: 'BCA',
    package_name: 'com.bca',
    keywords: ['bca', 'm-bca', 'mybca', 'qris', 'debit', 'pembayaran', 'transfer'],
    type: 'expense',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:di|ke|merchant)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|senilai|pada|Rp|IDR)|[.,]|$)",
    default_account_name: 'Bank Lain',
    default_category: 'Belanja',
    enabled: true,
  },
  {
    id: 'rule_mandiri_out',
    name: "Livin' by Mandiri Transaksi",
    provider: 'Mandiri',
    package_name: 'id.bmri.livin',
    keywords: ['mandiri', 'livin', 'qris', 'pembayaran', 'transfer', 'debit'],
    type: 'expense',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:di|ke)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|senilai|pada|Rp|IDR)|[.,]|$)",
    default_account_name: 'Bank Lain',
    default_category: 'Belanja',
    enabled: true,
  },
  {
    id: 'rule_bri_out',
    name: 'BRI / BRImo Transaksi',
    provider: 'BRI',
    package_name: 'id.co.bri.brimo',
    keywords: ['bri', 'brimo', 'qris', 'pembayaran', 'transfer'],
    type: 'expense',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:di|ke)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|senilai|pada|Rp|IDR)|[.,]|$)",
    default_account_name: 'Bank Lain',
    default_category: 'Belanja',
    enabled: true,
  },
  {
    id: 'rule_qris_generic',
    name: 'QRIS Umum',
    provider: 'QRIS',
    package_name: '',
    keywords: ['qris', 'pembayaran berhasil', 'transaksi berhasil'],
    type: 'expense',
    amount_regex: '(?:Rp|IDR)\\s*([\\d.,]+)',
    merchant_regex:
      "(?:di|ke|merchant)\\s+([A-Za-z0-9\\s&.'-]{2,40}?)(?:\\s+(?:berhasil|sebesar|senilai|pada|Rp|IDR)|[.,]|$)",
    default_account_name: 'GoPay',
    default_category: 'Makan & Minum',
    enabled: true,
  },
];

const FALLBACK_ACCOUNT_ID_BY_NAME: Record<string, string> = {
  seabank: 'acc_seabank',
  gopay: 'acc_gopay',
  dana: 'acc_dana',
  ovo: 'acc_ovo',
  shopeepay: 'acc_shopeepay',
  'bank lain': 'acc_banklain',
  bca: 'acc_banklain',
  mandiri: 'acc_banklain',
  bri: 'acc_banklain',
  tunai: 'acc_tunai',
};

export function parseIndonesianAmount(rawNumber: string): number {
  let cleaned = rawNumber.trim().replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;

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
  const lower = text.toLowerCase();
  if (type === 'income') {
    if (lower.includes('beasiswa')) return 'Beasiswa';
    if (lower.includes('asisten') || lower.includes('lab')) return 'Asisten Lab';
    if (lower.includes('freelance') || lower.includes('project')) return 'Freelance';
    return fallback || 'Uang Saku';
  }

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
    return input.match(new RegExp(pattern, 'i'));
  } catch {
    return null;
  }
}

export function normalizeOccurredAt(occurredAt?: string, rawText?: string): string {
  if (occurredAt && occurredAt.trim()) {
    const dt = new Date(occurredAt.trim());
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString();
    }
  }
  const now = new Date();
  if (rawText) {
    const match = rawText.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:WIB|WITA|WIT)?\b/i);
    if (match) {
      const hh = Number.parseInt(match[1] ?? '0', 10);
      const mm = Number.parseInt(match[2] ?? '0', 10);
      now.setHours(hh, mm, 0, 0);
    }
  }
  return now.toISOString();
}

export function composeRawNotificationText(payload: MacroDroidWebhookPayload): string {
  const app = (payload.app_name ?? '').trim();
  const title = (payload.title ?? '').trim();
  const text = (payload.text ?? '').trim();

  const parts: string[] = [];
  if (app && !title.toLowerCase().includes(app.toLowerCase()) && !text.toLowerCase().includes(app.toLowerCase())) {
    parts.push(`${app}:`);
  }
  if (title && !text.toLowerCase().includes(title.toLowerCase())) {
    parts.push(title);
  }
  if (text) {
    parts.push(text);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function resolveAccountId(
  accountName: string,
  provider: string,
  accounts: AccountRow[]
): { id: string; name: string } {
  const active = accounts.filter((a) => !a.archived && !a.deleted_at);
  const accLower = accountName.trim().toLowerCase();
  const provLower = provider.trim().toLowerCase();

  const exact = active.find((a) => a.name.trim().toLowerCase() === accLower);
  if (exact) return { id: exact.id, name: exact.name };

  const byProvider = active.find((a) => a.name.trim().toLowerCase().includes(provLower));
  if (byProvider) return { id: byProvider.id, name: byProvider.name };

  if (active[0]) {
    return { id: active[0].id, name: active[0].name };
  }

  const fallbackId =
    FALLBACK_ACCOUNT_ID_BY_NAME[accLower] ??
    FALLBACK_ACCOUNT_ID_BY_NAME[provLower] ??
    'acc_gopay';
  return { id: fallbackId, name: accountName || provider || 'GoPay' };
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function parseMacroDroidPayload(
  payload: MacroDroidWebhookPayload,
  rules: NotifRuleRow[] = DEFAULT_WEBHOOK_NOTIF_RULES,
  accounts: AccountRow[] = []
):
  | { status: 'ignored'; reason: 'empty_payload' | 'sensitive_otp_filtered' | 'not_a_transaction' }
  | { status: 'parsed'; transaction: ParsedWebhookTransaction } {
  const rawText = composeRawNotificationText(payload);
  if (!rawText) {
    return { status: 'ignored', reason: 'empty_payload' };
  }

  if (SENSITIVE_OTP_REGEX.test(rawText)) {
    return { status: 'ignored', reason: 'sensitive_otp_filtered' };
  }

  const lower = rawText.toLowerCase();
  const activeRules = (rules.length > 0 ? rules : DEFAULT_WEBHOOK_NOTIF_RULES).filter((r) => r.enabled);
  const pkgLower = (payload.package_name ?? '').trim().toLowerCase();
  const appLower = (payload.app_name ?? '').trim().toLowerCase();
  const isIncomeHint = detectIncomeCue(lower);
  const isTopUpTransferHint = detectTransferCue(lower);

  let bestRule: NotifRuleRow | null = null;
  let bestScore = -1;

  for (const rule of activeRules) {
    let score = 0;
    const rulePkg = (rule.package_name ?? '').trim().toLowerCase();
    const provLower = rule.provider.trim().toLowerCase();

    if (pkgLower && rulePkg && pkgLower === rulePkg) {
      score += 10;
    }
    if (provLower && (lower.includes(provLower) || (appLower && appLower.includes(provLower)))) {
      score += 6;
    }

    let keywordHits = 0;
    for (const kw of rule.keywords ?? []) {
      const k = kw.trim().toLowerCase();
      if (k && lower.includes(k)) {
        keywordHits += 1;
      }
    }

    if (keywordHits === 0 && score === 0) continue;
    score += keywordHits * 2;

    if (isIncomeHint && rule.type === 'income') {
      score += 5;
    } else if (!isIncomeHint && rule.type === 'expense') {
      score += 2;
    }

    if (provLower === 'qris') {
      score -= 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  if (!bestRule || bestScore < 2) {
    return { status: 'ignored', reason: 'not_a_transaction' };
  }

  const amountMatch =
    safeRegexMatch(bestRule.amount_regex, rawText) ??
    rawText.match(/(?:Rp|IDR)\s*([\d.,]+)/i);
  const amount = parseIndonesianAmount(amountMatch?.[1] ?? '');

  if (amount <= 0) {
    return { status: 'ignored', reason: 'not_a_transaction' };
  }

  const merchantMatch = safeRegexMatch(bestRule.merchant_regex, rawText);
  let merchant = (merchantMatch?.[1] ?? '').trim().replace(/[\s.,:-]+$/, '').trim();
  if (!merchant) {
    merchant = (payload.app_name ?? '').trim() || bestRule.provider;
  }

  let finalType: TransactionType = bestRule.type;
  if (isTopUpTransferHint && bestRule.provider !== 'GoPay' && bestRule.provider !== 'DANA') {
    finalType = 'transfer';
  }

  const category = guessCategoryFromText(
    `${merchant} ${rawText}`,
    bestRule.default_category,
    finalType
  );

  const resolvedAccount = resolveAccountId(
    bestRule.default_account_name || bestRule.provider,
    bestRule.provider,
    accounts
  );

  return {
    status: 'parsed',
    transaction: {
      type: finalType,
      account_id: resolvedAccount.id,
      account_name: resolvedAccount.name,
      provider: bestRule.provider,
      amount,
      category,
      merchant,
      note: `Auto-catat MacroDroid (${bestRule.provider})`,
      occurred_at: normalizeOccurredAt(payload.occurred_at, rawText),
      raw_text: rawText,
      matched_rule_id: bestRule.id,
      matched_rule_name: bestRule.name,
    },
  };
}
