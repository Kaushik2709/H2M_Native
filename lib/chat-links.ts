import { SELL_NAV_LABEL, WAITLIST_CTA } from './closed-launch';

/**
 * Links to a car page in the agent's replies open in the app with a label
 * for what they do: the listing, or its inspection booking (?inspect=1).
 * A link to Hand2Mart's /sell page is the waitlist for anyone who can't sell
 * during the closed launch (`viewer.canSell`, lib/closed-launch.ts).
 * Anything else is an outside source and is labelled by the caller.
 */
export function siteLink(url: string, viewer: { canSell?: boolean; host?: string } = {}): { path: string; label: string } | null {
  const sell = /^https?:\/\/([^/\s]+)\/sell\/?(?:\?[^\s#]*)?$/i.exec(url);
  // Hand2Mart's own sell page: on a hand2mart.* host or this site's own host.
  const ownHost = viewer.host ?? (typeof window !== 'undefined' ? window.location.host : '');
  if (sell && (/^(?:[^/\s]+\.)?hand2mart\.[a-z.]+$/i.test(sell[1]) || sell[1].toLowerCase() === ownHost.toLowerCase())) {
    return { path: '/sell', label: viewer.canSell ? SELL_NAV_LABEL : WAITLIST_CTA };
  }
  const match = /^https?:\/\/[^/\s]+(\/vehicles\/[A-Za-z0-9-]+)(\?[^\s#]*)?$/i.exec(url);
  if (!match) return null;
  const [, path, query = ''] = match;
  const params = new URLSearchParams(query);
  if (params.get('inspect') === '1') return { path: `${path}?inspect=1`, label: 'Book an inspection' };
  if (query && query !== '?') return null;
  return { path, label: 'View listing' };
}
