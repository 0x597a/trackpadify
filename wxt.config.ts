import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  imports: false,
  manifest: {
    name: 'Trackpadify',
    description: 'Enable trackpad gestures on supported sites, starting with Google Maps.',
    permissions: ['storage'],
  },
});
