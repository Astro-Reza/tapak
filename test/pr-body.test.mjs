import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { missingSections } from "../scripts/check-pr-body.mjs";

const template = readFileSync(new URL("../.github/pull_request_template.md", import.meta.url), "utf8");

test("the unfilled template fails every section", () => {
  assert.deepEqual(missingSections(template), ["Goal", "Root cause", "Change", "Verification"]);
});

test("an empty or missing body fails every section", () => {
  assert.equal(missingSections("").length, 4);
  assert.equal(missingSections(undefined).length, 4);
});

test("a filled body passes, ignoring html comments and CRLF", () => {
  const body = "<!-- attribution -->\r\n## Goal\r\nShip it\r\n## Root cause\r\nNone, new scaffolding\r\n## Change\r\nAdd files\r\n## Verification\r\nnpm test\r\n";
  assert.deepEqual(missingSections(body), []);
});

test("a section holding only a comment counts as empty", () => {
  const body = "## Goal\nx\n## Root cause\n<!-- todo -->\n## Change\nx\n## Verification\nx\n";
  assert.deepEqual(missingSections(body), ["Root cause"]);
});
