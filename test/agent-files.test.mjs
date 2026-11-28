import assert from "node:assert/strict";
import { test } from "node:test";

import { checkAgentFiles } from "../tools/checks/agent-files.mjs";

const fs = (files) => ({ exists: (f) => f in files, read: (f) => files[f] });

test("thin pointer files pass", () => {
  assert.deepEqual(checkAgentFiles(fs({ "AGENTS.md": "x", "CLAUDE.md": "@AGENTS.md\n", "GEMINI.md": "@AGENTS.md\n" })), []);
  assert.deepEqual(checkAgentFiles(fs({ "AGENTS.md": "x" })), []);
});

test("a pointer file with its own content fails", () => {
  const problems = checkAgentFiles(fs({ "AGENTS.md": "x", "CLAUDE.md": "@AGENTS.md\nAlways use tabs.\n" }));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /CLAUDE\.md/);
});

test("a missing AGENTS.md fails", () => {
  assert.deepEqual(checkAgentFiles(fs({ "CLAUDE.md": "@AGENTS.md\n" })), ["AGENTS.md is missing"]);
});
