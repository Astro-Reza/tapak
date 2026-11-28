import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const MAX_SUBJECT = 72;
const TRAILER = /^[A-Za-z][A-Za-z0-9-]*: \S.*$/;

export function checkCommitMessage(message) {
  const lines = message.replace(/\s+$/, "").split("\n");
  const subject = lines[0] ?? "";
  const problems = [];
  if (subject.trim() === "") problems.push("subject is empty");
  if (subject.length > MAX_SUBJECT) problems.push(`subject is ${subject.length} characters, the limit is ${MAX_SUBJECT}`);
  if (subject.endsWith(".")) problems.push("subject must not end with a period");
  if (lines.length > 1) {
    if (lines[1] !== "") problems.push("subject must be followed by a blank line");
    const body = lines.slice(1).filter((line) => line !== "");
    const prose = body.filter((line) => !TRAILER.test(line));
    if (prose.length > 0) problems.push("only trailers (Key: value) may follow the subject; no commentary");
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const range = process.argv[2];
  if (!range) {
    console.error("usage: commit-messages.mjs <base>..<head>");
    process.exit(2);
  }
  const raw = execFileSync("git", ["log", "--no-merges", "--format=%H%x1f%B%x1e", range], { encoding: "utf8" });
  let failed = 0;
  for (const entry of raw.split("\x1e").map((e) => e.trim()).filter(Boolean)) {
    const [sha, message] = entry.split("\x1f");
    for (const problem of checkCommitMessage(message)) {
      console.error(`${sha.slice(0, 7)}  ${problem}`);
      failed++;
    }
  }
  if (failed > 0) process.exit(1);
}
