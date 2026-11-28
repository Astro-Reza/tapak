import assert from "node:assert/strict";
import { test } from "node:test";

import { unlistedMarkdown } from "../tools/checks/markdown-allowlist.mjs";

test("a markdown file that is not listed is reported", () => {
  assert.deepEqual(unlistedMarkdown(["README.md", "notes/plan.md", "src/a.ts"], ["README.md"]), ["notes/plan.md"]);
});

test("mdx and upper-case extensions count as markdown", () => {
  assert.deepEqual(unlistedMarkdown(["a.mdx", "B.MD"], []), ["a.mdx", "B.MD"]);
});

test("listed files and other file types pass", () => {
  assert.deepEqual(unlistedMarkdown(["README.md", "package.json"], ["README.md"]), []);
});
