import { describe, expect, it } from 'vitest';
import {
  constantTimeEqual,
  DEFAULT_WEBHOOK_NOTIF_RULES,
  parseMacroDroidPayload,
  type AccountRow,
} from '../../supabase/functions/macrodroid-webhook/parser';
import { enrichPendingNotificationTransactions } from './supabase';
import { DEFAULT_NOTIF_RULES } from './notifParser';
import type { Account, Transaction } from '@/types';

const SAMPLE_ACCOUNTS: AccountRow[] = [
  { id: 'acc_seabank', name: 'SeaBank' },
  { id: 'acc_gopay', name: 'GoPay' },
  { id: 'acc_dana', name: 'DANA' },
  { id: 'acc_ovo', name: 'OVO' },
  { id: 'acc_banklain', name: 'Bank Lain' },
];

describe('MacroDroid Edge Function — parseMacroDroidPayload', () => {
  it('mem-parse payload GoPay QRIS dengan app_name, title, text, occurred_at', () => {
    const res = parseMacroDroidPayload(
      {
        app_name: 'GoPay',
        title: 'Pembayaran berhasil',
        text: 'Pembayaran QRIS sebesar Rp18.500 di Kopi Kenangan Margonda berhasil.',
        occurred_at: '2026-12-12T09:15:00+07:00',
      },
      DEFAULT_WEBHOOK_NOTIF_RULES,
      SAMPLE_ACCOUNTS
    );

    expect(res.status).toBe('parsed');
    if (res.status === 'parsed') {
      expect(res.transaction.type).toBe('expense');
      expect(res.transaction.amount).toBe(18500);
      expect(res.transaction.account_id).toBe('acc_gopay');
      expect(res.transaction.merchant).toContain('Kopi Kenangan Margonda');
      expect(res.transaction.category).toBe('Kopi & Jajan');
      expect(res.transaction.occurred_at).toBe('2026-12-12T02:15:00.000Z');
    }
  });

  it('mem-parse payload SeaBank transfer masuk ke dompet SeaBank', () => {
    const res = parseMacroDroidPayload(
      {
        app_name: 'SeaBank',
        title: 'Dana Masuk',
        text: 'Kamu menerima dana masuk sebesar Rp1.500.000 dari BUDI SANTOSO.',
        occurred_at: '2026-12-12T08:00:00+07:00',
      },
      DEFAULT_WEBHOOK_NOTIF_RULES,
      SAMPLE_ACCOUNTS
    );

    expect(res.status).toBe('parsed');
    if (res.status === 'parsed') {
      expect(res.transaction.type).toBe('income');
      expect(res.transaction.amount).toBe(1500000);
      expect(res.transaction.account_id).toBe('acc_seabank');
      expect(res.transaction.merchant).toContain('BUDI SANTOSO');
    }
  });

  it('mem-parse payload SeaBank transfer keluar ke Warteg', () => {
    const res = parseMacroDroidPayload(
      {
        app_name: 'SeaBank',
        title: 'Transfer Berhasil',
        text: 'Berhasil transfer ke Warteg Bahari Jaya sebesar Rp 22.000.',
        occurred_at: '2026-12-12T12:30:00+07:00',
      },
      DEFAULT_WEBHOOK_NOTIF_RULES,
      SAMPLE_ACCOUNTS
    );

    expect(res.status).toBe('parsed');
    if (res.status === 'parsed') {
      expect(res.transaction.type).toBe('expense');
      expect(res.transaction.amount).toBe(22000);
      expect(res.transaction.account_id).toBe('acc_seabank');
      expect(res.transaction.category).toBe('Makan & Minum');
    }
  });

  it('mem-parse payload DANA & BCA dan mencocokkan account_id', () => {
    const dana = parseMacroDroidPayload(
      {
        app_name: 'DANA',
        title: 'QRIS Berhasil',
        text: 'Pembayaran QRIS Rp 34.500 di Indomaret Kukusan berhasil.',
      },
      DEFAULT_WEBHOOK_NOTIF_RULES,
      SAMPLE_ACCOUNTS
    );
    expect(dana.status).toBe('parsed');
    if (dana.status === 'parsed') {
      expect(dana.transaction.account_id).toBe('acc_dana');
      expect(dana.transaction.amount).toBe(34500);
    }

    const bca = parseMacroDroidPayload(
      {
        app_name: 'BCA mobile',
        title: 'm-BCA',
        text: 'Pembayaran QRIS IDR 27.500,00 di Fotokopi Teknik UI berhasil.',
      },
      DEFAULT_WEBHOOK_NOTIF_RULES,
      SAMPLE_ACCOUNTS
    );
    expect(bca.status).toBe('parsed');
    if (bca.status === 'parsed') {
      expect(bca.transaction.account_id).toBe('acc_banklain');
      expect(bca.transaction.amount).toBe(27500);
      expect(bca.transaction.category).toBe('Print & Kuliah');
    }
  });

  it('mengabaikan notifikasi sensitif OTP / kode verifikasi demi keamanan', () => {
    const otpRes = parseMacroDroidPayload(
      {
        app_name: 'SeaBank',
        title: 'Kode OTP',
        text: 'Kode OTP kamu 492810. JANGAN BERIKAN kepada siapa pun untuk transaksi Rp 500.000.',
      },
      DEFAULT_WEBHOOK_NOTIF_RULES,
      SAMPLE_ACCOUNTS
    );
    expect(otpRes).toEqual({ status: 'ignored', reason: 'sensitive_otp_filtered' });
  });

  it('mengabaikan notifikasi promo tanpa nominal transaksi', () => {
    const promoRes = parseMacroDroidPayload(
      {
        app_name: 'GoPay',
        title: 'Promo Cashback Spesial!',
        text: 'Yuk jajan hari ini dan dapatkan kejutan seru!',
      },
      DEFAULT_WEBHOOK_NOTIF_RULES,
      SAMPLE_ACCOUNTS
    );
    expect(promoRes).toEqual({ status: 'ignored', reason: 'not_a_transaction' });
  });

  it('validasi constantTimeEqual untuk x-webhook-secret', () => {
    expect(constantTimeEqual('rahasia-super-123', 'rahasia-super-123')).toBe(true);
    expect(constantTimeEqual('rahasia-super-123', 'rahasia-super-124')).toBe(false);
    expect(constantTimeEqual('short', 'longer-secret')).toBe(false);
  });
});

describe('Frontend Sync — enrichPendingNotificationTransactions', () => {
  const accounts: Account[] = [
    { id: 'acc_seabank', name: 'SeaBank', type: 'bank', balance: 500000, color: '#F97316', archived: false, updatedAt: '2026-12-12T00:00:00Z', deletedAt: null },
    { id: 'acc_gopay', name: 'GoPay', type: 'ewallet', balance: 200000, color: '#10B981', archived: false, updatedAt: '2026-12-12T00:00:00Z', deletedAt: null },
  ];

  it('otomatis mem-parse raw_text saat sync jika transaksi pending_review masih memiliki amount 0', () => {
    const unparsedTx: Transaction = {
      id: 'trx_md_1',
      type: 'expense',
      accountId: 'acc_gopay',
      toAccountId: null,
      amount: 0,
      adminFee: 0,
      category: 'Lainnya',
      merchant: '',
      note: 'Auto-catat MacroDroid',
      occurredAt: '2026-12-12T09:00:00Z',
      source: 'notification',
      status: 'pending_review',
      rawText: 'SeaBank: Kamu menerima dana masuk sebesar Rp750.000 dari ORANG TUA pada 08:30 WIB.',
      updatedAt: '2026-12-12T09:00:00Z',
      deletedAt: null,
    };

    const enriched = enrichPendingNotificationTransactions(
      [unparsedTx],
      DEFAULT_NOTIF_RULES,
      accounts
    );

    expect(enriched[0]?.amount).toBe(750000);
    expect(enriched[0]?.type).toBe('income');
    expect(enriched[0]?.accountId).toBe('acc_seabank');
    expect(enriched[0]?.merchant).toContain('ORANG TUA');
  });

  it('tidak mengubah transaksi confirmed atau pending_review yang sudah ter-parse lengkap', () => {
    const alreadyParsed: Transaction = {
      id: 'trx_md_2',
      type: 'expense',
      accountId: 'acc_gopay',
      toAccountId: null,
      amount: 25000,
      adminFee: 0,
      category: 'Makan & Minum',
      merchant: 'Warteg Kampus',
      note: 'Auto-catat',
      occurredAt: '2026-12-12T12:00:00Z',
      source: 'notification',
      status: 'pending_review',
      rawText: 'GoPay: Pembayaran QRIS sebesar Rp25.000 di Warteg Kampus berhasil.',
      updatedAt: '2026-12-12T12:00:00Z',
      deletedAt: null,
    };

    const result = enrichPendingNotificationTransactions(
      [alreadyParsed],
      DEFAULT_NOTIF_RULES,
      accounts
    );
    expect(result[0]).toEqual(alreadyParsed);
  });
});
