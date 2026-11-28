export const TYPES = ['plan', 'status', 'alert', 'ack'];
export const DEFAULT_DELAY_S = 5;
const POLL_MS = 1000, IDLE_POLL_MS = 5000, ACTIVE_FOR_MS = 30e3;
const STALE_MS = 15e3;

export function createLink({ role, onMessage, name = 'marswalk-link', now = () => Date.now(), relay = null, fetchFn = globalThis.fetch, onRelay = () => {} }) {
  const ch = new BroadcastChannel(name), timers = new Set();
  let delayS = DEFAULT_DELAY_S, closed = false;
  const wellFormed = (m) => m && TYPES.includes(m.type) && m.from !== role && typeof m.deliverAt === 'number' && typeof m.sentAt === 'number';
  const deliver = (m, waitMs) => {
    const t = setTimeout(() => { timers.delete(t); onMessage(m); }, Math.max(0, Math.min(waitMs, 3600e3)));
    timers.add(t);
  };
  ch.onmessage = ({ data: m }) => { if (wellFormed(m)) deliver(m, m.deliverAt - now()); };

  if (relay) (async () => {
    let after = 0, online = null, heardAt = -Infinity;
    while (!closed) {
      try {
        const r = await fetchFn(`${relay}/link?after=${after}`);
        if (r.status === 404) { onRelay(false); return; }
        if (!r.ok) throw new Error(`relay HTTP ${r.status}`);
        const body = await r.json();
        if (body.configured === false) { onRelay(false); return; }
        for (const { id, age, m } of body.messages ?? []) {
          after = Math.max(after, id);
          if (closed || !wellFormed(m) || typeof age !== 'number') continue;
          const wait = m.deliverAt - m.sentAt - age;
          if (wait < -STALE_MS) continue;
          heardAt = now();
          deliver(m, wait);
        }
        if (online !== true) onRelay((online = true));
      } catch {
        if (online !== false) onRelay((online = false));
      }
      await new Promise((r) => setTimeout(r, online && now() - heardAt < ACTIVE_FOR_MS ? POLL_MS : IDLE_POLL_MS));
    }
  })();

  return {
    get delayS() { return delayS; },
    setDelay(s) { delayS = Math.max(0, Math.min(Number(s) || 0, 1800)); },
    send(type, payload) {
      if (!TYPES.includes(type)) throw new Error(`unknown message type ${type}`);
      const sentAt = now(), m = { type, payload, from: role, sentAt, deliverAt: sentAt + delayS * 1000 };
      ch.postMessage(m);
      if (relay) fetchFn(`${relay}/link`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m) }).catch(() => {});
    },
    close() { closed = true; timers.forEach(clearTimeout); ch.close(); },
  };
}
