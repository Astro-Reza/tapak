import { readFileSync } from "node:fs";
import path from "node:path";

import { parseSync } from "vite";

import { boundaries } from "./rules/boundaries.mjs";
import { createNoComments } from "./rules/no-comments.mjs";
import { noSettingsEffect } from "./rules/no-settings-effect.mjs";
import { createNoTimers } from "./rules/no-timers.mjs";

const readAllowlist = (name) => JSON.parse(readFileSync(new URL(`./${name}`, import.meta.url), "utf8"));
const TIMER_ALLOWLIST = readAllowlist("timer-allowlist.json");
const COMMENT_ALLOWLIST = readAllowlist("comment-allowlist.json");
const LANGUAGES = { ".ts": "ts", ".tsx": "tsx", ".js": "js", ".mjs": "js", ".jsx": "jsx" };

export function lintSource(file, source, { timerAllowlist = TIMER_ALLOWLIST, commentAllowlist = COMMENT_ALLOWLIST } = {}) {
  const lang = file.endsWith(".d.ts") ? "dts" : LANGUAGES[path.extname(file)];
  const parsed = parseSync(file, source, { lang });
  if (parsed.errors.length > 0) {
    return parsed.errors.map((error) => ({ file, line: 1, rule: "parse", message: error.message }));
  }
  const lineOf = (offset) => source.slice(0, offset).split("\n").length;
  const rules = [boundaries, noSettingsEffect, createNoTimers(timerAllowlist), createNoComments(commentAllowlist)];
  const context = { file, source, program: parsed.program, comments: parsed.comments, lineOf };
  return rules.flatMap((rule) => rule.check(context).map((violation) => ({ file, rule: rule.name, ...violation })));
}
