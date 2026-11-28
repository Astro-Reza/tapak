import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const SOURCE = "agents/skills";
const TARGET = ".claude/skills";

export function skillFiles(base) {
  const root = path.join(base, SOURCE);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(root, entry.name, "SKILL.md")))
    .map((entry) => path.posix.join(entry.name, "SKILL.md"))
    .sort();
}

export function outOfSync(base) {
  return skillFiles(base).filter((rel) => {
    const copy = path.join(base, TARGET, rel);
    return !existsSync(copy) || readFileSync(copy, "utf8") !== readFileSync(path.join(base, SOURCE, rel), "utf8");
  });
}

export function sync(base) {
  for (const rel of skillFiles(base)) {
    mkdirSync(path.dirname(path.join(base, TARGET, rel)), { recursive: true });
    cpSync(path.join(base, SOURCE, rel), path.join(base, TARGET, rel));
  }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const base = process.cwd();
  if (process.argv.includes("--check")) {
    const stale = outOfSync(base);
    for (const rel of stale) console.error(`${TARGET}/${rel} is out of date; run npm run sync:agents`);
    if (stale.length > 0) process.exit(1);
  } else {
    sync(base);
  }
}
