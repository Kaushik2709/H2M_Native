import { inSentence, joinList } from './dealer-assistant';
import type { AgentDocumentRequest } from '@/types';

// The card under an agent reply that carries `document_request`: the car's
// documents the agent asked its dealer for (open that chat), or offers to ask
// for (POST /chat/request-documents).

const STATES = ['sent', 'pending', 'offered'];
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string');

/** The message's document request when it is well formed, else null. */
export function documentRequestOf(message: { document_request?: unknown }): AgentDocumentRequest | null {
  const raw = message.document_request as Partial<AgentDocumentRequest> | undefined;
  if (!raw || typeof raw !== 'object') return null;
  if (!strings(raw.kinds) || !strings(raw.labels) || !raw.kinds.length) return null;
  if (typeof raw.state !== 'string' || !STATES.includes(raw.state)) return null;
  if (typeof raw.listing_id !== 'string' || !raw.listing_id) return null;
  return {
    kinds: raw.kinds,
    labels: raw.labels,
    state: raw.state,
    listing_id: raw.listing_id,
    dealer_name: typeof raw.dealer_name === 'string' && raw.dealer_name.trim() ? raw.dealer_name.trim() : 'the dealer',
    ...(typeof raw.direct_thread_id === 'string' && raw.direct_thread_id ? { direct_thread_id: raw.direct_thread_id } : {}),
  };
}

/** "RC and insurance"; "documents" when no label came. */
export function documentList(labels: string[]): string {
  const names = labels.map((label) => label.trim()).filter(Boolean).map(inSentence);
  return names.length ? joinList(names) : 'documents';
}

/**
 * What the card shows:
 * - `open`: already asked in the direct chat `threadId`;
 * - `ask`: the agent offers to ask; the user taps to send it;
 * - `asked`: the user asked from this card just now;
 * - `none`: asked, but there is no chat to open.
 */
export type DocumentRequestView =
  | { kind: 'open'; threadId: string }
  | { kind: 'ask' }
  | { kind: 'asked'; threadId: string }
  | { kind: 'none' };

export function documentRequestView(request: AgentDocumentRequest, askedThreadId?: string): DocumentRequestView {
  if (askedThreadId) return { kind: 'asked', threadId: askedThreadId };
  if (request.state === 'offered') return { kind: 'ask' };
  return request.direct_thread_id ? { kind: 'open', threadId: request.direct_thread_id } : { kind: 'none' };
}

/** "Ask Rahul Motors for the RC and insurance". */
export function askDocumentsLabel(request: AgentDocumentRequest): string {
  return `Ask ${request.dealer_name} for the ${documentList(request.labels)}`;
}

/** The toast once asked: "Asked Rahul Motors for the RC and insurance". */
export function askedDocumentsText(request: AgentDocumentRequest): string {
  return `Asked ${request.dealer_name} for the ${documentList(request.labels)}`;
}

/** Why the dealer wasn't asked. */
export function requestDocumentsError(result: { code?: string; error?: string }): string {
  if (result.code === 'own_listing') return "This is your own listing, so there's no dealer to ask.";
  return result.error || 'The dealer could not be asked. Please try again.';
}
