export interface Rules {
  enabled: boolean;
  mode: 'off' | 'allow' | 'block';
  allow: string[];
  block: string[];
}
export const defaults: Rules = { enabled: false, mode: 'off', allow: [], block: [] };

export function domains(input: string) {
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

export function permitted({ mode, allow, block }: Rules, hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  if (mode === 'off') return true;
  const listed = (mode === 'allow' ? allow : block).some(
    (domain) => host === domain || host.endsWith('.' + domain),
  );
  return mode === 'allow' ? listed : !listed;
}
