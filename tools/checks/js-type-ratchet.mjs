import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASELINE = new URL("./js-type-baseline.json", import.meta.url);

export function countByFile(output) {
  const counts = {};
  for (const line of output.split("\n")) {
    const match = /^(.+?)\(\d+,\d+\): error TS\d+/.exec(line);
    if (match) counts[match[1]] = (counts[match[1]] ?? 0) + 1;
  }
  return counts;
}

export function compareCounts(current, baseline) {
  const problems = [];
  for (const file of new Set([...Object.keys(current), ...Object.keys(baseline)])) {
    const now = current[file] ?? 0;
    const allowed = baseline[file] ?? 0;
    if (now > allowed) problems.push(`${file}: ${now} type error(s), baseline allows ${allowed}`);
    if (now < allowed) problems.push(`${file}: ${now} type error(s) remain, lower the baseline from ${allowed} (npm run check:js-types -- --update)`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const run = spawnSync("npx", ["tsc", "-p", "tsconfig.js.json", "--pretty", "false"], { encoding: "utf8" });
  const current = countByFile(`${run.stdout}${run.stderr}`);
  if (process.argv.includes("--update")) {
    writeFileSync(BASELINE, `${JSON.stringify(Object.fromEntries(Object.entries(current).sort()), null, 2)}\n`);
    process.exit(0);
  }
  const problems = compareCounts(current, JSON.parse(readFileSync(BASELINE, "utf8")));
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exit(1);
}
