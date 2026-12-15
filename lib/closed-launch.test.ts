import { describe, expect, it } from 'vitest';
import { canSell, sellNavLabel, waitlistJoinError, waitlistJoinedText, SELL_NAV_LABEL, WAITLIST_NAV_LABEL } from './closed-launch';

describe('closed launch', () => {
  it('lets only dealers and admins sell', () => {
    expect(canSell({ userType: 'dealer' })).toBe(true);
    expect(canSell({ userType: 'admin' })).toBe(true);
    expect(canSell({ userType: 'buyer' })).toBe(false);
    expect(canSell({ userType: 'p2p_seller' })).toBe(false);
    expect(canSell({ userType: null })).toBe(false);
    expect(canSell(null)).toBe(false);
    expect(canSell()).toBe(false);
  });

  it('names the /sell nav item by who is looking', () => {
    expect(sellNavLabel({ userType: 'dealer' })).toBe(SELL_NAV_LABEL);
    expect(sellNavLabel({ userType: 'admin' })).toBe('Sell a car');
    expect(sellNavLabel({ userType: 'buyer' })).toBe(WAITLIST_NAV_LABEL);
    expect(sellNavLabel(null)).toBe('Join the waitlist');
  });

  it('tells someone on the waitlist where they will hear', () => {
    expect(waitlistJoinedText('a@b.com')).toBe("You're on the waitlist. We'll email a@b.com when selling opens.");
    expect(waitlistJoinedText(null)).toBe("You're on the waitlist. We'll email you when selling opens.");
  });

  it('says why joining the waitlist failed', () => {
    expect(waitlistJoinError({ code: 'impersonation_forbidden', error: 'x' })).toBe('This is a support session, so nothing was recorded. Only the account holder can join the waitlist.');
    expect(waitlistJoinError({ code: 'no_email' })).toBe('Add an email address to your account to join the waitlist.');
    expect(waitlistJoinError({ code: 'other', error: 'Server is down.' })).toBe('Server is down.');
    expect(waitlistJoinError({})).toBe('You could not be added to the waitlist. Please try again.');
  });
});
