import assert from "node:assert/strict";
import { test } from "node:test";

import { lintSource } from "../tools/lint/lint-source.mjs";

const lint = (file, source, commentAllowlist = {}) => lintSource(file, source, { commentAllowlist }).map((v) => v.rule);

test("line, block and JSX comments are banned", () => {
  assert.deepEqual(lint("src/a.ts", "// why\nconst a = 1;"), ["no-comments"]);
  assert.deepEqual(lint("src/a.ts", "const a = 1; /* why */"), ["no-comments"]);
  assert.deepEqual(lint("src/a.tsx", "export const A = () => <p>{/* why */}hi</p>;"), ["no-comments"]);
  assert.deepEqual(lint("src/a.d.ts", "/** the type */\nexport const a: number;"), ["no-comments"]);
});

test("directive comments are banned too", () => {
  assert.deepEqual(lint("src/a.ts", "// @ts-expect-error\nconst a: number = 'x';"), ["no-comments"]);
  assert.deepEqual(lint("src/a.ts", "// eslint-disable-next-line\nconst a = 1;"), ["no-comments"]);
});

test("a hashbang is not a comment", () => {
  assert.deepEqual(lint("scripts/a.mjs", "#!/usr/bin/env node\nconst a = 1;"), []);
});

test("comment-like text inside strings and templates is not a comment", () => {
  assert.deepEqual(lint("src/a.ts", "const a = '// no'; const b = `/* no */ ${a}`; const c = /\\/\\//;"), []);
});

test("an allowlist entry permits exactly its count and must shrink with the code", () => {
  const source = "// a\n// b\nconst x = 1;";
  assert.deepEqual(lint("src/a.ts", source, { "src/a.ts": 2 }), []);
  assert.deepEqual(lint("src/a.ts", source, { "src/a.ts": 1 }), ["no-comments", "no-comments"]);
  assert.deepEqual(lint("src/a.ts", source, { "src/a.ts": 3 }), ["no-comments"]);
});
