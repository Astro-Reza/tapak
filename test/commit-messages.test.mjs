import assert from "node:assert/strict";
import { test } from "node:test";

import { checkCommitMessage } from "../tools/checks/commit-messages.mjs";

test("a terse subject passes, with or without trailers", () => {
  assert.deepEqual(checkCommitMessage("Add PR template and CODEOWNERS"), []);
  assert.deepEqual(checkCommitMessage("Fix tour start\n\nCo-Authored-By: A <a@b.c>\nClaude-Session: https://claude.ai/code/s\n"), []);
});

test("an empty, long or period-terminated subject fails", () => {
  assert.equal(checkCommitMessage("").length, 1);
  assert.equal(checkCommitMessage("x".repeat(73)).length, 1);
  assert.equal(checkCommitMessage("Fix the thing.").length, 1);
});

test("commentary in the body fails", () => {
  assert.equal(checkCommitMessage("Fix tour start\n\nThis was broken because the delay raced the route.").length, 1);
  assert.equal(checkCommitMessage("Fix tour start\n- removed the delay").length, 2);
});
