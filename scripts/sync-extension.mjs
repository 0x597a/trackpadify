import { cpSync, rmSync, existsSync } from 'node:fs';
const output = '.output/chrome-mv3';
if (!existsSync(output + '/manifest.json')) throw new Error('Missing WXT Chrome build');
rmSync('extension', { recursive: true, force: true });
cpSync(output, 'extension', { recursive: true });
