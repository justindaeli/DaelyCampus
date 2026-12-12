import { describe, expect, it } from 'vitest';
import { DEFAULT_NOTIF_RULES, parseIndonesianAmount, parseNotificationText } from './notifParser';

describe('parseIndonesianAmount', () => {
  it('mengubah format rupiah titik dan desimal ,00 dengan benar', () => {
    expect(parseIndonesianAmount('18.500')).toBe(18500);
    expect(parseIndonesianAmount('1.250.000,00')).toBe(1250000);
    expect(parseIndonesianAmount('45,000.00')).toBe(45000);
  });
});

describe('parseNotificationText — notifikasi bank & e-wallet Indonesia', () => {
  it('1. GoPay QRIS pembayaran di kantin/kopi', () => {
    const res = parseNotificationText(
      'GoPay: Pembayaran QRIS sebesar Rp18.500 di Kopi Kenangan Margonda berhasil pada 09:15 WIB.'
    );
    expect(res).not.toBeNull();
    expect(res?.provider).toBe('GoPay');
    expect(res?.type).toBe('expense');
    expect(res?.amount).toBe(18500);
    expect(res?.merchant).toContain('Kopi Kenangan Margonda');
    expect(res?.category).toBe('Kopi & Jajan');
  });

  it('2. SeaBank transfer masuk (uang saku)', () => {
    const res = parseNotificationText(
      'SeaBank: Kamu menerima dana masuk sebesar Rp1.500.000 dari BUDI SANTOSO pada 08:02 WIB.'
    );
    expect(res).not.toBeNull();
    expect(res?.provider).toBe('SeaBank');
    expect(res?.type).toBe('income');
    expect(res?.amount).toBe(1500000);
    expect(res?.merchant).toContain('BUDI SANTOSO');
  });

  it('3. SeaBank transfer keluar ke merchant/orang lain', () => {
    const res = parseNotificationText(
      'SeaBank: Berhasil transfer ke Warteg Bahari Jaya sebesar Rp 22.000 pada 12:30 WIB.'
    );
    expect(res).not.toBeNull();
    expect(res?.provider).toBe('SeaBank');
    expect(res?.type).toBe('expense');
    expect(res?.amount).toBe(22000);
    expect(res?.merchant).toContain('Warteg Bahari Jaya');
    expect(res?.category).toBe('Makan & Minum');
  });

  it('4. GoPay Top-Up masuk', () => {
    const res = parseNotificationText(
      'GoPay: Top up saldo masuk Rp 200.000 dari SeaBank berhasil.'
    );
    expect(res).not.toBeNull();
    expect(res?.provider).toBe('GoPay');
    expect(res?.type).toBe('income');
    expect(res?.amount).toBe(200000);
  });

  it('5. DANA pembayaran QRIS di Indomaret', () => {
    const res = parseNotificationText(
      'DANA: Pembayaran QRIS Rp 34.500 di Indomaret Kukusan berhasil pada 17:45.'
    );
    expect(res).not.toBeNull();
    expect(res?.provider).toBe('DANA');
    expect(res?.type).toBe('expense');
    expect(res?.amount).toBe(34500);
    expect(res?.merchant).toContain('Indomaret Kukusan');
    expect(res?.category).toBe('Belanja');
  });

  it('6. OVO pembayaran transportasi / jajan', () => {
    const res = parseNotificationText(
      'OVO: Pembayaran di GrabBike Kampus sebesar Rp14.000 berhasil menggunakan OVO Cash.'
    );
    expect(res).not.toBeNull();
    expect(res?.provider).toBe('OVO');
    expect(res?.type).toBe('expense');
    expect(res?.amount).toBe(14000);
    expect(res?.category).toBe('Transport');
  });

  it('7. BCA m-BCA pembayaran QRIS fotokopi/kuliah', () => {
    const res = parseNotificationText(
      'm-BCA: Pembayaran QRIS IDR 27.500,00 di Fotokopi Teknik UI berhasil.'
    );
    expect(res).not.toBeNull();
    expect(res?.provider).toBe('BCA');
    expect(res?.type).toBe('expense');
    expect(res?.amount).toBe(27500);
    expect(res?.merchant).toContain('Fotokopi Teknik UI');
    expect(res?.category).toBe('Print & Kuliah');
  });

  it("8. Livin' by Mandiri pembayaran QRIS", () => {
    const res = parseNotificationText(
      "Livin' by Mandiri: Transaksi QRIS sebesar Rp 42.000 di Mie Gacoan Depok berhasil."
    );
    expect(res).not.toBeNull();
    expect(res?.provider).toBe('Mandiri');
    expect(res?.type).toBe('expense');
    expect(res?.amount).toBe(42000);
    expect(res?.merchant).toContain('Mie Gacoan Depok');
    expect(res?.category).toBe('Makan & Minum');
  });

  it('9. ShopeePay pembayaran belanja online', () => {
    const res = parseNotificationText(
      'ShopeePay: Pembayaran sebesar Rp 89.000 di Tokopedia Store berhasil.'
    );
    expect(res).not.toBeNull();
    expect(res?.provider).toBe('ShopeePay');
    expect(res?.type).toBe('expense');
    expect(res?.amount).toBe(89000);
  });

  it('10. Menolak teks acak tanpa nominal dan tidak crash pada regex kustom rusak', () => {
    expect(parseNotificationText('Halo jangan lupa kumpul tugas besok')).toBeNull();

    const brokenRules = [
      ...DEFAULT_NOTIF_RULES,
      {
        ...DEFAULT_NOTIF_RULES[0]!,
        id: 'broken_rule',
        amountRegex: '([unclosed',
      },
    ];
    const safeRes = parseNotificationText(
      'GoPay: Bayar Rp 15.000 di Kantin Fasilkom berhasil',
      brokenRules
    );
    expect(safeRes?.amount).toBe(15000);
  });
});
