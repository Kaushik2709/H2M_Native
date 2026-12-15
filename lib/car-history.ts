import { buyerActionsFor } from './buyer-actions';
import type { CarHistoryOffer } from '@/types';

// "H2M Car History": a paid report on one car. Payments aren't open yet, so
// asking for one only records interest (POST /vehicles/:id/history-requests,
// action 'view' when the modal opens and 'pay' on Continue). Admins read the
// requests under /admin/car-history-requests.

export const CAR_HISTORY_ITEMS = [
  { value: 'rc_history', label: 'RC and ownership transfer history' },
  { value: 'service_record', label: 'Service record' },
  { value: 'insurance_claims', label: 'Insurance and claims' },
  { value: 'challans_loan', label: 'Challans and loan' },
] as const;

export type CarHistoryItem = (typeof CAR_HISTORY_ITEMS)[number]['value'];

/** Every item, in report order (all are ticked when the modal opens). */
export const ALL_CAR_HISTORY_ITEMS: CarHistoryItem[] = CAR_HISTORY_ITEMS.map((item) => item.value);

export const isCarHistoryItem = (value: unknown): value is CarHistoryItem =>
  CAR_HISTORY_ITEMS.some((item) => item.value === value);

export const historyItemLabel = (value: string): string =>
  CAR_HISTORY_ITEMS.find((item) => item.value === value)?.label || value;

export type CarHistoryStatus = 'viewed' | 'pay_clicked' | 'paid';
export type CarHistoryFilter = CarHistoryStatus | 'all';

export const CAR_HISTORY_STATUS_LABEL: Record<CarHistoryStatus, string> = {
  viewed: 'Opened',
  pay_clicked: 'Chose to pay',
  paid: 'Paid',
};

export type CarHistorySource = 'car_page' | 'chat';

export const CAR_HISTORY_SOURCE_LABEL: Record<CarHistorySource, string> = {
  car_page: 'Car page',
  chat: 'Chat',
};

/**
 * The car page's "View vehicle history":
 * - `sign_in` for signed-out visitors (like the purchase buttons);
 * - `hidden` for dealers (buying is off for them; see buyer-actions), admins
 *   and the car's owner, and until the car has loaded;
 * - `show` for everyone else who is signed in.
 */
export type HistoryCta = 'hidden' | 'sign_in' | 'show';

export function historyCtaFor(
  user: { id: string; userType?: string } | null | undefined,
  vehicle: { ownerId?: string } | null | undefined,
): HistoryCta {
  if (!vehicle) return 'hidden';
  if (!user) return 'sign_in';
  if (user.userType === 'admin' || user.id === vehicle.ownerId) return 'hidden';
  // A dealer on another dealer's car can't buy it, so no history either.
  return buyerActionsFor(user, vehicle).purchase ? 'show' : 'hidden';
}

export const SUPPORT_SESSION_HISTORY_NOTE =
  'This is a support session, so nothing was recorded. Only the account holder can ask for a vehicle history.';

/** A request refused because an admin is in a support session. */
export const isSupportSessionRefusal = (result: { code?: string }): boolean => result.code === 'impersonation_forbidden';

/** Why a history request wasn't saved, in words for the person. */
export function historyError(result: { code?: string; error?: string; status?: number; field?: string }): string {
  if (isSupportSessionRefusal(result)) return SUPPORT_SESSION_HISTORY_NOTE;
  if (result.code === 'own_listing') return "This is your own car, so there's no history to ask for.";
  if (result.status === 404 || result.code === 'not_found') return "This car isn't listed any more.";
  if (result.code === 'invalid_field') {
    return result.field === 'items' ? 'Choose at least one thing for the report.' : 'Something in the request was not right. Please try again.';
  }
  return 'Your request could not be saved. Please try again.';
}

/** POST /vehicles/:id/history-requests answers with the request as it now stands. */
export type CarHistoryRequestResult = { status: CarHistoryStatus; items: string[]; payments: 'not_open' };

/** Ticks or unticks one item, keeping report order. */
export function toggleHistoryItem(items: readonly CarHistoryItem[], value: CarHistoryItem, checked: boolean): CarHistoryItem[] {
  const chosen = new Set(items);
  if (checked) chosen.add(value);
  else chosen.delete(value);
  return ALL_CAR_HISTORY_ITEMS.filter((item) => chosen.has(item));
}

/** "Continue to payment" needs at least one item and the paid-report acknowledgement. */
export function canContinue(view: { items: readonly string[]; acknowledged: boolean; busy?: boolean; supportSession?: boolean }): boolean {
  return view.items.length > 0 && view.acknowledged && !view.busy && !view.supportSession;
}

/** What the modal says once the request is saved. */
export function historySavedText(carName: string): string {
  const car = carName.trim() || 'this car';
  return `Payments aren't open yet. We've saved your request for ${car} and will let you know as soon as you can unlock it.`;
}

/** The message's H2M Car History offer when it names a car, else null. */
export function carHistoryOfferOf(message: { car_history_offer?: unknown }): CarHistoryOffer | null {
  const raw = message.car_history_offer;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { listing_id: id, listing_name: name } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || !id.trim()) return null;
  return { listing_id: id.trim(), listing_name: typeof name === 'string' ? name.trim() : '' };
}

type NamedMessage = { car_history_offer?: unknown; cards?: readonly ({ id?: string; title?: string } | null | undefined)[] };

/**
 * The name of the chat's car for the history modal: the newest offer or car
 * card about it, else the thread's car title, else '' (the modal reads it).
 */
export function chatCarName(listingId: string, messages: readonly NamedMessage[], threadCarTitle?: string | null): string {
  if (!listingId) return '';
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const offer = carHistoryOfferOf(messages[i]);
    if (offer?.listing_id === listingId && offer.listing_name) return offer.listing_name;
    const card = messages[i].cards?.find((c) => c?.id === listingId && typeof c.title === 'string' && c.title.trim());
    if (card?.title) return card.title.trim();
  }
  return threadCarTitle?.trim() || '';
}

// The admin's Vehicle history tab (GET /admin/car-history-requests).

export type CarHistoryCounts = { interested: number; readyToPay: number; paid: number; requests: number };
export type CarHistoryByCar = { vehicleId: string; title: string; interested: number; readyToPay: number; paid: number };
export type CarHistoryRequestRow = {
  id: string;
  status: CarHistoryStatus;
  items: string[];
  itemLabels: string[];
  source: string | null;
  views: number;
  createdAt: string;
  updatedAt: string;
  payClickedAt: string | null;
  paidAt: string | null;
  user: { id: string; name: string; email: string; userType: string } | null;
  vehicle: { id: string; title: string } | null;
};
export type CarHistoryAdmin = { counts: CarHistoryCounts; byCar: CarHistoryByCar[]; requests: CarHistoryRequestRow[] };

export const CAR_HISTORY_FILTERS: CarHistoryFilter[] = ['all', 'viewed', 'pay_clicked', 'paid'];

export const historyFilterLabel = (filter: CarHistoryFilter): string =>
  filter === 'all' ? 'All' : CAR_HISTORY_STATUS_LABEL[filter];

export const historyStatusLabel = (status: string): string =>
  CAR_HISTORY_STATUS_LABEL[status as CarHistoryStatus] || status;

/** "Car page", "Chat", or '' when it wasn't recorded. */
export const historySourceLabel = (source: string | null | undefined): string =>
  (source && CAR_HISTORY_SOURCE_LABEL[source as CarHistorySource]) || source || '';

/** The chosen items as labels (the API's own labels first). */
export function requestItemLabels(row: Pick<CarHistoryRequestRow, 'items' | 'itemLabels'>): string[] {
  if (Array.isArray(row.itemLabels) && row.itemLabels.length) return row.itemLabels;
  return Array.isArray(row.items) ? row.items.map(historyItemLabel) : [];
}

/** "1 view", "3 views". */
export const viewsText = (views: number): string => `${views} ${views === 1 ? 'view' : 'views'}`;
