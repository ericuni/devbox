import { formatJSON, formatJSONNode, parseNestedJSON } from "../../lib/json/json-format";

export interface URLParameter { name: string; value: string }

export function parseURL(source: string, plusAsSpace = true) {
  let input = source.trim();
  if (!input) throw new Error("请输入 URL");
  if (input.startsWith("//")) input = `https:${input}`;
  else if (!/^[a-z][a-z\d+.-]*:/i.test(input)) input = `https://${input}`;
  let url: URL;
  try { url = new URL(input); } catch { throw new Error("URL 无效, 请检查协议和主机地址"); }
  let malformed = false;
  function decode(value: string, query = false) {
    const text = query && plusAsSpace ? value.replace(/\+/g, " ") : value;
    try { return decodeURIComponent(text); } catch { malformed = true; return text; }
  }
  const parts: URLParameter[] = [
    { name: "协议", value: url.protocol.slice(0, -1) },
    { name: "用户名", value: decode(url.username) },
    { name: "密码", value: decode(url.password) },
    { name: "主机", value: url.hostname },
    { name: "端口", value: url.port || ({ "https:": "默认 443", "http:": "默认 80" }[url.protocol] ?? "") },
    { name: "路径", value: decode(url.pathname) },
    { name: "片段", value: decode(url.hash.slice(1)) },
  ];
  const parameters = url.search.slice(1).split("&").filter(Boolean).map(part => {
    const index = part.indexOf("=");
    return {
      name: decode(index < 0 ? part : part.slice(0, index), true),
      value: decode(index < 0 ? "" : part.slice(index + 1), true),
    };
  });
  return { parts, parameters, malformed };
}

export function formatParameters(parameters: URLParameter[], nested = false) {
  const entries = new Map<string, string[]>();
  const rows = [];
  for (const { name, value } of parameters) {
    const node = parseNestedJSON(value);
    const display = node ? formatJSONNode(node, value, false, nested) : value;
    rows.push({ name, value, display });

    const values = entries.get(name) ?? [];
    values.push(nested && node ? display : JSON.stringify(value));
    entries.set(name, values);
  }
  const json = formatJSON(`{${[...entries].map(([name, values]) =>
    `${JSON.stringify(name)}:${values.length === 1 ? values[0] : `[${values.join(",")}]`}`,
  ).join(",")}}`);
  return { rows, json };
}
