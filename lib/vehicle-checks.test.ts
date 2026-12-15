import { describe, expect, it } from 'vitest';
import { recordsRows, shortDate, type RecordsCheck } from './vehicle-checks';

const check = (over: Partial<RecordsCheck> = {}): RecordsCheck => ({
  checkedAt: '2026-12-06T10:00:00.000Z', source: "Owner's mParivahan app", ownerCount: 1, rcStatus: 'ACTIVE',
  hypothecation: 'none', blacklisted: false, pendingChallans: 0, insuranceValidUntil: '2027-03-31', pucValidUntil: '2026-11-01', fitnessValidUntil: null, ...over,
});

describe('vehicle record checks', () => {
  it('shows buyers only the facts that were checked', () => {
    const rows = recordsRows(check(), new Date('2026-12-06'));
    expect(rows.map((r) => r.label)).toEqual(['Loan on the RC', 'Pending challans', 'Blacklist', 'RC status', 'Insurance on record', 'Pollution certificate']);
    expect(rows.find((r) => r.label === 'Pollution certificate')?.tone).toBe('bad');
    expect(rows.find((r) => r.label === 'RC status')?.value).toBe('Active');
    expect(recordsRows(check({ hypothecation: 'unknown', pendingChallans: null, blacklisted: null, rcStatus: null, insuranceValidUntil: null, pucValidUntil: null }))).toEqual([]);
    expect(recordsRows(null)).toEqual([]);
  });

  it('flags a loan and pending challans', () => {
    const rows = recordsRows(check({ hypothecation: 'active', pendingChallans: 2 }));
    expect(rows[0]).toEqual({ label: 'Loan on the RC', value: 'Loan recorded', tone: 'bad' });
    expect(rows[1]).toEqual({ label: 'Pending challans', value: '2', tone: 'bad' });
  });

  it('formats dates', () => {
    expect(shortDate('2027-03-31')).toBe('31 Mar 2027');
    expect(shortDate(null)).toBeNull();
    expect(shortDate('soon')).toBeNull();
  });
});
