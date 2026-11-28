import assert from "node:assert/strict";
import { test } from "node:test";

import { lintSource } from "../tools/lint/lint-source.mjs";

const lint = (source) => lintSource("src/sim/a.tsx", source).map((v) => v.rule);

test("writing settings from an effect is banned", () => {
  assert.deepEqual(lint('function C() { useEffect(() => { if (x) { update({ policyId: "engine" }); } }, []); }'), ["no-settings-effect"]);
  assert.deepEqual(lint("function C() { useLayoutEffect(() => update({ a: 1 })); }"), ["no-settings-effect"]);
});

test("writing settings from an event handler is fine", () => {
  assert.deepEqual(lint("function C() { return <b onClick={() => update({ mode: 1 })} />; }"), []);
  assert.deepEqual(lint("function C() { useEffect(() => { const h = () => update({ a: 1 }); window.addEventListener('x', h); }, []); }"), []);
});
