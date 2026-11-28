import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SOURCE = "AGENTS.md";
const POINTER = `@${SOURCE}\n`;
const POINTER_FILES = ["CLAUDE.md", "GEMINI.md"];

export function checkAgentFiles({ exists, read }) {
  const problems = [];
  if (!exists(SOURCE)) problems.push(`${SOURCE} is missing`);
  for (const file of POINTER_FILES) {
    if (exists(file) && read(file) !== POINTER) {
      problems.push(`${file} must contain only "@${SOURCE}"; put instructions in ${SOURCE}`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = process.cwd();
  const problems = checkAgentFiles({
    exists: (file) => existsSync(path.join(base, file)),
    read: (file) => readFileSync(path.join(base, file), "utf8"),
  });
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exit(1);
}
