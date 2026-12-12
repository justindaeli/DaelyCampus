import { afterEach, describe, expect, it } from 'vitest';
import { useAppStore } from './useAppStore';

describe('notification transaction capture', () => {
  afterEach(() => {
    useAppStore.getState().resetAllData();
  });

  it('starts fresh without sample courses, transactions, tasks, habits, or notes', () => {
    useAppStore.getState().resetAllData();
    const state = useAppStore.getState();

    expect(state.courses).toHaveLength(0);
    expect(state.transactions).toHaveLength(0);
    expect(state.tasks).toHaveLength(0);
    expect(state.habits).toHaveLength(0);
    expect(state.notes).toHaveLength(0);
    expect(state.accounts.every((account) => account.balance === 0)).toBe(true);
  });

  it('does not add the same financial notification more than once', () => {
    useAppStore.getState().resetAllData();
    const notification = 'GoPay: Pembayaran QRIS sebesar Rp18.500 di Merchant Contoh berhasil pada 09:15 WIB.';

    expect(useAppStore.getState().ingestNotificationText(notification, 'com.gojek.gopay').ok).toBe(true);
    const duplicate = useAppStore.getState().ingestNotificationText(notification, 'com.gojek.gopay');

    expect(duplicate.ok).toBe(false);
    expect(duplicate.message).toMatch(/sudah pernah dicatat/i);
    expect(useAppStore.getState().transactions).toHaveLength(1);
  });

  it('updates the wallet balance only after a captured transaction is confirmed', () => {
    useAppStore.getState().resetAllData();
    const result = useAppStore.getState().ingestNotificationText(
      'GoPay: Pembayaran QRIS sebesar Rp18.500 di Merchant Contoh berhasil pada 09:15 WIB.',
      'com.gojek.gopay'
    );
    expect(result.ok).toBe(true);
    expect(useAppStore.getState().accounts.find((account) => account.id === 'acc_gopay')?.balance).toBe(0);

    if (result.tx) useAppStore.getState().confirmPendingTransaction(result.tx.id);
    expect(useAppStore.getState().accounts.find((account) => account.id === 'acc_gopay')?.balance).toBe(-18500);
  });

  it('queues imported local records for the first cloud sync', () => {
    useAppStore.getState().resetAllData();
    const importedCourse = {
      id: 'imported-course',
      updatedAt: '2026-12-12T10:00:00.000Z',
      deletedAt: null,
      name: 'Kalkulus',
    };

    expect(useAppStore.getState().importAllData(JSON.stringify({ courses: [importedCourse] })).ok).toBe(true);
    expect(useAppStore.getState().syncQueue).toContainEqual(
      expect.objectContaining({ table: 'courses', recordId: 'imported-course' })
    );
  });
});
