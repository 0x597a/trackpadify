export const sites = {
  'google-maps': {
    name: 'Google Maps',
    matches: [
      'https://www.google.com/maps/*',
      'https://www.google.com.tw/maps/*',
      'https://maps.google.com/*',
    ],
  },
};
export type SiteId = keyof typeof sites;
