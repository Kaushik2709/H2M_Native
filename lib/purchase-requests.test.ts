import { describe, expect, it } from 'vitest';
import type { PurchaseRequest } from '@/types';
import { newRequestBlock, requestChangeNotice, requestPollMs, requestReason, requestStatusLabel, requestView } from './purchase-requests';

const NOW = Date.parse('2026-11-17T12:00:00Z');
const request = (patch: Partial<PurchaseRequest>): PurchaseRequest => ({
  id: 'pr1',
  vehicleId: 'v1',
  buyerId: 'b1',
  offeredPrice: 500000,
  status: 'pending',
  createdAt: '2026-11-17T10:00:00Z',
  updatedAt: '2026-11-17T10:00:00Z',
  ...patch,
});

describe('requestView', () => {
  it('no request: the normal buttons', () => {
    expect(requestView(null, NOW)).toEqual({ kind: 'none' });
  });

  it('pending and approved with the hold end', () => {
    expect(requestView(request({}), NOW)).toEqual({ kind: 'pending' });
    expect(requestView(request({ status: 'approved', paymentDeadline: '2026-11-18T12:00:00Z' }), NOW))
      .toEqual({ kind: 'approved', holdUntil: '2026-11-18T12:00:00Z' });
    expect(requestView(request({ status: 'payment_pending' }), NOW)).toEqual({ kind: 'approved', holdUntil: null });
  });

  it('an approval past its deadline reads as expired before the API sweeps it', () => {
    expect(requestView(request({ status: 'approved', paymentDeadline: '2026-11-17T11:59:00Z' }), NOW)).toEqual({ kind: 'expired' });
    expect(requestView(request({ status: 'expired' }), NOW)).toEqual({ kind: 'expired' });
  });

  it('declined with the reason, from rejectionReason or (older APIs) dealerNotes', () => {
    expect(requestView(request({ status: 'rejected', rejectionReason: 'Sold to a walk-in', dealerNotes: 'x' }), NOW))
      .toEqual({ kind: 'declined', reason: 'Sold to a walk-in' });
    expect(requestView(request({ status: 'rejected', dealerNotes: '  Price too low ' }), NOW)).toEqual({ kind: 'declined', reason: 'Price too low' });
    expect(requestView(request({ status: 'rejected' }), NOW)).toEqual({ kind: 'declined', reason: null });
  });

  it('cancelled by the dealer is explained; the buyer\'s own cancel is not', () => {
    expect(requestView(request({ status: 'cancelled', cancelledBy: 'dealer', dealerNotes: 'Car damaged' }), NOW))
      .toEqual({ kind: 'cancelled', byDealer: true, reason: 'Car damaged' });
    expect(requestView(request({ status: 'cancelled', cancelledBy: 'buyer' }), NOW)).toEqual({ kind: 'none' });
  });

  it('a cancel without a known author never shows approval notes as the reason', () => {
    expect(requestView(request({ status: 'cancelled', dealerNotes: 'See you Saturday' }), NOW))
      .toEqual({ kind: 'cancelled', byDealer: false, reason: null });
    expect(requestView(request({ status: 'cancelled', cancellationReason: 'Paperwork issue' }), NOW))
      .toEqual({ kind: 'cancelled', byDealer: false, reason: 'Paperwork issue' });
  });

  it('completed, and unknown statuses fall back to the normal buttons', () => {
    expect(requestView(request({ status: 'completed' }), NOW)).toEqual({ kind: 'completed' });
    expect(requestView(request({ status: 'archived' as never }), NOW)).toEqual({ kind: 'none' });
  });
});

describe('requestPollMs', () => {
  it('polls pending often, approved now and then, and settled requests never', () => {
    expect(requestPollMs({ kind: 'pending' })).toBe(5_000);
    expect(requestPollMs({ kind: 'approved', holdUntil: null })).toBe(30_000);
    for (const kind of ['none', 'expired', 'completed'] as const) expect(requestPollMs({ kind })).toBeNull();
    expect(requestPollMs({ kind: 'declined', reason: null })).toBeNull();
  });
});

describe('requestChangeNotice', () => {
  const pending = request({});
  it('says nothing when nothing changed, or for another request', () => {
    expect(requestChangeNotice(pending, request({ updatedAt: 'later' }), NOW)).toBeNull();
    expect(requestChangeNotice(pending, request({ id: 'pr2', status: 'rejected' }), NOW)).toBeNull();
    expect(requestChangeNotice(null, pending, NOW)).toBeNull();
  });

  it('approval promises no on-site payment', () => {
    const notice = requestChangeNotice(pending, request({ status: 'approved' }), NOW);
    expect(notice?.title).toBe('Request approved');
    expect(notice?.description).not.toMatch(/proceed to payment/i);
  });

  it('a decline carries the reason', () => {
    expect(requestChangeNotice(pending, request({ status: 'rejected', rejectionReason: 'Sold' }), NOW))
      .toMatchObject({ title: 'Request declined', tone: 'danger', description: expect.stringContaining('Sold') });
  });

  it('an approval the dealer cancels or that expires is explained', () => {
    const approved = request({ status: 'approved', paymentDeadline: '2026-11-18T12:00:00Z' });
    expect(requestChangeNotice(approved, request({ status: 'cancelled', cancelledBy: 'dealer', cancellationReason: 'Sold elsewhere' }), NOW))
      .toMatchObject({ title: 'Request cancelled', description: 'The dealer cancelled your purchase request: Sold elsewhere' });
    expect(requestChangeNotice(approved, request({ status: 'expired' }), NOW)).toMatchObject({ title: 'Approval expired' });
  });
});

describe('requestStatusLabel and requestReason', () => {
  it('labels each request for the buyer list', () => {
    expect(requestStatusLabel(request({}), NOW).label).toBe('Waiting for the dealer');
    expect(requestStatusLabel(request({ status: 'approved' }), NOW).label).toBe('Approved, car held');
    expect(requestStatusLabel(request({ status: 'rejected' }), NOW)).toEqual({ label: 'Declined', tone: 'danger' });
    expect(requestStatusLabel(request({ status: 'cancelled', cancelledBy: 'dealer' }), NOW).label).toBe('Cancelled by the dealer');
    expect(requestStatusLabel(request({ status: 'cancelled', cancelledBy: 'buyer' }), NOW).label).toBe('Cancelled by you');
    expect(requestStatusLabel(request({ status: 'expired' }), NOW).label).toBe('Approval expired');
  });

  it('gives a reason only for declined or cancelled requests', () => {
    expect(requestReason(request({ status: 'rejected', rejectionReason: 'Sold' }), NOW)).toBe('Sold');
    expect(requestReason(request({ status: 'approved', dealerNotes: 'Come Saturday' }), NOW)).toBeNull();
  });
});

describe('newRequestBlock', () => {
  it('lets a buyer ask again for a live car that is available or held by someone else', () => {
    expect(newRequestBlock({ saleStatus: 'available', isActive: true, listingStatus: 'live' })).toBeNull();
    expect(newRequestBlock({ saleStatus: 'reserved', isActive: true, listingStatus: 'live' })).toBeNull();
    // Older APIs: no sale or listing status on the car.
    expect(newRequestBlock({ isActive: true })).toBeNull();
  });

  it('says a sold car is sold', () => {
    expect(newRequestBlock({ saleStatus: 'sold', isActive: false, listingStatus: 'live' })).toBe('sold');
  });

  it('says a withdrawn or unlisted car is unavailable', () => {
    expect(newRequestBlock({ saleStatus: 'withdrawn', isActive: false, listingStatus: 'live' })).toBe('unavailable');
    expect(newRequestBlock({ saleStatus: 'available', isActive: false, listingStatus: 'draft' })).toBe('unavailable');
    expect(newRequestBlock({ saleStatus: 'available', isActive: true, listingStatus: 'pending_approval' })).toBe('unavailable');
    expect(newRequestBlock({ saleStatus: 'available', isActive: false })).toBe('unavailable');
  });

  it('does not guess before the car has loaded', () => {
    expect(newRequestBlock(null)).toBeNull();
  });
});
