import { describe, expect, it } from 'vitest';
import {
  assistantCardShown,
  documentLabel,
  documentRequestSentence,
  documentsMentioned,
  inSentence,
  latestRequestId,
  pendingDocumentRequests,
  shareDocumentError,
} from './dealer-assistant';
import type { ChatMessage, DocumentKind } from '@/types';

let n = 0;
const at = () => new Date(Date.UTC(2026, 11, 8, 10, n++)).toISOString();
const buyer = (id: string, requests?: DocumentKind[], text = 'Hi'): ChatMessage => ({
  id, direction: 'outbound', sender: 'counterparty', type: 'text', text, timestamp: at(), ...(requests ? { document_requests: requests } : {}),
});
const dealer = (id: string, sharedKind?: string): ChatMessage => ({
  id, direction: 'inbound', sender: 'self', type: sharedKind ? 'document' : 'text', timestamp: at(),
  ...(sharedKind ? { media_url: `https://api.example/api/chat/documents/a/${id}`, shared_document: { kind: sharedKind, label: documentLabel(sharedKind) } } : { text: 'Sure' }),
});
const kinds = (messages: ChatMessage[]) => pendingDocumentRequests(messages).map((p) => p.kind);

describe('pendingDocumentRequests', () => {
  it('is empty when the buyer asked for nothing', () => {
    expect(pendingDocumentRequests([])).toEqual([]);
    expect(pendingDocumentRequests([buyer('b1'), dealer('d1')])).toEqual([]);
  });

  it('lists what the buyer asked for, in a stable order, with the newest request for each', () => {
    const pending = pendingDocumentRequests([buyer('b1', ['service', 'rc']), dealer('d1'), buyer('b2', ['insurance', 'rc'])]);
    expect(pending.map((p) => [p.kind, p.messageId])).toEqual([['rc', 'b2'], ['insurance', 'b2'], ['service', 'b1']]);
    expect(pending[0].position).toBe(2);
    expect(pending[0].requestedAt).toBeTruthy();
  });

  it('drops a kind the dealer shared after the request, and keeps the rest', () => {
    expect(kinds([buyer('b1', ['rc', 'service']), dealer('d1', 'rc')])).toEqual(['service']);
    // A plain text reply answers nothing; a different kind does not answer this one.
    expect(kinds([buyer('b1', ['rc']), dealer('d1'), dealer('d2', 'insurance')])).toEqual(['rc']);
    // A document the buyer sends is not an answer.
    expect(kinds([buyer('b1', ['rc']), { ...buyer('b2'), shared_document: { kind: 'rc', label: 'RC' } }])).toEqual(['rc']);
  });

  it('asks again when the buyer re-requests after a share', () => {
    const messages = [buyer('b1', ['rc']), dealer('d1', 'rc'), buyer('b2', ['rc'])];
    expect(pendingDocumentRequests(messages).map((p) => [p.kind, p.messageId])).toEqual([['rc', 'b2']]);
    expect(kinds([...messages, dealer('d2', 'rc')])).toEqual([]);
  });

  it('counts any document shared after a "papers" request as its answer', () => {
    expect(kinds([buyer('b1', ['papers'])])).toEqual(['papers']);
    expect(kinds([buyer('b1', ['papers']), dealer('d1', 'supporting')])).toEqual([]);
    expect(kinds([buyer('b1', ['papers']), dealer('d1', 'insurance')])).toEqual([]);
    // Shared before the request: still pending.
    expect(kinds([dealer('d1', 'rc'), buyer('b1', ['papers'])])).toEqual(['papers']);
  });

  it('ignores unknown kinds and reads older messages without a sender by direction', () => {
    expect(kinds([buyer('b1', ['rc', 'passport' as DocumentKind])])).toEqual(['rc']);
    const legacyShare: ChatMessage = { id: 'd1', direction: 'inbound', type: 'document', timestamp: at(), shared_document: { kind: 'rc', label: 'RC' } };
    expect(kinds([buyer('b1', ['rc']), legacyShare])).toEqual([]);
  });
});

describe('assistant card visibility', () => {
  const messages = [buyer('b1', ['rc']), dealer('d1'), buyer('b2', ['service'])];
  const pending = pendingDocumentRequests(messages);

  it('remembers the newest request on "Not now"', () => {
    expect(latestRequestId(pending)).toBe('b2');
    expect(latestRequestId([])).toBeNull();
  });

  it('shows until dismissed, then only for a newer request', () => {
    expect(assistantCardShown(pending, messages, null)).toBe(true);
    expect(assistantCardShown(pending, messages, 'b2')).toBe(false);
    const later = [...messages, buyer('b3', ['insurance'])];
    expect(assistantCardShown(pendingDocumentRequests(later), later, 'b2')).toBe(true);
    // Answering one kind after "Not now" does not bring the card back.
    const answered = [...messages, dealer('d2', 'service')];
    expect(assistantCardShown(pendingDocumentRequests(answered), answered, 'b2')).toBe(false);
    expect(assistantCardShown([], messages, null)).toBe(false);
  });
});

describe('labels and the card sentence', () => {
  it('names each kind', () => {
    expect(documentLabel('rc')).toBe('RC');
    expect(documentLabel('puc')).toBe('PUC certificate');
    expect(documentLabel('loan')).toBe('Loan closure / NOC');
    expect(documentLabel('supporting')).toBe('Document');
    expect(inSentence('Service record')).toBe('service record');
    expect(inSentence('RC')).toBe('RC');
    expect(inSentence('PUC certificate')).toBe('PUC certificate');
  });

  it('says who asked for what', () => {
    expect(documentRequestSentence('Asha', ['rc'])).toBe('Asha asked about the RC.');
    expect(documentRequestSentence('Asha', ['rc', 'service'])).toBe('Asha asked about the RC and service record.');
    expect(documentRequestSentence('  ', ['insurance', 'puc', 'papers'])).toBe('The buyer asked about the insurance, PUC certificate and papers.');
    expect(documentRequestSentence(null, ['loan'])).toBe('The buyer asked about the loan closure / NOC.');
  });

  it('says why a share failed', () => {
    expect(shareDocumentError({ code: 'document_not_found', error: 'x' })).toBe('That document is no longer on file. Upload it instead.');
    expect(shareDocumentError({ code: 'not_listing_owner' })).toBe("Only the car's dealer can share its documents.");
    expect(shareDocumentError({ error: 'Server error' })).toBe('Server error');
    expect(shareDocumentError({})).toBe('The document could not be shared. Please try again.');
  });
});

describe('documentsMentioned', () => {
  it('needs only the document named, no request words', () => {
    expect(documentsMentioned('rc details')).toEqual(['rc']);
    expect(documentsMentioned('RC')).toEqual(['rc']);
    expect(documentsMentioned('service details')).toEqual(['service']);
    expect(documentsMentioned('Was it serviced at the company workshop?')).toEqual(['service']);
    expect(documentsMentioned('insurance papers')).toEqual(['insurance']);
    expect(documentsMentioned('RC and service record')).toEqual(['rc', 'service']);
    expect(documentsMentioned('PUC and fitness')).toEqual(['puc', 'fitness']);
    expect(documentsMentioned('NOC from the bank')).toEqual(['loan']);
    expect(documentsMentioned('बैंक की एनओसी')).toEqual(['loan']);
    expect(documentsMentioned('लोन क्लोज़र लेटर')).toEqual(['loan']);
    expect(documentsMentioned('लोन क्लोजर')).toEqual(['loan']);
    expect(documentsMentioned('लोन क्लोज़र')).toEqual(['loan']);
    expect(documentsMentioned('original bill?')).toEqual(['invoice']);
    expect(documentsMentioned('आरसी भेजो')).toEqual(['rc']);
    expect(documentsMentioned('সার্ভিস রেকর্ড')).toEqual(['service']);
  });

  it('says "papers" only when no document is named', () => {
    expect(documentsMentioned('send all the documents')).toEqual(['papers']);
    expect(documentsMentioned('RC and other docs')).toEqual(['rc']);
  });

  it('ignores messages that name no document', () => {
    expect(documentsMentioned('Hi, is it still available?')).toEqual([]);
    expect(documentsMentioned('Can I get a loan on this car?')).toEqual([]);
    expect(documentsMentioned('क्या इस पर लोन मिलेगा?')).toEqual([]);
    expect(documentsMentioned('লোন পাওয়া যাবে?')).toEqual([]);
    expect(documentsMentioned('the price is high')).toEqual([]);
    expect(documentsMentioned('')).toEqual([]);
    expect(documentsMentioned(undefined)).toEqual([]);
  });
});

describe('pendingDocumentRequests from the buyer\'s words', () => {
  it('shows a buyer\'s keyword-only message to the dealer, untagged by the API', () => {
    expect(kinds([buyer('b1', undefined, 'rc details')])).toEqual(['rc']);
    expect(kinds([buyer('b1', undefined, 'service details?')])).toEqual(['service']);
  });

  it('merges the API tags with the words', () => {
    expect(kinds([buyer('b1', ['insurance'], 'and the rc')])).toEqual(['rc', 'insurance']);
  });

  it('clears a kind once the dealer shares it, and comes back when asked again', () => {
    expect(kinds([buyer('b1', undefined, 'rc details'), dealer('d1', 'rc')])).toEqual([]);
    expect(kinds([buyer('b1', undefined, 'rc details'), dealer('d1', 'rc'), buyer('b2', ['rc'], 'rc photo is blurry, can you send it again?')])).toEqual(['rc']);
  });

  it('does not reopen a document the dealer already sent when the buyer only mentions it', () => {
    const shared = [buyer('b1', undefined, 'rc details'), dealer('d1', 'rc')];
    expect(kinds([...shared, buyer('b2', undefined, 'RC looks fine, thanks')])).toEqual([]);
    // Another document named after it still counts.
    expect(kinds([...shared, buyer('b2', undefined, 'RC looks fine. Insurance details?')])).toEqual(['insurance']);
    // "papers" is answered by any document sent.
    expect(kinds([...shared, buyer('b2', undefined, 'thanks for the documents')])).toEqual([]);
    expect(kinds([buyer('b1', undefined, 'documents')])).toEqual(['papers']);
  });

  it('never counts the dealer\'s own words', () => {
    const own: ChatMessage = { id: 'd1', direction: 'inbound', sender: 'self', type: 'text', text: 'The RC and service book are ready', timestamp: at() };
    expect(kinds([own])).toEqual([]);
  });
});

