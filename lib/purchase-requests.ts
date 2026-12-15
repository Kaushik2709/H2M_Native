import type { PurchaseRequest } from '@/types';

/**
 * What the buyer should see for their latest purchase request on a car
 * (GET /purchase-requests/vehicle/:id returns the newest one in any status).
 */
export type RequestView =
  /** Nothing open: the normal buttons. */
  | { kind: 'none' }
  | { kind: 'pending' }
  /** Approved: the car is held for the buyer until `holdUntil` (if known). */
  | { kind: 'approved'; holdUntil: string | null }
  | { kind: 'declined'; reason: string | null }
  /** Cancelled by the dealer (or by someone other than the buyer): explain, then the normal buttons. */
  | { kind: 'cancelled'; byDealer: boolean; reason: string | null }
  /** The approval lapsed without a sale and the car was released: explain, then the normal buttons. */
  | { kind: 'expired' }
  | { kind: 'completed' };

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

const timeOf = (value: unknown): number | null => {
  if (typeof value !== 'string' || !value) return null;
  const at = new Date(value).getTime();
  return Number.isFinite(at) ? at : null;
};

/** Why the dealer declined (the API's `rejectionReason`; older APIs keep it in `dealerNotes`). */
export const declineReasonOf = (request: PurchaseRequest): string | null =>
  text(request.rejectionReason) || text(request.dealerNotes);

/** Why the request was cancelled, if anyone said. Approval notes are never shown as a reason. */
export const cancelReasonOf = (request: PurchaseRequest): string | null =>
  text(request.cancellationReason)
  || text(request.rejectionReason)
  || (request.cancelledBy === 'dealer' ? text(request.dealerNotes) : null);

export function requestView(request: PurchaseRequest | null | undefined, now = Date.now()): RequestView {
  if (!request) return { kind: 'none' };
  switch (request.status) {
    case 'pending':
      return { kind: 'pending' };
    case 'approved':
    case 'payment_pending': {
      // The API expires lapsed approvals; until it has, don't show a hold that has ended.
      const deadline = timeOf(request.paymentDeadline);
      if (deadline !== null && deadline <= now) return { kind: 'expired' };
      return { kind: 'approved', holdUntil: deadline !== null ? request.paymentDeadline ?? null : null };
    }
    case 'rejected':
      return { kind: 'declined', reason: declineReasonOf(request) };
    case 'cancelled':
      // The buyer's own cancellation needs no explanation.
      if (request.cancelledBy === 'buyer') return { kind: 'none' };
      return { kind: 'cancelled', byDealer: request.cancelledBy === 'dealer', reason: cancelReasonOf(request) };
    case 'expired':
      return { kind: 'expired' };
    case 'completed':
      return { kind: 'completed' };
    default:
      return { kind: 'none' };
  }
}

/** Requests that can still change on the dealer's side are polled; the rest are settled. */
export function requestPollMs(view: RequestView): number | null {
  if (view.kind === 'pending') return 5_000;
  // An approval changes rarely (sale, dealer cancel, 48-hour expiry): check now and then.
  if (view.kind === 'approved') return 30_000;
  return null;
}

export type RequestNotice = { title: string; description: string; tone: 'success' | 'danger' | 'info' };

/** A toast for a change the poll picked up, or null when nothing worth saying changed. */
export function requestChangeNotice(
  previous: PurchaseRequest | null | undefined,
  next: PurchaseRequest | null | undefined,
  now = Date.now(),
): RequestNotice | null {
  if (!previous || !next || previous.id !== next.id) return null;
  const before = requestView(previous, now);
  const after = requestView(next, now);
  if (before.kind === after.kind) return null;
  switch (after.kind) {
    case 'approved':
      return {
        title: 'Request approved',
        description: "The dealer approved your purchase request. They'll contact you to arrange payment and paperwork.",
        tone: 'success',
      };
    case 'declined':
      return {
        title: 'Request declined',
        description: after.reason ? `The dealer declined your request: ${after.reason}` : 'The dealer declined your purchase request.',
        tone: 'danger',
      };
    case 'cancelled':
      return {
        title: 'Request cancelled',
        description: `${after.byDealer ? 'The dealer cancelled your purchase request' : 'Your purchase request was cancelled'}${after.reason ? `: ${after.reason}` : '.'}`,
        tone: 'info',
      };
    case 'expired':
      return {
        title: 'Approval expired',
        description: 'The 48-hour hold ended without a sale, so the car was released. You can send a new request.',
        tone: 'info',
      };
    case 'completed':
      return { title: 'Purchase completed', description: 'The dealer marked this sale complete.', tone: 'success' };
    default:
      return null;
  }
}

export type RequestStatusLabel = { label: string; tone: 'success' | 'warning' | 'danger' | 'muted' };

/** A plain status for the buyer's list of requests. */
export function requestStatusLabel(request: PurchaseRequest, now = Date.now()): RequestStatusLabel {
  const view = requestView(request, now);
  switch (view.kind) {
    case 'pending':
      return { label: 'Waiting for the dealer', tone: 'warning' };
    case 'approved':
      return { label: 'Approved, car held', tone: 'success' };
    case 'declined':
      return { label: 'Declined', tone: 'danger' };
    case 'cancelled':
      return { label: view.byDealer ? 'Cancelled by the dealer' : 'Cancelled', tone: 'muted' };
    case 'expired':
      return { label: 'Approval expired', tone: 'muted' };
    case 'completed':
      return { label: 'Completed', tone: 'success' };
    default:
      return { label: request.status === 'cancelled' ? 'Cancelled by you' : 'Closed', tone: 'muted' };
  }
}

/** The reason shown under a declined or cancelled request, if any. */
export function requestReason(request: PurchaseRequest, now = Date.now()): string | null {
  const view = requestView(request, now);
  if (view.kind === 'declined' || view.kind === 'cancelled') return view.reason;
  return null;
}

/**
 * Whether a new purchase request for this car can be sent, as the API decides
 * (POST /purchase-requests): a live, active listing whose car is available or
 * reserved. Otherwise why not: `sold`, or `unavailable` (withdrawn or off the
 * catalogue). Older APIs without `listingStatus` go by `isActive`.
 */
export function newRequestBlock(
  car: { saleStatus?: string | null; isActive?: boolean | null; listingStatus?: string | null } | null | undefined,
): 'sold' | 'unavailable' | null {
  if (!car) return null;
  const sale = car.saleStatus || 'available';
  if (sale === 'sold') return 'sold';
  if (sale !== 'available' && sale !== 'reserved') return 'unavailable';
  if (car.isActive === false) return 'unavailable';
  if ((car.listingStatus || 'live') !== 'live') return 'unavailable';
  return null;
}
