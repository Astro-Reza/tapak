import path from "node:path";

import { collectSpecifiers } from "../specifiers.mjs";

const ENGINE_DIR = "src/engine";
const ENGINE_ENTRY = new Set([ENGINE_DIR, `${ENGINE_DIR}/index`, `${ENGINE_DIR}/index.js`]);

const inside = (target, dir) => target === dir || target.startsWith(`${dir}/`);

function resolveLocal(file, specifier) {
  if (specifier.startsWith("@/")) return path.posix.join("src", specifier.slice(2));
  if (specifier.startsWith(".")) return path.posix.join(path.posix.dirname(file), specifier);
  return null;
}

export const boundaries = {
  name: "boundaries",
  check({ file, program, lineOf }) {
    const inEngine = inside(file, ENGINE_DIR);
    const violations = [];
    for (const { value, start } of collectSpecifiers(program)) {
      const target = resolveLocal(file, value);
      const line = lineOf(start);
      if (inEngine) {
        const allowed = target === null ? value.startsWith("node:") : inside(target, ENGINE_DIR);
        if (!allowed) violations.push({ line, message: `engine code may import only node: builtins and other engine files, not "${value}"` });
      } else if (target !== null && inside(target, ENGINE_DIR) && !ENGINE_ENTRY.has(target)) {
        violations.push({ line, message: `import the engine through its entry (src/engine/index.js or "@/engine"), not "${value}"` });
      }
    }
    return violations;
  },
};
