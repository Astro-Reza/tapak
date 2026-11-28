import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { lintSource } from "./lint-source.mjs";

const ROOTS = ["src", "api", "scripts", "test", "tools", "vite.config.ts"];
const SOURCE_FILE = /\.(mjs|js|jsx|ts|tsx)$/;

export function listSources(base) {
  const files = [];
  const walk = (rel) => {
    const abs = path.join(base, rel);
    if (statSync(abs).isDirectory()) {
      for (const name of readdirSync(abs)) walk(path.posix.join(rel, name));
    } else if (SOURCE_FILE.test(rel)) {
      files.push(rel);
    }
  };
  for (const root of ROOTS) walk(root);
  return files.sort();
}

const base = process.cwd();
const violations = listSources(base).flatMap((file) => lintSource(file, readFileSync(path.join(base, file), "utf8")));
for (const v of violations) console.error(`${v.file}:${v.line}  ${v.rule}  ${v.message}`);
if (violations.length > 0) {
  console.error(`${violations.length} lint violation(s)`);
  process.exit(1);
}
