import assert from "node:assert/strict";
import { test } from "node:test";

import { lintSource } from "../tools/lint/lint-source.mjs";

const rules = (file, source) => lintSource(file, source).map((v) => v.rule);

test("engine files may import node builtins and engine files only", () => {
  assert.deepEqual(rules("src/engine/a.js", "import fs from 'node:fs'; import { x } from './models/b.js'; import y from '../engine/c.js';"), []);
  assert.deepEqual(rules("src/engine/a.js", "import React from 'react';"), ["boundaries"]);
  assert.deepEqual(rules("src/engine/a.js", "import { cn } from '@/lib/utils';"), ["boundaries"]);
  assert.deepEqual(rules("src/engine/models/a.js", "import { z } from '../../lib/z.js';"), ["boundaries"]);
  assert.deepEqual(rules("src/engine/a.js", "export * from '../data/mission.ts';"), ["boundaries"]);
  assert.deepEqual(rules("src/engine/a.js", "const m = await import('three');"), ["boundaries"]);
});

test("everything outside the engine reaches it through the entry only", () => {
  assert.deepEqual(rules("src/screens/a.tsx", "import { planMission } from '@/engine';"), []);
  assert.deepEqual(rules("src/sim/a.ts", "import { planMission } from '../engine/index.js';"), []);
  assert.deepEqual(rules("api/a.js", "import { createRelay } from '../src/engine/index.js';"), []);
  assert.deepEqual(rules("src/screens/a.tsx", "import { findPath } from '@/engine/route.js';"), ["boundaries"]);
  assert.deepEqual(rules("src/sim/a.ts", "import cost from '../engine/models/cost.js';"), ["boundaries"]);
  assert.deepEqual(rules("api/a.js", "import { x } from '../src/engine/sync/relay.js';"), ["boundaries"]);
  assert.deepEqual(rules("src/sim/a.ts", "import type { T } from '@/engine/models/cost';"), ["boundaries"]);
  assert.deepEqual(rules("src/sim/a.ts", "export { x } from '@/engine/route.js';"), ["boundaries"]);
  assert.deepEqual(rules("src/sim/a.ts", "const m = import('@/engine/route.js');"), ["boundaries"]);
});

test("unrelated imports are untouched", () => {
  assert.deepEqual(rules("src/sim/a.ts", "import { cn } from '@/lib/utils'; import React from 'react';"), []);
});

test("violations carry the line of the import", () => {
  const [v] = lintSource("src/sim/a.ts", "const a = 1;\nimport x from '@/engine/route.js';\n");
  assert.equal(v.line, 2);
});
