import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {
  constantTimeEqual,
  DEFAULT_WEBHOOK_NOTIF_RULES,
  parseMacroDroidPayload,
  type AccountRow,
  type MacroDroidWebhookPayload,
  type NotifRuleRow,
} from './parser.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

async function parseRequestBody(req: Request): Promise<MacroDroidWebhookPayload | null> {
  const contentType = (req.headers.get('content-type') ?? '').toLowerCase();
  const raw = await req.text();
  if (!raw.trim()) return null;

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(raw);
    return {
      app_name: params.get('app_name') ?? undefined,
      title: params.get('title') ?? undefined,
      text: params.get('text') ?? undefined,
      occurred_at: params.get('occurred_at') ?? undefined,
      package_name: params.get('package_name') ?? undefined,
      user_id: params.get('user_id') ?? undefined,
    };
  }

  try {
    return JSON.parse(raw) as MacroDroidWebhookPayload;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Metode harus POST' }, 405);
  }

  // 1. Validasi konfigurasi secret server
  const expectedSecret = (Deno.env.get('MACRODROID_WEBHOOK_SECRET') ?? '').trim();
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  const defaultUserId = (Deno.env.get('MACRODROID_TARGET_USER_ID') ?? '').trim();

  if (!expectedSecret || !supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Server belum dikonfigurasi lengkap. Pastikan MACRODROID_WEBHOOK_SECRET, SUPABASE_URL, dan SUPABASE_SERVICE_ROLE_KEY sudah diset.',
      },
      500
    );
  }

  // 2. Autentikasi header statis x-webhook-secret (bebas dari expired JWT 1 jam)
  const incomingSecret = (req.headers.get('x-webhook-secret') ?? '').trim();
  if (!incomingSecret || !constantTimeEqual(incomingSecret, expectedSecret)) {
    return jsonResponse({ ok: false, error: 'Unauthorized: x-webhook-secret tidak valid' }, 401);
  }

  // 3. Baca payload { app_name, title, text, occurred_at }
  const payload = await parseRequestBody(req);
  if (!payload) {
    return jsonResponse({ ok: false, error: 'Body JSON tidak valid atau kosong' }, 400);
  }

  const targetUserId = (payload.user_id ?? defaultUserId).trim();
  if (!targetUserId) {
    return jsonResponse(
      {
        ok: false,
        error:
          'user_id tidak ditemukan. Set secret MACRODROID_TARGET_USER_ID di Supabase atau kirim field user_id di payload.',
      },
      400
    );
  }

  // 4. Ambil aturan notif_rules & daftar dompet milik user dari Supabase
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [rulesRes, accountsRes] = await Promise.all([
    supabase
      .from('notif_rules')
      .select(
        'id, name, provider, package_name, keywords, type, amount_regex, merchant_regex, default_account_name, default_category, enabled'
      )
      .eq('user_id', targetUserId)
      .is('deleted_at', null)
      .eq('enabled', true),
    supabase
      .from('accounts')
      .select('id, name, archived, deleted_at')
      .eq('user_id', targetUserId)
      .is('deleted_at', null)
      .eq('archived', false),
  ]);

  const userRules: NotifRuleRow[] =
    !rulesRes.error && Array.isArray(rulesRes.data) && rulesRes.data.length > 0
      ? (rulesRes.data as NotifRuleRow[])
      : DEFAULT_WEBHOOK_NOTIF_RULES;

  const userAccounts: AccountRow[] =
    !accountsRes.error && Array.isArray(accountsRes.data)
      ? (accountsRes.data as AccountRow[])
      : [];

  // 5. Parse raw_text menggunakan aturan notifParser
  const result = parseMacroDroidPayload(payload, userRules, userAccounts);

  if (result.status === 'ignored') {
    return jsonResponse({
      ok: true,
      ignored: true,
      reason: result.reason,
    });
  }

  const parsed = result.transaction;

  // Pastikan target account_id ada di tabel accounts milik user ini (cegah FK error jika belum sync awal)
  let finalAccountId = parsed.account_id;
  if (!userAccounts.some((a) => a.id === finalAccountId)) {
    const slug = parsed.account_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'wallet';
    finalAccountId = `acc_${targetUserId.replace(/-/g, '').slice(0, 8)}_${slug}`;
    await supabase.from('accounts').upsert(
      {
        id: finalAccountId,
        user_id: targetUserId,
        name: parsed.account_name,
        type: parsed.account_name.toLowerCase().includes('bank') ? 'bank' : 'ewallet',
        balance: 0,
        color: '#10B981',
        archived: false,
        updated_at: new Date().toISOString(),
        deleted_at: null,
      },
      { onConflict: 'id' }
    );
  }

  // 6. Cegah duplikat apabila MacroDroid memicu notifikasi yang sama dua kali dalam ±2 menit
  const occurredMs = new Date(parsed.occurred_at).getTime();
  const windowStart = new Date(occurredMs - 120_000).toISOString();
  const windowEnd = new Date(occurredMs + 120_000).toISOString();

  const { data: existingDupes } = await supabase
    .from('transactions')
    .select('id')
    .eq('user_id', targetUserId)
    .eq('source', 'notification')
    .eq('amount', parsed.amount)
    .eq('raw_text', parsed.raw_text)
    .is('deleted_at', null)
    .gte('occurred_at', windowStart)
    .lte('occurred_at', windowEnd)
    .limit(1);

  if (existingDupes && existingDupes.length > 0) {
    return jsonResponse({
      ok: true,
      duplicate: true,
      transaction_id: existingDupes[0]?.id,
    });
  }

  // 7. Simpan transaksi hasil parsing ke antrean pending_review
  const nowIso = new Date().toISOString();
  const txId = `trx_md_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  const { error: insertError } = await supabase.from('transactions').insert({
    id: txId,
    user_id: targetUserId,
    type: parsed.type,
    account_id: finalAccountId,
    to_account_id: null,
    amount: parsed.amount,
    admin_fee: 0,
    category: parsed.category,
    merchant: parsed.merchant,
    note: parsed.note,
    occurred_at: parsed.occurred_at,
    source: 'notification',
    status: 'pending_review',
    raw_text: parsed.raw_text,
    updated_at: nowIso,
    deleted_at: null,
  });

  if (insertError) {
    return jsonResponse(
      { ok: false, error: `Gagal menyimpan transaksi: ${insertError.message}` },
      500
    );
  }

  return jsonResponse(
    {
      ok: true,
      transaction: {
        id: txId,
        type: parsed.type,
        account_id: finalAccountId,
        amount: parsed.amount,
        category: parsed.category,
        merchant: parsed.merchant,
        status: 'pending_review',
        occurred_at: parsed.occurred_at,
        matched_rule: parsed.matched_rule_name,
      },
    },
    201
  );
});
