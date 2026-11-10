import type { Node } from "jsonc-parser";
import { formatJSON, parseJSON, parseNestedJSON } from "../../lib/json/json-format";

export interface JSONDifference {
  kind: "added" | "removed" | "changed";
  path: string;
  left?: string;
  right?: string;
}

// Compare decimal values exactly, including exponents, without converting to Number.
function numericValue(literal: string): string {
  const [mantissa, exponent = "0"] = literal.toLowerCase().split("e");
  const negative = mantissa!.startsWith("-");
  const unsigned = negative ? mantissa!.slice(1) : mantissa!;
  const [integer, fraction = ""] = unsigned.split(".");
  let digits = (integer + fraction).replace(/^0+/, "");
  if (!digits) return "0";
  let power = BigInt(exponent) - BigInt(fraction.length);
  const trailing = digits.match(/0+$/)?.[0].length ?? 0;
  if (trailing) { digits = digits.slice(0, -trailing); power += BigInt(trailing); }
  return `${negative ? "-" : ""}${digits}e${power}`;
}

function members(node: Node): Map<string, Node> {
  return new Map((node.children ?? []).map(property => [property.children![0]!.value as string, property.children![1]!]));
}

function validate(node: Node, expanded: Map<Node, Node> | undefined, depth = 0) {
  if (depth > 256) throw new Error("JSON 嵌套超过 256 层");
  if (expanded && node.type === "string") {
    const inner = parseNestedJSON(node.value as string);
    if (inner) {
      expanded.set(node, inner);
      validate(inner, expanded, depth + 1);
    }
  }
  if (node.type === "object") {
    const keys = new Set<string>();
    for (const property of node.children ?? []) {
      const key = property.children![0]!.value as string;
      if (keys.has(key)) throw new Error(`存在重复键 ${JSON.stringify(key)}, 无法明确比较`);
      keys.add(key);
      validate(property.children![1]!, expanded, depth + 1);
    }
  } else if (node.type === "array") {
    for (const child of node.children ?? []) validate(child, expanded, depth + 1);
  }
}

export function diffJSON(left: string, right: string, nested = false): { differences: JSONDifference[]; truncated: boolean } {
  function prepare(source: string, side: string) {
    try {
      const node = parseJSON(source);
      const expanded = nested ? new Map<Node, Node>() : undefined;
      validate(node, expanded);
      return { node, expanded };
    } catch (error) { throw new Error(`${side}: ${error instanceof Error ? error.message : String(error)}`); }
  }
  const before = prepare(left, "左侧 JSON");
  const after = prepare(right, "右侧 JSON");
  const differences: JSONDifference[] = [];
  let truncated = false;
  const literal = (node: Node, text: string) => text.slice(node.offset, node.offset + node.length);
  const childPath = (path: string, key: string) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(key)
    ? (path === "." ? "." : path + ".") + key
    : path + "[" + JSON.stringify(key) + "]";
  function compare(a: Node | undefined, b: Node | undefined, path: string, leftText: string, rightText: string) {
    if (truncated) return;
    // All subtrees, including embedded documents, have already been validated.
    if (a && b && a.length === b.length && literal(a, leftText) === literal(b, rightText)) return;
    const leftInner = a && before.expanded?.get(a);
    const rightInner = b && after.expanded?.get(b);
    if (leftInner) { leftText = a!.value as string; a = leftInner; }
    if (rightInner) { rightText = b!.value as string; b = rightInner; }
    if (a && b && a.type === b.type) {
      if (a.type === "object") {
        const leftMembers = members(a), rightMembers = members(b);
        for (const [key, value] of leftMembers) compare(value, rightMembers.get(key), childPath(path, key), leftText, rightText);
        for (const [key, value] of rightMembers) {
          if (!leftMembers.has(key)) compare(undefined, value, childPath(path, key), leftText, rightText);
        }
        return;
      }
      if (a.type === "array") {
        const l = a.children ?? [], r = b.children ?? [];
        for (let i = 0; i < Math.max(l.length, r.length); i++) compare(l[i], r[i], `${path}[${i}]`, leftText, rightText);
        return;
      }
      if (a.type === "number") {
        if (numericValue(literal(a, leftText)) === numericValue(literal(b, rightText))) return;
      } else if (a.value === b.value) return;
    }
    if (differences.length >= 1000) { truncated = true; return; }
    differences.push({
      kind: !a ? "added" : !b ? "removed" : "changed", path,
      left: a ? formatJSON(literal(a, leftText), false, nested) : undefined,
      right: b ? formatJSON(literal(b, rightText), false, nested) : undefined,
    });
  }
  compare(before.node, after.node, ".", left, right);
  return { differences, truncated };
}
