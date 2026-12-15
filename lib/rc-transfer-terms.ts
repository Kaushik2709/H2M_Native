import type { PolicyDocument } from './policies';

// The RC transfer service terms a buyer agrees to before Hand2Mart handles a
// purchase's RC transfer. The API owns the version (GET /api/policies,
// id rc_transfer) and refuses a transfer without a current agreement
// (409 rc_transfer_terms_required).

export const RC_TERMS_PATH = '/rc-transfer-terms';
/** Used when GET /api/policies can't be read. */
export const RC_TERMS_FALLBACK_VERSION = '2026-12-09';
export const RC_TERMS_REQUIRED = 'rc_transfer_terms_required';

/** The short version: the agreement dialog and the top of the full page. */
export const RC_TERMS_SUMMARY = {
  intro: 'Hand2Mart collects the documents from you and the dealer, prepares Forms 29 and 30 (and Form 35 when a loan is closed), files them with the RTO and tracks the application until the RC is in your name. We also help move the insurance to you.',
  points: [
    'You give true documents and sign the forms. The RTO may ask you to visit or verify in person.',
    "RTO fees, any tax difference and any pending fines are set by the government. We tell you the amount before filing. Hand2Mart charges no service fee for this today; if that changes, we'll show the fee before you confirm.",
    'The RTO decides the timeline. We update every step under Profile → Requests.',
    'Your documents are stored privately and used only for this transfer and our legal records.',
    'You can cancel any time before we file with the RTO.',
  ],
};

/** The current version of the RC transfer terms, else the fallback. */
export function rcTermsVersion(documents?: PolicyDocument[] | null): string {
  return documents?.find((doc) => doc.id === 'rc_transfer')?.version || RC_TERMS_FALLBACK_VERSION;
}

/**
 * What a change to "Let Hand2Mart handle the RC transfer" does:
 * - `sign_in`: nobody is signed in (like the purchase buttons);
 * - `ask`: ticking it opens the agreement dialog first;
 * - `tick`: already agreed on this page;
 * - `untick`: unticking never asks.
 */
export type RcCheckboxAction = 'sign_in' | 'ask' | 'tick' | 'untick';

export function rcCheckboxAction(view: { signedIn: boolean; checked: boolean; agreed: boolean }): RcCheckboxAction {
  if (!view.signedIn) return 'sign_in';
  if (!view.checked) return 'untick';
  return view.agreed ? 'tick' : 'ask';
}

/** Why the agreement wasn't saved; a support session is said plainly. */
export function rcTermsError(result: { error?: string; code?: string }): string {
  if (result.code === 'impersonation_forbidden') {
    return 'This is a support session, so nothing was recorded. Only the account holder can agree.';
  }
  return result.error || 'Your agreement could not be saved. Please try again.';
}

/** "Agreed on 9 Dec 2026". */
export function agreedOnText(at: Date): string {
  return `Agreed on ${at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}
