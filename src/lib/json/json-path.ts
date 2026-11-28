import { findNodeAtOffset, getNodePath, type Node } from "jsonc-parser";
import { parseJSON, parseNestedJSON } from "./json-format";

// Keep syntax nodes so selecting a field never rounds large JSON numbers.
export function createJSONPathResolver(source: string, output: string, nested: boolean) {
  const original = parseJSON(source);
  const rendered = parseJSON(output);
  const nestedNodes = new WeakMap<Node, Node | undefined>();
  return (offset: number): string | undefined => {
    let selected = findNodeAtOffset(rendered, offset);
    if (!selected) return;
    if (selected.type === "property") selected = selected.children![1]!;
    if (selected.parent?.type === "property") selected = selected.parent.children![1]!;
    const path = getNodePath(selected);
    let node: Node = original;
    let expression = ".";
    for (const segment of path) {
      if (nested && node.type === "string") {
        if (!nestedNodes.has(node)) nestedNodes.set(node, parseNestedJSON(node.value as string));
        const inner = nestedNodes.get(node);
        if (!inner) return;
        node = inner;
        expression += " | fromjson | .";
      }
      if (typeof segment === "number") {
        if (node.type !== "array" || !node.children?.[segment]) return;
        node = node.children[segment]!;
        expression += `[${segment}]`;
      } else {
        if (node.type !== "object") return;
        const properties = node.children?.filter(property => property.children![0]!.value === segment);
        if (properties?.length !== 1) return;
        node = properties[0]!.children![1]!;
        if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(segment)) {
          expression += (expression.endsWith(".") ? "" : ".") + segment;
        } else {
          expression += `[${JSON.stringify(segment)}]`;
        }
      }
    }
    return expression;
  };
}
