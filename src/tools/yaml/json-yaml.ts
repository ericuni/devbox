import type { Node as JSONNode } from "jsonc-parser";
import { isAlias, isMap, isScalar, isSeq, parseDocument } from "yaml";
import { formatJSON, parseJSON } from "../../lib/json/json-format";

export type ConversionDirection = "json-yaml" | "yaml-json";

export function jsonToYAML(source: string): string {
  const root = parseJSON(source);
  function render(node: JSONNode, depth: number): string {
    if (depth > 256) throw new Error("JSON 嵌套超过 256 层");
    const children = node.children ?? [];
    const object = node.type === "object";
    if (!object && node.type !== "array") return source.slice(node.offset, node.offset + node.length);
    if (!children.length) return object ? "{}" : "[]";
    const keys = new Set<string>();
    return children.map((child) => {
      const key = object ? child.children![0]! : undefined;
      const value = object ? child.children![1]! : child;
      if (key && keys.has(key.value as string)) throw new Error("JSON 存在重复键, 无法转换为 YAML");
      if (key) keys.add(key.value as string);
      const prefix = key ? source.slice(key.offset, key.offset + key.length) + ":" : "-";
      const block = (value.type === "object" || value.type === "array") && value.children!.length > 0;
      const rendered = render(value, depth + 1);
      return prefix + (block ? "\n" + rendered.split("\n").map(line => "  " + line).join("\n") : " " + rendered);
    }).join("\n");
  }
  return render(root, 0) + "\n";
}

export function yamlToJSON(source: string): string {
  const doc = parseDocument(source, { intAsBigInt: true, version: "1.2", schema: "core", uniqueKeys: true });
  const problem = doc.errors[0] ?? doc.warnings[0];
  if (problem) throw new Error(problem.message);
  if (doc.directives?.yaml.version !== "1.2") throw new Error("仅支持 YAML 1.2");
  const active = new Set<unknown>();
  let count = 0;
  function render(node: unknown, depth: number): string {
    if (depth > 256 || ++count > 100000) throw new Error("YAML 嵌套或别名展开超过限制");
    if (node == null) return "null";
    if (active.has(node)) throw new Error("循环 YAML 别名无法转换为 JSON");
    active.add(node);
    try {
      if (isAlias(node)) {
        const resolved = node.resolve(doc);
        if (!resolved) throw new Error(`未定义的 YAML 别名: ${node.source}`);
        return render(resolved, depth + 1);
      }
      if (isMap(node)) {
        const keys = new Set<string>();
        return "{" + node.items.map(({ key, value }) => {
          if (!isScalar(key)) throw new Error("YAML 键必须是字符串或数字");
          let name: string;
          if (typeof key.value === "string") name = key.value;
          else if (typeof key.value === "bigint" || typeof key.value === "number") {
            // Keep the original digits, including leading zeros and high precision decimals.
            name = key.source ?? String(key.value);
            if (/^[+-]?\.(inf|nan)$/i.test(name)) throw new Error("NaN 和 Infinity 无法转换为 JSON");
          } else throw new Error("YAML 键必须是字符串或数字");
          if (keys.has(name)) throw new Error(`转换为 JSON 后存在重复键 ${JSON.stringify(name)}`);
          keys.add(name);
          return JSON.stringify(name) + ":" + render(value, depth + 1);
        }).join(",") + "}";
      }
      if (isSeq(node)) return "[" + node.items.map(value => render(value, depth + 1)).join(",") + "]";
      if (isScalar(node)) {
        if (typeof node.value === "bigint") return node.source === "-0" ? "-0" : node.value.toString();
        if (typeof node.value === "number") {
          // Preserve decimal source digits rather than the rounded JS number value.
          let literal = node.source ?? String(node.value);
          if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(literal)) {
            literal = literal.replace(/^\+/, "").replace(/^(-?)\./, "$10.")
              .replace(/\.(?=[eE]|$)/, ".0").replace(/^(-?)0+(?=\d)/, "$1");
            return literal;
          }
          throw new Error("NaN 和 Infinity 无法转换为 JSON");
        }
        if (node.value === null || typeof node.value === "string" || typeof node.value === "boolean") return JSON.stringify(node.value);
      }
      throw new Error("此 YAML 类型无法转换为 JSON");
    } finally { active.delete(node); }
  }
  return formatJSON(render(doc.contents, 0));
}

export function convertJSONYAML(source: string, direction: ConversionDirection): string {
  return direction === "json-yaml" ? jsonToYAML(source) : yamlToJSON(source);
}
