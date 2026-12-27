import domains from './google-domains.json' with { type: 'json' };

// Chrome cannot wildcard a public suffix. Generate exact hosts at build time.
export const sites = {
  'google-maps': {
    name: 'Google Maps',
    matches: domains.flatMap((domain) => [
      `https://maps.${domain}/*`,
      ...[domain, `www.${domain}`].flatMap((host) =>
        ['/maps', '/maps?*', '/maps/*'].map((path) => `https://${host}${path}`),
      ),
    ]),
  },
};
export type SiteId = keyof typeof sites;
