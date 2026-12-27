export const sites = {
  'google-maps': {
    name: 'Google Maps',
    matches: ['https://www.google.com/maps/*', 'https://maps.google.com/*'],
  },
};
export type SiteId = keyof typeof sites;
