import assert from "node:assert/strict";
import { test } from "node:test";

import { compareCounts, countByFile } from "../tools/checks/js-type-ratchet.mjs";

test("tsc output is counted per file", () => {
  const output = "src/a.js(1,2): error TS2322: x\nsrc/a.js(3,4): error TS2339: y\nsrc/b.js(5,6): error TS7006: z\nFound 3 errors";
  assert.deepEqual(countByFile(output), { "src/a.js": 2, "src/b.js": 1 });
});

test("matching the baseline passes", () => {
  assert.deepEqual(compareCounts({ "src/a.js": 2 }, { "src/a.js": 2 }), []);
});

test("a new error, or an error in a new file, fails", () => {
  assert.equal(compareCounts({ "src/a.js": 3 }, { "src/a.js": 2 }).length, 1);
  assert.equal(compareCounts({ "src/a.js": 2, "src/new.js": 1 }, { "src/a.js": 2 }).length, 1);
});

test("fixing an error forces the baseline down", () => {
  assert.equal(compareCounts({ "src/a.js": 1 }, { "src/a.js": 2 }).length, 1);
  assert.equal(compareCounts({}, { "src/a.js": 2 }).length, 1);
});
