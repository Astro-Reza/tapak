const REQUIRED = ["Goal", "Root cause", "Change", "Verification"];

export function missingSections(body) {
  const text = (body ?? "").replace(/\r\n/g, "\n");
  const sections = new Map();
  let current = null;
  for (const line of text.split("\n")) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      current = heading[1];
      sections.set(current, "");
    } else if (current !== null) {
      sections.set(current, sections.get(current) + line.replace(/<!--[\s\S]*?-->/g, "").trim());
    }
  }
  return REQUIRED.filter((name) => !sections.get(name));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const missing = missingSections(process.env.PR_BODY);
  if (missing.length > 0) {
    console.error(`PR description is missing content under: ${missing.map((m) => `## ${m}`).join(", ")}`);
    process.exit(1);
  }
}
