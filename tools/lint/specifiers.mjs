export function collectSpecifiers(program) {
  const found = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    switch (node.type) {
      case "ImportDeclaration":
      case "ExportAllDeclaration":
      case "ExportNamedDeclaration":
      case "ImportExpression":
        if (node.source?.type === "Literal") found.push({ value: node.source.value, start: node.source.start });
        break;
      case "TSImportType":
        if (node.source?.type === "Literal") found.push({ value: node.source.value, start: node.source.start });
        break;
      case "TSExternalModuleReference":
        if (node.expression?.type === "Literal") found.push({ value: node.expression.value, start: node.expression.start });
        break;
    }
    for (const key of Object.keys(node)) visit(node[key]);
  };
  visit(program);
  return found;
}
