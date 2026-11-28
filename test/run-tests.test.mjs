import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { discover } from "../scripts/run-tests.mjs";

test("discovery picks up nested test files and skips e2e and non-test files", () => {
  const base = mkdtempSync(path.join(tmpdir(), "discover-"));
  try {
    for (const file of ["src/a/deep/new.test.ts", "api/x.test.mjs", "test/y.test.js", "test/e2e-z.test.mjs", "src/helper.ts", "src/a/readme.test.md"]) {
      mkdirSync(path.dirname(path.join(base, file)), { recursive: true });
      writeFileSync(path.join(base, file), "");
    }
    assert.deepEqual(discover(base), ["api/x.test.mjs", "src/a/deep/new.test.ts", "test/y.test.js"]);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
