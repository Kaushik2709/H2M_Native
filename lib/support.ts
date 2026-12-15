// The contact form (/contact) and the admin support inbox. Messages go to
// POST /support/inquiries; admins list and update them under /admin/support-inquiries.

export const SUPPORT_TOPICS = [
  { value: 'buying', label: 'Buying a vehicle' },
  { value: 'dealer_partnership', label: 'Becoming a partner dealer' },
  { value: 'dealer_support', label: 'Help for partner dealers' },
  { value: 'account', label: 'Account or sign-in' },
  { value: 'payment', label: 'Payments and fees' },
  { value: 'report', label: 'Report a problem or unsafe behaviour' },
  { value: 'feedback', label: 'Feedback' },
  { value: 'other', label: 'Something else' },
] as const;

export type SupportTopic = (typeof SUPPORT_TOPICS)[number]['value'];

export const isSupportTopic = (value: unknown): value is SupportTopic =>
  SUPPORT_TOPICS.some((topic) => topic.value === value);

export const topicLabel = (value: string): string =>
  SUPPORT_TOPICS.find((topic) => topic.value === value)?.label || value;

/** The topic in `?topic=`, or '' when it is missing or unknown. */
export function topicFromQuery(search: string): SupportTopic | '' {
  const value = new URLSearchParams(search).get('topic');
  return isSupportTopic(value) ? value : '';
}

/** Partner dealers usually write for help with their account; others choose. */
export function defaultTopic(user?: { userType?: string | null } | null): SupportTopic | '' {
  return user?.userType === 'dealer' ? 'dealer_support' : '';
}

/** The page the person came from (`?from=/path`), else /contact. */
export function sourcePageFrom(search: string): string {
  const from = new URLSearchParams(search).get('from')?.trim() || '';
  return from.startsWith('/') && !from.startsWith('//') ? from.slice(0, 200) : '/contact';
}

export type ContactForm = { name: string; email: string; phone: string; topic: string; message: string };
export type ContactErrors = Partial<Record<keyof ContactForm, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The same limits the API checks: field → what to fix. Empty when the form is fine. */
export function validateContact(form: ContactForm): ContactErrors {
  const errors: ContactErrors = {};
  const name = form.name.trim();
  const email = form.email.trim();
  const phone = form.phone.trim();
  const message = form.message.trim();
  if (name.length < 2) errors.name = 'Enter your name.';
  else if (name.length > 100) errors.name = 'Keep your name under 100 characters.';
  if (!EMAIL.test(email)) errors.email = 'Enter a valid email address.';
  if (phone && (phone.length < 7 || phone.length > 20 || phone.replace(/\D/g, '').length < 7)) {
    errors.phone = 'Enter a valid phone number, or leave it empty.';
  }
  if (!isSupportTopic(form.topic)) errors.topic = 'Choose a topic.';
  if (message.length < 10) errors.message = 'Tell us a little more (at least 10 characters).';
  else if (message.length > 4000) errors.message = 'Keep your message under 4,000 characters.';
  return errors;
}

/** Why sending failed, in words for the person. */
export function supportError(result: { error?: string; code?: string }): string {
  if (result.code === 'impersonation_forbidden') {
    return 'This is a support session, so nothing was sent. Only the account holder can contact support.';
  }
  if (result.code === 'rate_limited') return 'Too many messages. Please try again in a few minutes.';
  if (result.code === 'invalid_field' && result.error) return result.error;
  return 'Your message could not be sent. Please try again, or email support@hand2mart.com.';
}

export type SupportStatus = 'new' | 'in_progress' | 'resolved';
export type SupportFilter = SupportStatus | 'all';

export const SUPPORT_STATUS_LABEL: Record<SupportStatus, string> = {
  new: 'New',
  in_progress: 'In progress',
  resolved: 'Resolved',
};

export type SupportCounts = Record<SupportStatus, number>;

/** An inquiry as GET /admin/support-inquiries lists it. */
export type SupportInquiry = {
  id: string;
  reference: string;
  name: string;
  email: string;
  phone: string | null;
  topic: string;
  topicLabel: string;
  message: string;
  status: SupportStatus;
  adminNotes: string | null;
  handledBy: string | null;
  handledByName: string | null;
  sourcePage: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  account: null | { id: string; userType: string; name: string; dealershipName?: string | null };
};

/** "Partner dealer · Ravi Motors", "Buyer account", or "Not signed in". */
export function accountLine(account: SupportInquiry['account']): string {
  if (!account) return 'Not signed in';
  if (account.userType === 'dealer') {
    const name = account.dealershipName || account.name;
    return name ? `Partner dealer · ${name}` : 'Partner dealer';
  }
  if (account.userType === 'admin') return 'Admin account';
  if (account.userType === 'p2p_seller') return 'Private seller account';
  return 'Buyer account';
}

/** A reply in the admin's mail app, with the reference in the subject. */
/**
 * A mailto link to an address someone typed in. Encoded, so an address like
 * "x?cc=a%40b.com&body=hi@a.co" can't add recipients or text to the draft.
 */
export function mailtoAddress(email: string): string {
  return `mailto:${encodeURIComponent(email).replace(/%40/g, '@')}`;
}

export function mailtoReply(view: Pick<SupportInquiry, 'email' | 'reference' | 'topicLabel'>): string {
  const subject = `Re: [${view.reference}] ${view.topicLabel}`;
  return `${mailtoAddress(view.email)}?subject=${encodeURIComponent(subject)}`;
}

/** The counts after one inquiry moves from one status to another. */
export function moveCount(counts: SupportCounts, from: SupportStatus, to: SupportStatus): SupportCounts {
  if (from === to) return counts;
  return { ...counts, [from]: Math.max(0, counts[from] - 1), [to]: counts[to] + 1 };
}
