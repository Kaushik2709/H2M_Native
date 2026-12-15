import type { ChatMessage, DocumentKind } from '@/types';

// The Hand2Mart assistant card in the dealer's copy of a direct chat: the
// documents the buyer asked for that the dealer hasn't sent since.

/** The kinds a buyer can ask for, in the order the card lists them. */
export const DOCUMENT_KINDS: readonly DocumentKind[] = ['rc', 'insurance', 'puc', 'fitness', 'service', 'loan', 'invoice', 'papers'];

const LABELS: Record<DocumentKind, string> = {
  rc: 'RC',
  insurance: 'Insurance',
  puc: 'PUC certificate',
  fitness: 'Fitness certificate',
  service: 'Service record',
  loan: 'Loan closure / NOC',
  invoice: 'Purchase invoice',
  papers: 'Papers',
};

const isDocumentKind = (value: unknown): value is DocumentKind => typeof value === 'string' && (DOCUMENT_KINDS as readonly string[]).includes(value);

// Words that name each document in a buyer's message (English, Hinglish, Hindi,
// Bengali; the API's terms). Only naming one is enough here: "rc details" or
// "service?" shows the dealer the share buttons, with no agent involved.
const MENTIONS: Record<Exclude<DocumentKind, 'papers'>, RegExp> = {
  rc: /\brc\b|\br\.\s?c\b|\bregistration\s+(certificate|card|papers?)\b|\baar\s?si\b|आरसी|আরসি/i,
  insurance: /insurance|insurence|बीमा|ইনস্যুরেন্স|বিমা|বীমা/i,
  puc: /\bpuc\b|\bpollution\b|प्रदूषण|দূষণ/i,
  fitness: /\bfitness\b|\bfc\b|फिटनेस|ফিটনেস/i,
  service: /\bservic(e|es|ed|ing)\b|\bmaintenance\b|सर्विस|সার্ভিস/i,
  // "Loan" alone (any language) is a financing question, not the closure papers.
  loan: /\bnoc\b|\bloan\s+(closure|clearance|noc|papers?|close)\b|\bhypothecation\b|\bform\s?35\b|एनओसी|এনওসি|लोन\s*(क्लो(?:ज़?|ज़)र|बंद)|লোন\s*(ক্লোজার|বন্ধ)/i,
  invoice: /\binvoice\b|\bpurchase\s+bill\b|\boriginal\s+bill\b|\bbill\s+of\s+sale\b/i,
};
const PAPERS = /\bpapers?\b|\bdocuments?\b|\bdocs?\b|\bkaa?gaz\b|\bkagaj\b|\bkagoj\b|कागज|কাগজ/i;

/** The documents a message names, in DOCUMENT_KINDS order; "papers" only when none is named. */
export function documentsMentioned(text: string | null | undefined): DocumentKind[] {
  if (typeof text !== 'string' || !text.trim()) return [];
  const named = (Object.keys(MENTIONS) as (keyof typeof MENTIONS)[]).filter((kind) => MENTIONS[kind].test(text));
  if (named.length) return DOCUMENT_KINDS.filter((kind) => (named as DocumentKind[]).includes(kind));
  return PAPERS.test(text) ? ['papers'] : [];
}

/** "RC", "Service record"; a supporting document or an unknown kind is "Document". */
export function documentLabel(kind: string): string {
  return isDocumentKind(kind) ? LABELS[kind] : 'Document';
}

/** A label inside a sentence: "service record", but "RC" and "PUC certificate" keep their capitals. */
export function inSentence(label: string): string {
  return /^[A-Z]{2,}\b/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

/** "A", "A and B", "A, B and C". */
export function joinList(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] || '';
}

/** A kind the buyer asked for and the dealer hasn't answered; `messageId` is the newest request for it. */
export type PendingDocumentRequest = {
  kind: DocumentKind;
  messageId: string;
  requestedAt?: string;
  /** Where that request sits in the thread (oldest first), to tell newer requests apart. */
  position: number;
};

type AssistantMessage = Pick<ChatMessage, 'id' | 'direction' | 'sender' | 'timestamp' | 'text' | 'document_requests' | 'shared_document'>;

/** Same reading as the chat page: an older API without `sender` marks the user's own messages inbound. */
const senderOf = (m: AssistantMessage) => m.sender || (m.direction === 'inbound' ? 'self' : 'agent');

/**
 * The documents the buyer (the counterparty) asked about that the dealer
 * (self) hasn't sent since, from the thread's messages oldest first. A buyer
 * message asks about a kind when the API tagged it (document_requests) or its
 * text names it (documentsMentioned) and the dealer hasn't sent that kind
 * ("papers": any document) earlier in the thread. A kind is pending when the buyer's
 * newest mention of it comes after the dealer's newest shared document of
 * that kind; "papers" (no kind named) is answered by any document the dealer
 * shares after it. Listed in DOCUMENT_KINDS order.
 */
export function pendingDocumentRequests(messages: readonly AssistantMessage[]): PendingDocumentRequest[] {
  const requested = new Map<DocumentKind, PendingDocumentRequest>();
  const shared = new Map<string, number>();
  let anyShared = -1;
  messages.forEach((m, position) => {
    const sender = senderOf(m);
    if (sender === 'counterparty') {
      const tagged = Array.isArray(m.document_requests) ? m.document_requests : [];
      // Naming a document counts until the dealer has sent one: after that,
      // "RC looks fine, thanks" is not a new ask; only a request the API tagged is.
      const named = documentsMentioned(m.text).filter((kind) => (kind === 'papers' ? anyShared < 0 : !shared.has(kind)));
      for (const kind of new Set([...tagged, ...named])) {
        if (isDocumentKind(kind)) requested.set(kind, { kind, messageId: m.id, requestedAt: m.timestamp, position });
      }
    }
    if (sender === 'self' && m.shared_document && typeof m.shared_document.kind === 'string') {
      shared.set(m.shared_document.kind, position);
      anyShared = position;
    }
  });
  return DOCUMENT_KINDS.flatMap((kind) => {
    const request = requested.get(kind);
    if (!request) return [];
    const answered = kind === 'papers' ? anyShared : shared.get(kind) ?? -1;
    return request.position > answered ? [request] : [];
  });
}

/** The newest request among the pending ones: what "Not now" remembers. */
export function latestRequestId(pending: readonly PendingDocumentRequest[]): string | null {
  const latest = pending.reduce<PendingDocumentRequest | null>((best, p) => (!best || p.position > best.position ? p : best), null);
  return latest ? latest.messageId : null;
}

/**
 * Whether the card shows: something is pending and, if it was put away with
 * "Not now" (`dismissedId`, the newest request then), a newer request came since.
 */
export function assistantCardShown(pending: readonly PendingDocumentRequest[], messages: readonly Pick<ChatMessage, 'id'>[], dismissedId: string | null | undefined): boolean {
  if (!pending.length) return false;
  if (!dismissedId) return true;
  const dismissedAt = messages.findIndex((m) => m.id === dismissedId);
  return pending.some((p) => p.position > dismissedAt);
}

/** "Asha asked about the RC and service record." (no name: "The buyer asked …"). */
export function documentRequestSentence(buyerName: string | null | undefined, kinds: readonly DocumentKind[]): string {
  const name = buyerName?.trim() || 'The buyer';
  return `${name} asked about the ${joinList(kinds.map((kind) => inSentence(documentLabel(kind))))}.`;
}

/** Why sharing a document on file failed. */
export function shareDocumentError(result: { error?: string; code?: string }): string {
  if (result.code === 'document_not_found') return 'That document is no longer on file. Upload it instead.';
  if (result.code === 'not_listing_owner') return "Only the car's dealer can share its documents.";
  return result.error || 'The document could not be shared. Please try again.';
}
