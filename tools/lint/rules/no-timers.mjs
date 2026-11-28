const TIMER_NAMES = new Set(["setTimeout", "setInterval"]);
const GLOBAL_OBJECTS = new Set(["window", "globalThis", "self"]);

function timerName(callee) {
  if (callee.type === "Identifier" && TIMER_NAMES.has(callee.name)) return callee.name;
  if (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.object.type === "Identifier" &&
    GLOBAL_OBJECTS.has(callee.object.name) &&
    callee.property.type === "Identifier" &&
    TIMER_NAMES.has(callee.property.name)
  ) {
    return callee.property.name;
  }
  return null;
}

function findTimerCalls(program) {
  const calls = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (node.type === "CallExpression") {
      const name = timerName(node.callee);
      if (name) calls.push({ name, start: node.start });
    }
    for (const key of Object.keys(node)) visit(node[key]);
  };
  visit(program);
  return calls;
}

export function createNoTimers(allowlist) {
  return {
    name: "no-timers",
    check({ file, program, lineOf }) {
      const calls = findTimerCalls(program);
      const allowed = allowlist[file] ?? 0;
      if (calls.length > allowed) {
        return calls.map(({ name, start }) => ({
          line: lineOf(start),
          message: `${name} is banned: fix the root cause of the timing problem instead of waiting. Genuine time-based behaviour needs an entry in tools/lint/timer-allowlist.json (allowed ${allowed}, found ${calls.length})`,
        }));
      }
      if (calls.length < allowed) {
        return [{ line: 1, message: `timer-allowlist.json permits ${allowed} timer call(s) here but only ${calls.length} remain; lower the entry` }];
      }
      return [];
    },
  };
}
