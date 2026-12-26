import { parseTree, printParseErrorCode, type Node, type ParseError } from "jsonc-parser";

const parseOptions = { disallowComments: true, allowTrailingComma: false, allowEmptyContent: false };

export function parseJSON(source: string): Node {
  const errors: ParseError[] = [];
  const root = parseTree(source, errors, parseOptions);
  if (!root || errors.length) {
    const error = errors[0];
    throw new Error(error
      ? `JSON 无效, 位置 ${error.offset + 1}: ${printParseErrorCode(error.error)}`
      : "请输入有效的单个 JSON 值");
  }
  return root;
}

export function parseNestedJSON(value: string): Node | undefined {
  if (!/^[ \t\r\n]*[\[{]/.test(value)) return undefined;
  try { return parseJSON(value); } catch { return undefined; }
}

// Render from syntax nodes, never from JS objects or numeric values.
export function formatJSON(source: string, sortKeys = false, nested = false): string {
  return formatJSONNode(parseJSON(source), source, sortKeys, nested);
}

export function formatJSONNode(root: Node, source: string, sortKeys: boolean, nested: boolean): string {
  function render(node: Node, text: string, level: number, depth: number): string {
    if (depth > 256) throw new Error("JSON 嵌套超过 256 层");
    if (node.type === "string" && nested) {
      const inner = parseNestedJSON(node.value as string);
      if (inner) {
        return render(inner, node.value as string, level, depth + 1);
      }
    }
    if (node.type !== "object" && node.type !== "array") {
      return text.slice(node.offset, node.offset + node.length);
    }
    let children = node.children ?? [];
    const object = node.type === "object";
    if (object && sortKeys) {
      children = [...children].sort((a, b) => {
        const left = a.children![0]!.value as string;
        const right = b.children![0]!.value as string;
        return left < right ? -1 : left > right ? 1 : 0;
      });
    }
    const open = object ? "{" : "[", close = object ? "}" : "]";
    if (!children.length) return open + close;
    const padding = "  ".repeat(level + 1);
    const lines = children.map((child) => {
      if (!object) return padding + render(child, text, level + 1, depth + 1);
      const [key, value] = child.children!;
      return padding + text.slice(key!.offset, key!.offset + key!.length) + ": "
        + render(value!, text, level + 1, depth + 1);
    });
    return open + "\n" + lines.join(",\n") + "\n" + "  ".repeat(level) + close;
  }
  return render(root, source, 0, 0);
}
