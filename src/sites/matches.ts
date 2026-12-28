import domains from './google-domains.json' with { type: 'json' };
import type { SiteId } from './index';

// Only WXT needs these patterns. Don't ship the domain list in page scripts.
export const matches = {
  booking: [
    'https://www.booking.com/searchresults.html*',
    'https://www.booking.com/searchresults.*.html*',
    'https://www.booking.com/hotel/*',
  ],
  'google-maps': domains.flatMap((domain) => [
    `https://maps.${domain}/*`,
    ...[domain, `www.${domain}`].flatMap((host) =>
      ['/maps', '/maps?*', '/maps/*'].map((path) => `https://${host}${path}`),
    ),
  ]),
} satisfies Record<SiteId, string[]>;
