import { describe, expect, it } from 'vitest';
import { buyerActionsFor, DEALER_BUYING_OFF_NOTE } from './buyer-actions';

const car = { ownerId: 'dealer-a' };
const everything = { purchase: true, testDrive: true, inspection: true, note: null };

describe('buyerActionsFor', () => {
  it('turns buying off for a dealer on another dealer’s car, with a note', () => {
    expect(buyerActionsFor({ id: 'dealer-b', userType: 'dealer' }, car)).toEqual({
      purchase: false, testDrive: false, inspection: false, note: DEALER_BUYING_OFF_NOTE,
    });
    expect(DEALER_BUYING_OFF_NOTE).toBe("You're signed in as a dealer, so buying here is turned off. You can still chat with this dealer.");
  });

  it('leaves the owner’s own car as it was', () => {
    expect(buyerActionsFor({ id: 'dealer-a', userType: 'dealer' }, car)).toEqual(everything);
  });

  it('leaves buyers, admins and signed-out visitors as they were', () => {
    expect(buyerActionsFor({ id: 'buyer-1', userType: 'buyer' }, car)).toEqual(everything);
    expect(buyerActionsFor({ id: 'admin-1', userType: 'admin' }, car)).toEqual(everything);
    expect(buyerActionsFor({ id: 'p2p-1', userType: 'p2p_seller' }, car)).toEqual(everything);
    expect(buyerActionsFor(null, car)).toEqual(everything);
  });

  it('waits for the car before deciding', () => {
    expect(buyerActionsFor({ id: 'dealer-b', userType: 'dealer' }, null)).toEqual(everything);
  });
});
