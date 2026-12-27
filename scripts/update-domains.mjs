import { writeFile } from 'node:fs/promises';

const url = 'https://www.google.com/supported_domains';
const response = await fetch(url);
if (!response.ok) throw new Error(`Google domain list returned ${response.status}`);
const domains = [...new Set((await response.text()).trim().split(/\s+/))].sort();
if (
  !domains.includes('.google.com') ||
  !domains.includes('.google.com.tw') ||
  domains.some((domain) => !/^\.google\.(?:(?:co|com)\.)?[a-z]{2,3}$/.test(domain))
) {
  throw new Error('Unexpected Google domain list. Review before updating.');
}
const names = domains.map((domain) => domain.slice(1));
await writeFile('src/sites/google-domains.json', JSON.stringify(names, null, 2) + '\n');
console.log(`Updated ${names.length} Google domains. Review the diff before committing.`);
