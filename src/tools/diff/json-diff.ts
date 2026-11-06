import type { Node } from "jsonc-parser";
import { formatJSON, parseJSON } from "../../lib/json/json-format";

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

function validateKeys(node: Node) {
  if (node.type === "object") {
    const keys = new Set<string>();
    for (const property of node.children ?? []) {
      const key = property.children![0]!.value as string;
      if (keys.has(key)) throw new Error(`存在重复键 ${JSON.stringify(key)}, 无法明确比较`);
      keys.add(key);
      validateKeys(property.children![1]!);
    }
  } else if (node.type === "array") {
    for (const child of node.children ?? []) validateKeys(child);
  }
}

export function diffJSON(left: string, right: string, nested = false): { differences: JSONDifference[]; truncated: boolean } {
  function prepare(source: string, side: string) {
    try {
      const text = formatJSON(source, false, nested);
      const node = parseJSON(text);
      validateKeys(node);
      return { text, node };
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
  function compare(a: Node | undefined, b: Node | undefined, path: string) {
    if (truncated) return;
    if (a && b && a.type === b.type) {
      if (a.type === "object") {
        const leftMembers = members(a), rightMembers = members(b);
        for (const [key, value] of leftMembers) compare(value, rightMembers.get(key), childPath(path, key));
        for (const [key, value] of rightMembers) {
          if (!leftMembers.has(key)) compare(undefined, value, childPath(path, key));
        }
        return;
      }
      if (a.type === "array") {
        const l = a.children ?? [], r = b.children ?? [];
        for (let i = 0; i < Math.max(l.length, r.length); i++) compare(l[i], r[i], `${path}[${i}]`);
        return;
      }
      if (a.type === "number") {
        if (numericValue(literal(a, before.text)) === numericValue(literal(b, after.text))) return;
      } else if (a.value === b.value) return;
    }
    if (differences.length >= 1000) { truncated = true; return; }
    differences.push({
      kind: !a ? "added" : !b ? "removed" : "changed", path,
      left: a ? formatJSON(literal(a, before.text)) : undefined,
      right: b ? formatJSON(literal(b, after.text)) : undefined,
    });
  }
  compare(before.node, after.node, ".");
  return { differences, truncated };
}
