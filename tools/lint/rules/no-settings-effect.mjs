const EFFECT_HOOKS = new Set(["useEffect", "useLayoutEffect"]);
const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration"]);

function isEffectCall(node) {
  return node.type === "CallExpression" && node.callee.type === "Identifier" && EFFECT_HOOKS.has(node.callee.name);
}

function settingsWrites(body) {
  const writes = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (FUNCTIONS.has(node.type)) return;
    if (node.type === "CallExpression" && node.callee.type === "Identifier" && node.callee.name === "update") writes.push(node.start);
    for (const key of Object.keys(node)) visit(node[key]);
  };
  visit(body);
  return writes;
}

function findEffectWrites(program) {
  const writes = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (isEffectCall(node)) {
      const callback = node.arguments[0];
      if (callback && FUNCTIONS.has(callback.type)) writes.push(...settingsWrites(callback.body));
    }
    for (const key of Object.keys(node)) visit(node[key]);
  };
  visit(program);
  return writes;
}

export const noSettingsEffect = {
  name: "no-settings-effect",
  check({ program, lineOf }) {
    return findEffectWrites(program).map((start) => ({
      line: lineOf(start),
      message: "update() writes mission settings from an effect, so every mount overwrites what a preset or the user chose. Write settings from the event that changes them",
    }));
  },
};
