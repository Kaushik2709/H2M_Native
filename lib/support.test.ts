import { describe, expect, it } from 'vitest';
import {
  accountLine, defaultTopic, mailtoAddress, mailtoReply, moveCount, sourcePageFrom, supportError, SUPPORT_STATUS_LABEL, SUPPORT_TOPICS,
  topicFromQuery, topicLabel, validateContact, type ContactForm,
} from './support';

const form = (changes: Partial<ContactForm> = {}): ContactForm => ({
  name: 'Ravi Kumar', email: 'ravi@example.com', phone: '', topic: 'buying', message: 'Is the Creta still available?', ...changes,
});

describe('support topics', () => {
  it('lists the eight topics with their labels', () => {
    expect(SUPPORT_TOPICS.map((topic) => topic.value)).toEqual([
      'buying', 'dealer_partnership', 'dealer_support', 'account', 'payment', 'report', 'feedback', 'other',
    ]);
    expect(topicLabel('dealer_partnership')).toBe('Becoming a partner dealer');
    expect(topicLabel('report')).toBe('Report a problem or unsafe behaviour');
    expect(SUPPORT_STATUS_LABEL).toEqual({ new: 'New', in_progress: 'In progress', resolved: 'Resolved' });
  });

  it('reads a known topic from the query and ignores unknown ones', () => {
    expect(topicFromQuery('?topic=dealer_partnership')).toBe('dealer_partnership');
    expect(topicFromQuery('topic=dealer_support&from=/dealer')).toBe('dealer_support');
    expect(topicFromQuery('?topic=auction')).toBe('');
    expect(topicFromQuery('?topic=')).toBe('');
    expect(topicFromQuery('')).toBe('');
  });

  it('defaults dealers to dealer support', () => {
    expect(defaultTopic({ userType: 'dealer' })).toBe('dealer_support');
    expect(defaultTopic({ userType: 'buyer' })).toBe('');
    expect(defaultTopic(null)).toBe('');
  });

  it('takes the source page from ?from= only when it is a path', () => {
    expect(sourcePageFrom('?from=/sell')).toBe('/sell');
    expect(sourcePageFrom('?topic=dealer_support&from=%2Fdealer')).toBe('/dealer');
    expect(sourcePageFrom('?from=https://evil.example')).toBe('/contact');
    expect(sourcePageFrom('?from=//evil.example')).toBe('/contact');
    expect(sourcePageFrom('')).toBe('/contact');
  });
});

describe('validateContact', () => {
  it('accepts a complete form', () => {
    expect(validateContact(form())).toEqual({});
    expect(validateContact(form({ phone: '+91 98300 12345' }))).toEqual({});
  });

  it('checks each field against the API limits', () => {
    expect(validateContact(form({ name: ' R ' })).name).toBeTruthy();
    expect(validateContact(form({ name: 'x'.repeat(101) })).name).toBeTruthy();
    expect(validateContact(form({ email: 'ravi@' })).email).toBeTruthy();
    expect(validateContact(form({ phone: '12345' })).phone).toBeTruthy();
    expect(validateContact(form({ phone: '+91-(abc)-12' })).phone).toBeTruthy();
    expect(validateContact(form({ phone: '1'.repeat(21) })).phone).toBeTruthy();
    expect(validateContact(form({ topic: '' })).topic).toBe('Choose a topic.');
    expect(validateContact(form({ topic: 'auction' })).topic).toBeTruthy();
    expect(validateContact(form({ message: 'Too short' })).message).toBeTruthy();
    expect(validateContact(form({ message: 'x'.repeat(4001) })).message).toBeTruthy();
    expect(validateContact(form({ message: 'x'.repeat(4000) })).message).toBeUndefined();
  });
});

describe('supportError', () => {
  it('maps the API codes to words for the person', () => {
    expect(supportError({ code: 'impersonation_forbidden', error: 'x' })).toBe(
      'This is a support session, so nothing was sent. Only the account holder can contact support.',
    );
    expect(supportError({ code: 'rate_limited' })).toBe('Too many messages. Please try again in a few minutes.');
    expect(supportError({ code: 'invalid_field', error: 'Enter a valid email address.' })).toBe('Enter a valid email address.');
    expect(supportError({ error: 'Internal server error' })).toMatch(/could not be sent/);
    expect(supportError({})).toMatch(/support@hand2mart\.com/);
  });
});

describe('support inbox helpers', () => {
  it('encodes the reply link', () => {
    expect(mailtoReply({ email: 'ravi+cars@example.com', reference: 'H2M-7K3Q9P', topicLabel: 'Payments and fees' })).toBe(
      'mailto:ravi%2Bcars@example.com?subject=Re%3A%20%5BH2M-7K3Q9P%5D%20Payments%20and%20fees',
    );
  });

  it('describes the account behind a message', () => {
    expect(accountLine({ id: '1', userType: 'dealer', name: 'Ravi', dealershipName: 'Ravi Motors' })).toBe('Partner dealer · Ravi Motors');
    expect(accountLine({ id: '1', userType: 'buyer', name: 'Asha' })).toBe('Buyer account');
    expect(accountLine(null)).toBe('Not signed in');
  });

  it('moves one inquiry between counts', () => {
    expect(moveCount({ new: 2, in_progress: 0, resolved: 1 }, 'new', 'in_progress')).toEqual({ new: 1, in_progress: 1, resolved: 1 });
    expect(moveCount({ new: 0, in_progress: 0, resolved: 1 }, 'new', 'resolved')).toEqual({ new: 0, in_progress: 0, resolved: 2 });
  });
});

describe('mailtoAddress', () => {
  it('keeps a typed address from adding recipients or text to the draft', () => {
    expect(mailtoAddress('ravi+cars@example.com')).toBe('mailto:ravi%2Bcars@example.com');
    const link = new URL(mailtoAddress('x?cc=boss%40corp.com&body=hi@a.co'));
    expect(link.search).toBe('');
  });
});
