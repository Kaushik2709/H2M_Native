import { describe, expect, it } from 'vitest';
import {
  ALL_CAR_HISTORY_ITEMS, CAR_HISTORY_FILTERS, CAR_HISTORY_ITEMS, SUPPORT_SESSION_HISTORY_NOTE,
  canContinue, carHistoryOfferOf, chatCarName, historyCtaFor, historyError, historyFilterLabel, historyItemLabel,
  historySavedText, historySourceLabel, historyStatusLabel, isSupportSessionRefusal, requestItemLabels,
  toggleHistoryItem, viewsText,
} from './car-history';

const car = { ownerId: 'owner-1' };

describe('the report items', () => {
  it('lists the four items with their labels, all ticked to start', () => {
    expect(CAR_HISTORY_ITEMS.map((item) => [item.value, item.label])).toEqual([
      ['rc_history', 'RC and ownership transfer history'],
      ['service_record', 'Service record'],
      ['insurance_claims', 'Insurance and claims'],
      ['challans_loan', 'Challans and loan'],
    ]);
    expect(ALL_CAR_HISTORY_ITEMS).toEqual(['rc_history', 'service_record', 'insurance_claims', 'challans_loan']);
    expect(historyItemLabel('service_record')).toBe('Service record');
    expect(historyItemLabel('something_new')).toBe('something_new');
  });

  it('names the statuses and sources the way admins read them', () => {
    expect(historyStatusLabel('viewed')).toBe('Opened');
    expect(historyStatusLabel('pay_clicked')).toBe('Chose to pay');
    expect(historyStatusLabel('paid')).toBe('Paid');
    expect(CAR_HISTORY_FILTERS.map(historyFilterLabel)).toEqual(['All', 'Opened', 'Chose to pay', 'Paid']);
    expect(historySourceLabel('car_page')).toBe('Car page');
    expect(historySourceLabel('chat')).toBe('Chat');
    expect(historySourceLabel(null)).toBe('');
  });
});

describe('historyCtaFor', () => {
  it('shows "View vehicle history" to a signed-in buyer who does not own the car', () => {
    expect(historyCtaFor({ id: 'buyer-1', userType: 'buyer' }, car)).toBe('show');
    expect(historyCtaFor({ id: 'seller-1', userType: 'p2p_seller' }, car)).toBe('show');
  });

  it('sends signed-out visitors to sign in', () => {
    expect(historyCtaFor(null, car)).toBe('sign_in');
    expect(historyCtaFor(undefined, car)).toBe('sign_in');
  });

  it('hides it from dealers, on other dealers’ cars and their own', () => {
    expect(historyCtaFor({ id: 'dealer-b', userType: 'dealer' }, { ownerId: 'dealer-a' })).toBe('hidden');
    expect(historyCtaFor({ id: 'dealer-a', userType: 'dealer' }, { ownerId: 'dealer-a' })).toBe('hidden');
  });

  it('hides it from the owner and from admins', () => {
    expect(historyCtaFor({ id: 'owner-1', userType: 'buyer' }, car)).toBe('hidden');
    expect(historyCtaFor({ id: 'admin-1', userType: 'admin' }, car)).toBe('hidden');
  });

  it('waits for the car', () => {
    expect(historyCtaFor({ id: 'buyer-1', userType: 'buyer' }, null)).toBe('hidden');
    expect(historyCtaFor(null, undefined)).toBe('hidden');
  });
});

describe('historyError', () => {
  it('says a support session plainly', () => {
    const refusal = { code: 'impersonation_forbidden', status: 403 };
    expect(isSupportSessionRefusal(refusal)).toBe(true);
    expect(historyError(refusal)).toBe(SUPPORT_SESSION_HISTORY_NOTE);
    expect(SUPPORT_SESSION_HISTORY_NOTE).toBe('This is a support session, so nothing was recorded. Only the account holder can ask for a vehicle history.');
  });

  it('maps the own listing, missing car and invalid item answers', () => {
    expect(historyError({ code: 'own_listing', status: 409 })).toBe("This is your own car, so there's no history to ask for.");
    expect(historyError({ status: 404, error: 'Vehicle not found' })).toBe("This car isn't listed any more.");
    expect(historyError({ code: 'invalid_field', field: 'items', status: 400 })).toBe('Choose at least one thing for the report.');
    expect(historyError({ code: 'invalid_field', field: 'source', status: 400 })).toBe('Something in the request was not right. Please try again.');
  });

  it('falls back to a retry for anything else', () => {
    expect(historyError({ status: 500, error: 'Internal error' })).toBe('Your request could not be saved. Please try again.');
    expect(historyError({})).toBe('Your request could not be saved. Please try again.');
    expect(isSupportSessionRefusal({ code: 'own_listing' })).toBe(false);
  });
});

describe('the modal', () => {
  it('ticks and unticks items in report order', () => {
    expect(toggleHistoryItem(ALL_CAR_HISTORY_ITEMS, 'service_record', false)).toEqual(['rc_history', 'insurance_claims', 'challans_loan']);
    expect(toggleHistoryItem(['challans_loan'], 'rc_history', true)).toEqual(['rc_history', 'challans_loan']);
    expect(toggleHistoryItem(['rc_history'], 'rc_history', true)).toEqual(['rc_history']);
    expect(toggleHistoryItem(['rc_history'], 'rc_history', false)).toEqual([]);
  });

  it('continues only with an item and the acknowledgement', () => {
    expect(canContinue({ items: ['rc_history'], acknowledged: true })).toBe(true);
    expect(canContinue({ items: [], acknowledged: true })).toBe(false);
    expect(canContinue({ items: ALL_CAR_HISTORY_ITEMS, acknowledged: false })).toBe(false);
  });

  it('stays off while saving and in a support session', () => {
    expect(canContinue({ items: ['rc_history'], acknowledged: true, busy: true })).toBe(false);
    expect(canContinue({ items: ['rc_history'], acknowledged: true, supportSession: true })).toBe(false);
  });

  it('says the request is saved for the car', () => {
    expect(historySavedText('2019 Honda City VX')).toBe("Payments aren't open yet. We've saved your request for 2019 Honda City VX and will let you know as soon as you can unlock it.");
    expect(historySavedText(' ')).toBe("Payments aren't open yet. We've saved your request for this car and will let you know as soon as you can unlock it.");
  });
});

describe('the chat offer', () => {
  it('reads an offer that names a car', () => {
    expect(carHistoryOfferOf({ car_history_offer: { listing_id: 'car-1', listing_name: ' 2019 Honda City ' } })).toEqual({ listing_id: 'car-1', listing_name: '2019 Honda City' });
    expect(carHistoryOfferOf({ car_history_offer: { listing_id: 'car-1' } })).toEqual({ listing_id: 'car-1', listing_name: '' });
  });

  it('drops a missing or malformed offer', () => {
    expect(carHistoryOfferOf({})).toBeNull();
    expect(carHistoryOfferOf({ car_history_offer: 'car-1' })).toBeNull();
    expect(carHistoryOfferOf({ car_history_offer: [] })).toBeNull();
    expect(carHistoryOfferOf({ car_history_offer: { listing_id: ' ', listing_name: 'City' } })).toBeNull();
  });

  it('names the chat’s car from the newest offer or car card, else the thread', () => {
    const messages = [
      { cards: [{ id: 'car-1', title: 'Honda City (card)' }, { id: 'car-2', title: 'Other car' }] },
      { car_history_offer: { listing_id: 'car-1', listing_name: '2019 Honda City VX' } },
      { cards: [{ id: 'car-2', title: 'Newer card about another car' }] },
    ];
    expect(chatCarName('car-1', messages, 'Thread title')).toBe('2019 Honda City VX');
    expect(chatCarName('car-1', messages.slice(0, 1), 'Thread title')).toBe('Honda City (card)');
    expect(chatCarName('car-3', messages, ' Thread title ')).toBe('Thread title');
    expect(chatCarName('car-3', messages)).toBe('');
    expect(chatCarName('', messages, 'Thread title')).toBe('');
  });
});

describe('the admin requests list', () => {
  it('uses the API’s item labels, else the known labels', () => {
    expect(requestItemLabels({ items: ['rc_history'], itemLabels: ['RC history (API)'] })).toEqual(['RC history (API)']);
    expect(requestItemLabels({ items: ['rc_history', 'challans_loan'], itemLabels: [] })).toEqual(['RC and ownership transfer history', 'Challans and loan']);
    expect(requestItemLabels({ items: [], itemLabels: [] })).toEqual([]);
  });

  it('counts views', () => {
    expect(viewsText(1)).toBe('1 view');
    expect(viewsText(0)).toBe('0 views');
    expect(viewsText(4)).toBe('4 views');
  });
});
