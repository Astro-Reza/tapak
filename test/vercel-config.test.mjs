import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const enabled = config.git?.deploymentEnabled;

test("git deployments are off for every branch by default", () => {
  assert.equal(enabled?.["**"], false);
});

test("main and hardening are the only branches that deploy", () => {
  const allowed = Object.entries(enabled ?? {}).filter(([, on]) => on === true).map(([branch]) => branch);
  assert.deepEqual(allowed.sort(), ["hardening", "main"]);
});
