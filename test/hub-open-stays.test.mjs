import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const hub = readFileSync(new URL("../src/screens/hub.tsx", import.meta.url), "utf8");

test("opening a preset keeps the user on the Hub", () => {
  assert.doesNotMatch(hub, /useHashRoute|navigate\(|location\.hash/, "the Hub must not change screen when a preset is opened");
});
