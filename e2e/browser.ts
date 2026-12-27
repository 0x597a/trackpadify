import { resolve } from 'node:path';
import { chromium, type Page } from 'playwright';

export async function withExtension(run: (page: Page) => Promise<void>) {
  const dir = resolve('extension');
  await using context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  await run(await context.newPage());
}

// The same steady scroll, acceleration and momentum in both browser suites.
export const tail = [56, 48, 40, 32, 24, 20, 16, 12, 9, 7, 5, 4, 3, 2, 1, 1];
export const sweep = [...Array(80).fill(48), ...Array(64).fill(96), ...tail];
