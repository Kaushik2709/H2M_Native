/**
 * Hand2Mart handling a purchase's RC transfer and paperwork. The buyer asks
 * for it on a purchase request; an admin marks each step as it happens
 * (Admin → Purchases & RC). The API owns the step list; these are the shapes
 * and labels the screens share.
 */

export type RcStepState = 'pending' | 'done' | 'skipped';
export type RcTransferStatus = 'open' | 'on_hold' | 'completed' | 'cancelled';

export interface RcTransferStep {
  key: string;
  label: string;
  detail?: string;
  state: RcStepState;
  at?: string | null;
}

export interface RcTransfer {
  id: string;
  status: RcTransferStatus;
  steps: RcTransferStep[];
  stepsDone: number;
  stepsTotal: number;
  /** The first step still to do, or null when none is left. */
  currentStep: string | null;
  rtoApplicationNumber?: string | null;
  requestedBy?: 'buyer' | 'admin' | string;
  createdAt?: string;
  updatedAt?: string;
  completedAt?: string | null;
  /** Admin only. */
  adminNotes?: string | null;
  purchaseRequestId?: string;
}

/** One row of the admin's Purchases & RC list. */
export interface AdminRcRow {
  purchaseRequestId: string;
  requestStatus: string;
  offeredPrice: number;
  requestedAt: string;
  vehicle: {
    id: string;
    title: string;
    city?: string | null;
    state?: string | null;
    image?: string | null;
    registrationNumber?: string | null;
    rcDocumentUrl?: string | null;
    rcRegisteredName?: string | null;
    rcMatchStatus?: string | null;
    saleStatus?: string | null;
  } | null;
  buyer: { id: string; name: string; email?: string | null; phone?: string | null } | null;
  seller: { kind: 'dealer' | 'private' | string; name: string; phone?: string | null; email?: string | null } | null;
  rcTransfer: RcTransfer | null;
}

export interface AdminRcList {
  steps: { key: string; label: string; detail?: string }[];
  rows: AdminRcRow[];
}

export const RC_STATUS_LABEL: Record<RcTransferStatus, string> = {
  open: 'In progress',
  on_hold: 'On hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const RC_STATUS_TONE: Record<RcTransferStatus, 'soft-primary' | 'soft-warning' | 'soft-success' | 'soft-muted'> = {
  open: 'soft-primary',
  on_hold: 'soft-warning',
  completed: 'soft-success',
  cancelled: 'soft-muted',
};

export const statusLabel = (status: string) => RC_STATUS_LABEL[status as RcTransferStatus] || status;
export const statusTone = (status: string) => RC_STATUS_TONE[status as RcTransferStatus] || 'soft-muted';

/** "3 of 10 steps · Next: Filed with the RTO", or the end state. */
export function progressText(transfer: Pick<RcTransfer, 'status' | 'stepsDone' | 'stepsTotal' | 'currentStep'>): string {
  if (transfer.status === 'completed') return 'Done: the car is registered in your name';
  if (transfer.status === 'cancelled') return 'Stopped';
  const count = `${transfer.stepsDone} of ${transfer.stepsTotal} steps`;
  return transfer.currentStep ? `${count} · Next: ${transfer.currentStep}` : count;
}

/** Percent of steps done or skipped, for the progress bar. */
export function progressPercent(transfer: Pick<RcTransfer, 'stepsDone' | 'stepsTotal'>): number {
  if (!transfer.stepsTotal) return 0;
  return Math.round(Math.min(1, Math.max(0, transfer.stepsDone / transfer.stepsTotal)) * 100);
}

/** Requests that ended without a sale have no RC to transfer. */
const ENDED = ['rejected', 'cancelled', 'expired'];

/**
 * Whether to show a request's RC transfer to the buyer or the dealer: not a
 * cancelled one, and not once the request ended without a sale (unless the
 * transfer had already finished).
 */
export function showRcTransfer(request: { status: string; rcTransfer?: RcTransfer | null }): request is { status: string; rcTransfer: RcTransfer } {
  const transfer = request.rcTransfer;
  if (!transfer || transfer.status === 'cancelled') return false;
  return !ENDED.includes(request.status) || transfer.status === 'completed';
}

/** An open transfer whose request ended without a sale: the admin should cancel it. */
export function transferOutlivedRequest(row: Pick<AdminRcRow, 'requestStatus' | 'rcTransfer'>): boolean {
  return ENDED.includes(row.requestStatus) && !!row.rcTransfer && (row.rcTransfer.status === 'open' || row.rcTransfer.status === 'on_hold');
}

/** Whether the buyer can still ask Hand2Mart to handle the transfer for this request. */
export function canAskForRcTransfer(request: { status: string; rcTransfer?: RcTransfer | null }): boolean {
  if (ENDED.includes(request.status)) return false;
  return !request.rcTransfer || request.rcTransfer.status === 'cancelled';
}

/** The admin's choice for one step: what the API takes. */
export const STEP_STATES: { value: RcStepState; label: string }[] = [
  { value: 'pending', label: 'To do' },
  { value: 'done', label: 'Done' },
  { value: 'skipped', label: 'Not needed' },
];

/** Only the steps whose state the admin changed, for PATCH /admin/rc-transfers/:id. */
export function changedSteps(before: RcTransferStep[], after: Record<string, RcStepState>): Record<string, RcStepState> {
  const out: Record<string, RcStepState> = {};
  for (const step of before) {
    const next = after[step.key];
    if (next && next !== step.state) out[step.key] = next;
  }
  return out;
}

/** Text the admin's search box matches against. */
export function searchText(row: AdminRcRow): string {
  return [
    row.vehicle?.title, row.vehicle?.registrationNumber, row.vehicle?.rcRegisteredName, row.vehicle?.city,
    row.buyer?.name, row.buyer?.email, row.buyer?.phone, row.seller?.name, row.seller?.phone,
    row.rcTransfer?.rtoApplicationNumber, row.requestStatus, row.rcTransfer ? statusLabel(row.rcTransfer.status) : 'not handled',
  ].filter(Boolean).join(' ').toLowerCase();
}
