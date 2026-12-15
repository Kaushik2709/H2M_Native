// Which buyer actions a car page offers the signed-in account. The API
// refuses buyer actions from dealer accounts (purchase requests, bookings and
// their RC transfer, test drives and inspections), so a dealer looking at
// another dealer's car gets a note instead of buttons that would fail. Chat
// and the wishlist stay. Signed-out visitors (sent to sign in), buyers,
// admins and the listing's owner see the page as before.

export const DEALER_BUYING_OFF_NOTE = "You're signed in as a dealer, so buying here is turned off. You can still chat with this dealer.";

export type BuyerActions = {
  /** Book ₹1,000, Request full purchase, the buy-now dialog and the RC transfer checkbox. */
  purchase: boolean;
  testDrive: boolean;
  inspection: boolean;
  /** Said in place of the hidden actions. */
  note: string | null;
};

const ALL: BuyerActions = { purchase: true, testDrive: true, inspection: true, note: null };
const NONE: BuyerActions = { purchase: false, testDrive: false, inspection: false, note: DEALER_BUYING_OFF_NOTE };

export function buyerActionsFor(
  user: { id: string; userType?: string } | null | undefined,
  vehicle: { ownerId?: string } | null | undefined,
): BuyerActions {
  const dealerElsewhere = user?.userType === 'dealer' && !!vehicle && user.id !== vehicle.ownerId;
  return dealerElsewhere ? NONE : ALL;
}
