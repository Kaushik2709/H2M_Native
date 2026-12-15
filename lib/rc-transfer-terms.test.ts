import { describe, expect, it } from 'vitest';
import { agreedOnText, rcCheckboxAction, rcTermsError, rcTermsVersion, RC_TERMS_FALLBACK_VERSION } from './rc-transfer-terms';

describe('the RC transfer checkbox', () => {
  it('sends signed-out people to sign in', () => {
    expect(rcCheckboxAction({ signedIn: false, checked: true, agreed: false })).toBe('sign_in');
    expect(rcCheckboxAction({ signedIn: false, checked: false, agreed: false })).toBe('sign_in');
  });

  it('asks for the agreement before ticking', () => {
    expect(rcCheckboxAction({ signedIn: true, checked: true, agreed: false })).toBe('ask');
  });

  it('ticks straight away once agreed on this page', () => {
    expect(rcCheckboxAction({ signedIn: true, checked: true, agreed: true })).toBe('tick');
  });

  it('unticks without asking', () => {
    expect(rcCheckboxAction({ signedIn: true, checked: false, agreed: false })).toBe('untick');
    expect(rcCheckboxAction({ signedIn: true, checked: false, agreed: true })).toBe('untick');
  });
});

describe('the RC transfer terms', () => {
  it('uses the version from the API, else the fallback', () => {
    expect(rcTermsVersion([{ id: 'rc_transfer', title: 'RC transfer service terms', path: '/rc-transfer-terms', version: '2027-01-02' }])).toBe('2027-01-02');
    expect(rcTermsVersion([{ id: 'terms', title: 'Terms of Service', path: '/terms', version: '2026-12-06' }])).toBe(RC_TERMS_FALLBACK_VERSION);
    expect(rcTermsVersion(undefined)).toBe('2026-12-09');
  });

  it('says a support session recorded nothing', () => {
    expect(rcTermsError({ code: 'impersonation_forbidden', error: 'Forbidden' })).toBe('This is a support session, so nothing was recorded. Only the account holder can agree.');
    expect(rcTermsError({ error: 'A policy was updated.' })).toBe('A policy was updated.');
    expect(rcTermsError({})).toBe('Your agreement could not be saved. Please try again.');
  });

  it('shows the agreement date', () => {
    expect(agreedOnText(new Date(2026, 11, 9, 12))).toBe('Agreed on 9 Dec 2026');
  });
});
