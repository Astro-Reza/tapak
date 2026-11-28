import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { outOfSync, skillFiles, sync } from "../scripts/sync-agent-skills.mjs";

const scratch = () => mkdtempSync(path.join(tmpdir(), "skills-"));
const put = (base, rel, text) => {
  mkdirSync(path.dirname(path.join(base, rel)), { recursive: true });
  writeFileSync(path.join(base, rel), text);
};

test("a repo with no skills has nothing to sync", () => {
  const base = scratch();
  try {
    assert.deepEqual(skillFiles(base), []);
    assert.deepEqual(outOfSync(base), []);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("a missing or edited copy is reported and sync repairs it", () => {
  const base = scratch();
  try {
    put(base, "agents/skills/a/SKILL.md", "one");
    assert.deepEqual(outOfSync(base), ["a/SKILL.md"]);
    sync(base);
    assert.deepEqual(outOfSync(base), []);
    assert.equal(readFileSync(path.join(base, ".claude/skills/a/SKILL.md"), "utf8"), "one");
    put(base, ".claude/skills/a/SKILL.md", "edited by hand");
    assert.deepEqual(outOfSync(base), ["a/SKILL.md"]);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
