import 'server-only';

/** how many proxies of ours stand in front; each adds the address it saw to the end of the list */
const HOPS = Number(process.env.WEB_PROXY_HOPS ?? 1);

/**
 * Says to the API for whom we ask, so that its limits count visitors and not this server. Only the
 * end of `x-forwarded-for` is ours; what comes before it anybody can write.
 */
export function forVisitor(headers: Pick<Headers, 'get'>): Record<string, string> {
  const list = (headers.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim());
  const ip = list.at(-HOPS) ?? '';
  return process.env.WEB_API_KEY && ip
    ? { 'x-web-key': process.env.WEB_API_KEY, 'x-visitor-ip': ip }
    : {};
}
