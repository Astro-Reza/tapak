import { TYPES } from './channel.js';

export const KEEP_MS = 10 * 60e3, KEEP_N = 500;
export const MAX_BYTES = 1 << 20;

export function parseLinkMessage(text) {
  let m;
  try { m = JSON.parse(text); } catch { throw new Error('not JSON'); }
  if (!m || !TYPES.includes(m.type) || typeof m.from !== 'string' || typeof m.sentAt !== 'number' || typeof m.deliverAt !== 'number')
    throw new Error('not a link message');
  return { type: m.type, payload: m.payload, from: m.from, sentAt: m.sentAt, deliverAt: m.deliverAt };
}

export function createRelay({ now = () => Date.now() } = {}) {
  let next = 1;
  const log = [];
  return function handle(req, res) {
    const url = new URL(req.url, 'http://relay');
    if (url.pathname !== '/link') return false;
    const reply = (code, body) => {
      res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' });
      res.end(body ? JSON.stringify(body) : undefined);
    };
    while (log.length && now() - log[0].at > KEEP_MS) log.shift();
    if (req.method === 'OPTIONS') return reply(204), true;
    if (req.method === 'GET') {
      const after = Number(url.searchParams.get('after')) || 0;
      reply(200, { messages: log.filter((e) => e.id > after).map((e) => ({ id: e.id, age: now() - e.at, m: e.m })) });
      return true;
    }
    if (req.method !== 'POST') return reply(405, { error: 'GET or POST' }), true;
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BYTES) { reply(413, { error: 'message too large' }); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => {
      if (size > MAX_BYTES) return;
      let m;
      try { m = parseLinkMessage(Buffer.concat(chunks).toString('utf8')); } catch (e) { return reply(400, { error: e.message }); }
      log.push({ id: next++, at: now(), m });
      if (log.length > KEEP_N) log.shift();
      reply(204);
    });
    return true;
  };
}
