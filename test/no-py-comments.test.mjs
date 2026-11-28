import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const lines = (source) => {
  const run = spawnSync("python3", ["-c", "import sys; sys.path.insert(0, 'tools/checks'); import no_py_comments as m; print(m.comment_lines(sys.stdin.read()))"], { input: source, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout.trim());
};

test("full-line and trailing comments are found", () => {
  assert.deepEqual(lines("# one\nx = 1  # two\n"), [1, 2]);
});

test("a shebang on the first line is not a comment", () => {
  assert.deepEqual(lines("#!/usr/bin/env python3\nx = 1\n"), []);
});

test("hash characters inside strings and docstrings are not comments", () => {
  assert.deepEqual(lines('x = "# no"\ny = """\n# no\n"""\n'), []);
});
