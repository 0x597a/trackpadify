export type Policy = {
  enabled: boolean;
  mode: 'allow' | 'block';
  allow: string[];
  block: string[];
};
export const defaults: Policy = { enabled: false, mode: 'block', allow: [], block: [] };

export function parseDomains(input: string) {
  return [
    ...new Set(
      input
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((value) => {
          const url = new URL(value.includes('://') ? value : 'https://' + value);
          const host = url.hostname.replace(/\.$/, '');
          if (
            !/^https?:$/.test(url.protocol) ||
            url.username ||
            url.password ||
            !host ||
            host.includes('*') ||
            host.includes('..') ||
            host.startsWith('.')
          )
            throw new Error('Invalid domain');
          return host;
        }),
    ),
  ];
}

export function applies(policy: Policy, hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!policy.enabled || !host) return false;
  const listed = policy[policy.mode].some(
    (domain) => host === domain || host.endsWith('.' + domain),
  );
  return policy.mode === 'allow' ? listed : !listed;
}
