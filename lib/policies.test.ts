import { describe, expect, it } from 'vitest';
import { acceptedFrom, pickPolicies, policyAcceptError, policyList, policyPrompt, supportSessionPolicyNotice, toPolicyDocuments, versionLabel, type PolicyDocument } from './policies';

const docs: PolicyDocument[] = [
  { id: 'terms', title: 'Terms of Service', path: '/terms', version: '2026-12-06' },
  { id: 'privacy', title: 'Privacy Policy', path: '/privacy', version: '2026-12-06' },
  { id: 'dealer_terms', title: 'Dealer Terms', path: '/dealer-terms', version: '2026-12-06' },
];

describe('policies', () => {
  it('reads documents from a response and drops malformed ones', () => {
    expect(toPolicyDocuments({ documents: [...docs, { id: 'x' }, null] })).toHaveLength(3);
    expect(toPolicyDocuments(docs)).toHaveLength(3);
    expect(toPolicyDocuments(undefined)).toEqual([]);
  });

  it('picks documents in order, or nothing when one is missing', () => {
    expect(pickPolicies(docs, ['dealer_terms', 'terms']).map((d) => d.id)).toEqual(['dealer_terms', 'terms']);
    expect(pickPolicies(docs.slice(0, 1), ['terms', 'privacy'])).toEqual([]);
  });

  it('sends each document with the version shown', () => {
    expect(acceptedFrom(docs.slice(0, 2))).toEqual({ terms: '2026-12-06', privacy: '2026-12-06' });
  });

  it('shows a date version as a date', () => {
    expect(versionLabel('2026-12-06')).toBe('6 Dec 2026');
    expect(versionLabel('v2')).toBe('v2');
  });


});

describe('policyPrompt', () => {
  const base = { signedIn: true, pending: docs.slice(0, 2), pathname: '/dealer', impersonating: false };

  it('asks the account holder, but not on the policy pages', () => {
    expect(policyPrompt(base)).toEqual({ kind: 'ask', documents: docs.slice(0, 2) });
    expect(policyPrompt({ ...base, pathname: '/terms' })).toEqual({ kind: 'none' });
  });

  it('never asks during a support session: a notice instead, on every page', () => {
    expect(policyPrompt({ ...base, impersonating: true })).toEqual({ kind: 'notice', documents: docs.slice(0, 2) });
    expect(policyPrompt({ ...base, impersonating: true, pathname: '/privacy' })).toEqual({ kind: 'notice', documents: docs.slice(0, 2) });
  });

  it('never asks for the RC transfer terms, which are agreed to when the service is asked for', () => {
    const rc: PolicyDocument = { id: 'rc_transfer', title: 'RC transfer service terms', path: '/rc-transfer-terms', version: '2026-12-09' };
    expect(policyPrompt({ ...base, pending: [rc] })).toEqual({ kind: 'none' });
    expect(policyPrompt({ ...base, pending: [rc], impersonating: true })).toEqual({ kind: 'none' });
    expect(policyPrompt({ ...base, pending: [docs[0], rc] })).toEqual({ kind: 'ask', documents: [docs[0]] });
    expect(policyPrompt({ ...base, pathname: '/rc-transfer-terms' })).toEqual({ kind: 'none' });
  });

  it('shows nothing when nothing is pending or nobody is signed in', () => {
    expect(policyPrompt({ ...base, pending: [] })).toEqual({ kind: 'none' });
    expect(policyPrompt({ ...base, pending: undefined, impersonating: true })).toEqual({ kind: 'none' });
    expect(policyPrompt({ ...base, signedIn: false })).toEqual({ kind: 'none' });
  });
});

describe('policy wording', () => {
  it('lists the documents', () => {
    expect(policyList(docs.slice(0, 1))).toBe('Terms of Service');
    expect(policyList(docs)).toBe('Terms of Service, Privacy Policy and Dealer Terms');
    expect(supportSessionPolicyNotice([docs[2]])).toBe("This account hasn't agreed to the Dealer Terms yet. Only the account holder can agree.");
  });

  it('says plainly why a support session cannot agree', () => {
    expect(policyAcceptError({ code: 'impersonation_forbidden', error: 'Forbidden' })).toMatch(/support session.*Only the account holder can agree/);
    expect(policyAcceptError({ code: 'policy_version_changed', error: 'A policy changed.' })).toBe('A policy changed.');
    expect(policyAcceptError({})).toBe('Your agreement could not be saved. Please try again.');
  });
});
