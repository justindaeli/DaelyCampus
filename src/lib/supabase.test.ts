import { describe, expect, it } from 'vitest';
import { mergeInitialSyncRecords } from './supabase';

describe('mergeInitialSyncRecords', () => {
  it('uses existing cloud records over fresh local defaults but preserves local-only records', () => {
    const local = [
      { id: 'default-account', updatedAt: '2026-12-12T10:00:00.000Z', balance: 0 },
      { id: 'local-course', updatedAt: '2026-12-12T10:00:00.000Z', name: 'Local course' },
    ];
    const remote = [
      { id: 'default-account', updatedAt: '2026-12-01T10:00:00.000Z', balance: 250000 },
      { id: 'cloud-course', updatedAt: '2026-12-01T10:00:00.000Z', name: 'Cloud course' },
    ];

    expect(mergeInitialSyncRecords(local, remote)).toEqual([
      remote[0],
      remote[1],
      local[1],
    ]);
  });
});
