import { describe, expect, it } from 'vitest';
import { askDocumentsLabel, askedDocumentsText, documentList, documentRequestOf, documentRequestView, requestDocumentsError } from './agent-documents';
import type { AgentDocumentRequest } from '@/types';

const request = (patch: Partial<AgentDocumentRequest> = {}): AgentDocumentRequest => ({
  kinds: ['rc', 'insurance'], labels: ['RC', 'Insurance'], state: 'offered', listing_id: 'car-1', dealer_name: 'Rahul Motors', ...patch,
});

describe('documentRequestOf', () => {
  it('reads a well-formed request', () => {
    expect(documentRequestOf({ document_request: request({ state: 'sent', direct_thread_id: 't-9' }) })).toEqual(request({ state: 'sent', direct_thread_id: 't-9' }));
  });

  it('drops a missing or malformed one', () => {
    expect(documentRequestOf({})).toBeNull();
    expect(documentRequestOf({ document_request: 'rc' })).toBeNull();
    expect(documentRequestOf({ document_request: { ...request(), kinds: [] } })).toBeNull();
    expect(documentRequestOf({ document_request: { ...request(), state: 'done' } })).toBeNull();
    expect(documentRequestOf({ document_request: { ...request(), listing_id: '' } })).toBeNull();
  });

  it('names the dealer even when the name is missing', () => {
    expect(documentRequestOf({ document_request: { ...request(), dealer_name: ' ' } })?.dealer_name).toBe('the dealer');
  });
});

describe('the document request card', () => {
  it('opens the direct chat for a request already sent or pending', () => {
    expect(documentRequestView(request({ state: 'sent', direct_thread_id: 't-9' }))).toEqual({ kind: 'open', threadId: 't-9' });
    expect(documentRequestView(request({ state: 'pending', direct_thread_id: 't-9' }))).toEqual({ kind: 'open', threadId: 't-9' });
    expect(documentRequestView(request({ state: 'sent' }))).toEqual({ kind: 'none' });
  });

  it('offers to ask, then says it was asked', () => {
    expect(documentRequestView(request())).toEqual({ kind: 'ask' });
    expect(documentRequestView(request(), 't-3')).toEqual({ kind: 'asked', threadId: 't-3' });
  });

  it('names the documents in a sentence', () => {
    expect(documentList(['RC'])).toBe('RC');
    expect(documentList(['RC', 'Insurance', 'Service record'])).toBe('RC, insurance and service record');
    expect(documentList([])).toBe('documents');
    expect(askDocumentsLabel(request())).toBe('Ask Rahul Motors for the RC and insurance');
    expect(askedDocumentsText(request())).toBe('Asked Rahul Motors for the RC and insurance');
  });

  it('says why the dealer was not asked', () => {
    expect(requestDocumentsError({ code: 'own_listing', error: 'Own listing' })).toBe("This is your own listing, so there's no dealer to ask.");
    expect(requestDocumentsError({ error: 'Listing not found' })).toBe('Listing not found');
    expect(requestDocumentsError({})).toBe('The dealer could not be asked. Please try again.');
  });
});
