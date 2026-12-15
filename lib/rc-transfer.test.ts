import { describe, expect, it } from 'vitest';
import { canAskForRcTransfer, changedSteps, progressPercent, progressText, searchText, showRcTransfer, transferOutlivedRequest, type AdminRcRow, type RcTransfer } from './rc-transfer';

const transfer = (patch: Partial<RcTransfer> = {}): RcTransfer => ({
  id: 't1', status: 'open', steps: [], stepsDone: 3, stepsTotal: 10, currentStep: 'Payment received', ...patch,
});

describe('progress', () => {
  it('says how far along it is and what comes next', () => {
    expect(progressText(transfer())).toBe('3 of 10 steps · Next: Payment received');
    expect(progressText(transfer({ currentStep: null, stepsDone: 10 }))).toBe('10 of 10 steps');
    expect(progressText(transfer({ status: 'completed' }))).toBe('Done: the car is registered in your name');
    expect(progressText(transfer({ status: 'cancelled' }))).toBe('Stopped');
  });

  it('turns steps into a bounded percentage', () => {
    expect(progressPercent(transfer())).toBe(30);
    expect(progressPercent(transfer({ stepsTotal: 0 }))).toBe(0);
    expect(progressPercent(transfer({ stepsDone: 12 }))).toBe(100);
  });
});

describe('canAskForRcTransfer', () => {
  it('open or sold requests without a live transfer', () => {
    expect(canAskForRcTransfer({ status: 'pending', rcTransfer: null })).toBe(true);
    expect(canAskForRcTransfer({ status: 'approved' })).toBe(true);
    expect(canAskForRcTransfer({ status: 'completed', rcTransfer: null })).toBe(true);
    expect(canAskForRcTransfer({ status: 'approved', rcTransfer: transfer({ status: 'cancelled' }) })).toBe(true);
  });

  it('not twice, and not on requests that ended without a sale', () => {
    expect(canAskForRcTransfer({ status: 'approved', rcTransfer: transfer() })).toBe(false);
    for (const status of ['rejected', 'cancelled', 'expired']) expect(canAskForRcTransfer({ status, rcTransfer: null })).toBe(false);
  });
});

describe('showRcTransfer', () => {
  it('on open and sold requests', () => {
    expect(showRcTransfer({ status: 'pending', rcTransfer: transfer() })).toBe(true);
    expect(showRcTransfer({ status: 'completed', rcTransfer: transfer() })).toBe(true);
  });

  it('not once the request ended without a sale, unless the transfer finished', () => {
    for (const status of ['rejected', 'cancelled', 'expired']) {
      expect(showRcTransfer({ status, rcTransfer: transfer() })).toBe(false);
      expect(showRcTransfer({ status, rcTransfer: transfer({ status: 'completed' }) })).toBe(true);
    }
    expect(showRcTransfer({ status: 'approved', rcTransfer: transfer({ status: 'cancelled' }) })).toBe(false);
    expect(showRcTransfer({ status: 'approved', rcTransfer: null })).toBe(false);
  });

  it('flags an open transfer left on an ended request for the admin', () => {
    expect(transferOutlivedRequest({ requestStatus: 'cancelled', rcTransfer: transfer() })).toBe(true);
    expect(transferOutlivedRequest({ requestStatus: 'cancelled', rcTransfer: transfer({ status: 'cancelled' }) })).toBe(false);
    expect(transferOutlivedRequest({ requestStatus: 'approved', rcTransfer: transfer() })).toBe(false);
  });
});

describe('changedSteps', () => {
  it('sends only the steps the admin changed', () => {
    const before = [
      { key: 'documents_collected', label: 'Documents collected', state: 'done' as const },
      { key: 'loan_closed', label: 'Loan closed', state: 'pending' as const },
      { key: 'forms_signed', label: 'Forms', state: 'pending' as const },
    ];
    expect(changedSteps(before, { documents_collected: 'done', loan_closed: 'skipped', forms_signed: 'pending' })).toEqual({ loan_closed: 'skipped' });
    expect(changedSteps(before, {})).toEqual({});
  });
});

describe('searchText', () => {
  it('finds a row by registration number, buyer or status', () => {
    const row: AdminRcRow = {
      purchaseRequestId: 'pr1', requestStatus: 'approved', offeredPrice: 1, requestedAt: '2026-12-08',
      vehicle: { id: 'v1', title: 'Honda City', registrationNumber: 'WB02AB1234' },
      buyer: { id: 'b1', name: 'Asha Sen', phone: '9000000001' },
      seller: { kind: 'dealer', name: 'Kolkata Motors' },
      rcTransfer: null,
    };
    const text = searchText(row);
    expect(text).toContain('wb02ab1234');
    expect(text).toContain('asha sen');
    expect(text).toContain('not handled');
  });
});
