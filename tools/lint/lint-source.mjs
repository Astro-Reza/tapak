import path from "node:path";

import { parseSync } from "vite";

import { boundaries } from "./rules/boundaries.mjs";

const RULES = [boundaries];
const LANGUAGES = { ".ts": "ts", ".tsx": "tsx", ".js": "js", ".mjs": "js", ".jsx": "jsx" };

export function lintSource(file, source) {
  const lang = file.endsWith(".d.ts") ? "dts" : LANGUAGES[path.extname(file)];
  const parsed = parseSync(file, source, { lang });
  if (parsed.errors.length > 0) {
    return parsed.errors.map((error) => ({ file, line: 1, rule: "parse", message: error.message }));
  }
  const lineOf = (offset) => source.slice(0, offset).split("\n").length;
  const context = { file, source, program: parsed.program, comments: parsed.comments, lineOf };
  return RULES.flatMap((rule) => rule.check(context).map((violation) => ({ file, rule: rule.name, ...violation })));
}
