import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const MARKDOWN = /\.mdx?$/i;

export function unlistedMarkdown(tracked, allowlist) {
  const allowed = new Set(allowlist);
  return tracked.filter((file) => MARKDOWN.test(file) && !allowed.has(file));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tracked = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);
  const allowlist = JSON.parse(readFileSync(new URL("./markdown-allowlist.json", import.meta.url), "utf8"));
  const unlisted = unlistedMarkdown(tracked, allowlist);
  for (const file of unlisted) console.error(`${file}  markdown files need an entry in tools/checks/markdown-allowlist.json`);
  if (unlisted.length > 0) process.exit(1);
}
