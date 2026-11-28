import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOTS = ["src", "api", "test"];
const TEST_FILE = /\.test\.(mjs|js|ts)$/;
const EXCLUDED = /e2e/;

export function discover(base, roots = ROOTS) {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(path.join(base, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) walk(rel);
      else if (TEST_FILE.test(entry.name) && !EXCLUDED.test(rel)) found.push(rel);
    }
  };
  for (const root of roots) walk(root);
  return found.sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = process.cwd();
  const files = discover(base);
  if (files.length === 0) {
    console.error("no test files found");
    process.exit(1);
  }
  const failed = files.filter((file) => spawnSync(process.execPath, [file], { cwd: base, stdio: "inherit" }).status !== 0);
  if (failed.length > 0) {
    console.error(`failed: ${failed.join(", ")}`);
    process.exit(1);
  }
}
