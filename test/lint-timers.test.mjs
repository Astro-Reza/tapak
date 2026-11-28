import assert from "node:assert/strict";
import { test } from "node:test";

import { lintSource } from "../tools/lint/lint-source.mjs";

const lint = (file, source, timerAllowlist = {}) => lintSource(file, source, { timerAllowlist }).map((v) => v.rule);

test("setTimeout and setInterval are banned, bare or on a global object", () => {
  assert.deepEqual(lint("src/a.ts", "setTimeout(() => {}, 120);"), ["no-timers"]);
  assert.deepEqual(lint("src/a.ts", "const id = setInterval(tick, 150);"), ["no-timers"]);
  assert.deepEqual(lint("src/a.ts", "window.setTimeout(go, 1);"), ["no-timers"]);
  assert.deepEqual(lint("src/a.ts", "globalThis.setInterval(go, 1);"), ["no-timers"]);
  assert.deepEqual(lint("src/a.ts", "await new Promise((r) => setTimeout(r, 50));"), ["no-timers"]);
});

test("a polling or retry wait is caught wherever it hides", () => {
  assert.deepEqual(lint("src/a.tsx", "useEffect(() => { const t = window.setTimeout(() => setReady(true), 120); return () => window.clearTimeout(t); });"), ["no-timers"]);
});

test("other APIs and lookalikes are left alone", () => {
  assert.deepEqual(lint("src/a.ts", "requestAnimationFrame(frame); clearTimeout(id); el.setTimeout(1); const setTimeout2 = 1;"), []);
});

test("an allowlist entry permits exactly its count and must shrink with the code", () => {
  const source = "setTimeout(a, 1); setTimeout(b, 2);";
  assert.deepEqual(lint("src/a.ts", source, { "src/a.ts": 2 }), []);
  assert.deepEqual(lint("src/a.ts", source, { "src/a.ts": 1 }), ["no-timers", "no-timers"]);
  assert.deepEqual(lint("src/a.ts", source, { "src/a.ts": 3 }), ["no-timers"]);
  assert.deepEqual(lint("src/b.ts", source, { "src/a.ts": 2 }), ["no-timers", "no-timers"]);
});
