import { describe, expect, it } from 'vitest';
import { siteLink } from './chat-links';

describe('siteLink', () => {
  it('labels a car page link and its inspection booking', () => {
    expect(siteLink('https://hand2mart.me/vehicles/abc-123')).toEqual({ path: '/vehicles/abc-123', label: 'View listing' });
    expect(siteLink('https://hand2mart.me/vehicles/abc-123?inspect=1')).toEqual({ path: '/vehicles/abc-123?inspect=1', label: 'Book an inspection' });
  });

  it('turns a Hand2Mart /sell link into the waitlist for anyone who cannot sell', () => {
    expect(siteLink('https://hand2mart.com/sell')).toEqual({ path: '/sell', label: 'Join the waitlist for a closed launch' });
    expect(siteLink('https://www.hand2mart.com/sell/', { canSell: false })).toEqual({ path: '/sell', label: 'Join the waitlist for a closed launch' });
    expect(siteLink('https://hand2mart.me/sell?from=chat', { canSell: true })).toEqual({ path: '/sell', label: 'Sell a car' });
    expect(siteLink('https://www.cars24.com/sell')).toBeNull();
    expect(siteLink('http://localhost:8080/sell', { host: 'localhost:8080' })).toEqual({ path: '/sell', label: 'Join the waitlist for a closed launch' });
    expect(siteLink('https://preview.example.app/sell', { host: 'app.hand2mart.com' })).toBeNull();
  });

  it('leaves other links to the caller', () => {
    expect(siteLink('https://www.cardekho.com/hyundai/creta')).toBeNull();
    expect(siteLink('https://hand2mart.me/vehicles?brand=Hyundai')).toBeNull();
    expect(siteLink('https://hand2mart.me/vehicles/abc-123?utm=x')).toBeNull();
  });
});
