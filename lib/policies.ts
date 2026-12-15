// The site policies people agree to (Terms, Privacy Policy, Dealer Terms, and
// the RC transfer service terms when they ask Hand2Mart for an RC transfer).
// The API owns the current version of each (GET /api/policies); an agreement
// names the versions the person saw, so a policy changed meanwhile is asked
// again instead of being agreed to unseen.

export type PolicyId = 'terms' | 'privacy' | 'dealer_terms' | 'rc_transfer';

export type PolicyDocument = {
  id: PolicyId;
  title: string;
  path: string;
  version: string;
};

/** What an agreement sends: each document and the version shown. */
export type AcceptedPolicies = Partial<Record<PolicyId, string>>;

export const SIGN_IN_POLICIES: PolicyId[] = ['terms', 'privacy'];
export const DEALER_POLICIES: PolicyId[] = ['dealer_terms', 'terms', 'privacy'];
/** Agreed to when a service is asked for (the RC transfer), never by the account prompt. */
const SERVICE_POLICIES: PolicyId[] = ['rc_transfer'];

/** Paths where the agreement prompt stays out of the way, so the text itself can be read. */
export const POLICY_PATHS = ['/terms', '/privacy', '/dealer-terms', '/rc-transfer-terms', '/auth/callback'];

const isPolicy = (value: unknown): value is PolicyDocument => {
  const doc = value as PolicyDocument;
  return !!doc && typeof doc === 'object' && typeof doc.id === 'string' && typeof doc.version === 'string' && typeof doc.title === 'string' && typeof doc.path === 'string';
};

/** The documents in a response, keeping only well-formed ones. */
export function toPolicyDocuments(raw: unknown): PolicyDocument[] {
  const list = Array.isArray(raw) ? raw : Array.isArray((raw as { documents?: unknown })?.documents) ? (raw as { documents: unknown[] }).documents : [];
  return list.filter(isPolicy);
}

/** These documents (in this order) out of the current ones; empty if any is missing. */
export function pickPolicies(documents: PolicyDocument[], ids: PolicyId[]): PolicyDocument[] {
  const picked = ids.map((id) => documents.find((doc) => doc.id === id));
  return picked.every(Boolean) ? (picked as PolicyDocument[]) : [];
}

export function acceptedFrom(documents: PolicyDocument[]): AcceptedPolicies {
  return Object.fromEntries(documents.map((doc) => [doc.id, doc.version])) as AcceptedPolicies;
}

/** A version label people can read: "6 Dec 2026" for a date version. */
export function versionLabel(version: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(version) ? new Date(`${version}T00:00:00Z`) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    : version;
}

/** "Terms of Service", "Terms of Service and Privacy Policy", "A, B and C". */
export function policyList(documents: Pick<PolicyDocument, 'title'>[]): string {
  const names = documents.map((doc) => doc.title);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || '';
}

/**
 * What to show about policies the signed-in account hasn't agreed to:
 * - `ask`: the blocking agreement prompt, for the account holder themselves
 *   (not on the policy pages, so the text can be read first);
 * - `notice`: a support session (an admin signed in as this account). The
 *   agreement is the account holder's alone, so an admin is never asked to
 *   give it: a non-blocking note says it is outstanding instead;
 * - `none`: nothing pending, or nobody signed in.
 */
export type PolicyPrompt = { kind: 'none' } | { kind: 'ask' | 'notice'; documents: PolicyDocument[] };

export function policyPrompt(view: { signedIn: boolean; pending?: PolicyDocument[] | null; pathname: string; impersonating: boolean }): PolicyPrompt {
  const documents = (view.pending || []).filter((doc) => !SERVICE_POLICIES.includes(doc.id));
  if (!view.signedIn || !documents.length) return { kind: 'none' };
  if (view.impersonating) return { kind: 'notice', documents };
  if (POLICY_PATHS.includes(view.pathname)) return { kind: 'none' };
  return { kind: 'ask', documents };
}

/** The support-session note for policies this account hasn't agreed to. */
export function supportSessionPolicyNotice(documents: Pick<PolicyDocument, 'title'>[]): string {
  return `This account hasn't agreed to the ${policyList(documents)} yet. Only the account holder can agree.`;
}

/** Why an agreement wasn't saved; a support session's refusal is said plainly. */
export function policyAcceptError(result: { error?: string; code?: string }): string {
  if (result.code === 'impersonation_forbidden') {
    return 'This is a support session, so nothing was recorded. Only the account holder can agree to the policies, from their own sign-in.';
  }
  return result.error || 'Your agreement could not be saved. Please try again.';
}
