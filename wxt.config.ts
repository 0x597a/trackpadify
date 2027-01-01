import { defineConfig } from 'wxt';
import { matches } from './src/sites/matches';
import type { SiteId } from './src/sites/index';

export default defineConfig({
  srcDir: 'src',
  imports: false,
  vite: () => ({ build: { modulePreload: { polyfill: false } } }),
  hooks: {
    'entrypoints:resolved'(_, entries) {
      for (const entry of entries) {
        if (entry.type !== 'content-script') continue;
        const patterns = matches[entry.name === 'map-zoom' ? 'booking' : (entry.name as SiteId)];
        if (!patterns) throw new Error('Missing URL patterns for ' + entry.name);
        entry.options.matches = patterns;
      }
    },
  },
  manifest: {
    name: 'Trackpadify',
    description: 'Enable trackpad gestures on supported sites, starting with Google Maps.',
    permissions: ['storage', 'scripting'],
    optional_host_permissions: ['http://*/*', 'https://*/*'],
  },
});
