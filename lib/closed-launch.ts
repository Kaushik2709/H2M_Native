// Phase 1 is a closed launch: only partner dealers (and admins) sell. Everyone
// else, signed in or not, is offered the waitlist wherever a "Sell" CTA was.

/** Who may list a car on the web during the closed launch. */
export function canSell(user?: { userType?: string | null } | null): boolean {
  return user?.userType === 'dealer' || user?.userType === 'admin';
}

/** Where signed-out visitors join the waitlist. */
export const WAITLIST_URL = 'https://hand2mart.com';

/** The /sell nav item for dealers and admins. */
export const SELL_NAV_LABEL = 'Sell a car';
/** The /sell nav item for everyone else (short, for the header and footer). */
export const WAITLIST_NAV_LABEL = 'Join the waitlist';
/** Buttons that lead non-dealers to the waitlist. */
export const WAITLIST_CTA = 'Join the waitlist for a closed launch';

/** The label of the /sell nav item for this user. */
export function sellNavLabel(user?: { userType?: string | null } | null): string {
  return canSell(user) ? SELL_NAV_LABEL : WAITLIST_NAV_LABEL;
}

/** GET/POST /waitlist/me: whether this account is on the waitlist, and the email it will be told at. */
export type WaitlistStatus = { onList: boolean; email: string | null };

/** What someone on the waitlist is told. */
export function waitlistJoinedText(email?: string | null): string {
  const to = email?.trim();
  return `You're on the waitlist. We'll email ${to || 'you'} when selling opens.`;
}

/** Why joining the waitlist failed, in words for the person. */
export function waitlistJoinError(result: { error?: string; code?: string }): string {
  if (result.code === 'impersonation_forbidden') {
    return 'This is a support session, so nothing was recorded. Only the account holder can join the waitlist.';
  }
  if (result.code === 'no_email') return 'Add an email address to your account to join the waitlist.';
  return result.error || 'You could not be added to the waitlist. Please try again.';
}
