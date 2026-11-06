import { diffChars } from "diff";

export interface DiffPart { text: string; kind?: "removed" | "added" }
export function diffParts(left: string | undefined, right: string | undefined): { left: DiffPart[]; right: DiffPart[] } {
  if (left === undefined) return { left: [{ text: "(不存在)" }], right: [{ text: right ?? "", kind: "added" }] };
  if (right === undefined) return { left: [{ text: left, kind: "removed" }], right: [{ text: "(不存在)" }] };
  const changes = diffChars(left, right, { timeout: 20, maxEditLength: 2000 });
  if (!changes) return { left: [{ text: left, kind: "removed" }], right: [{ text: right, kind: "added" }] };
  return {
    left: changes.filter(part => !part.added).map(part => ({ text: part.value, kind: part.removed ? "removed" : undefined })),
    right: changes.filter(part => !part.removed).map(part => ({ text: part.value, kind: part.added ? "added" : undefined })),
  };
}

export interface URLDifference { name: string; left?: string; right?: string }
export function urlDifferences(left: string | undefined, right: string | undefined): URLDifference[] | undefined {
  function parse(value: string | undefined) {
    if (!value?.startsWith('"')) return undefined;
    try {
      const text: unknown = JSON.parse(value);
      if (typeof text !== "string" || !/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return undefined;
      return new URL(text);
    } catch { return undefined; }
  }
  const a = parse(left), b = parse(right);
  if (!a || !b) return undefined;
  const rows: URLDifference[] = [
    { name: "protocol", left: a.protocol, right: b.protocol },
    { name: "host", left: a.host, right: b.host },
    { name: "path", left: a.pathname, right: b.pathname },
    { name: "hash", left: a.hash, right: b.hash },
  ];
  if (a.username || b.username || a.password || b.password) {
    rows.push({ name: "username", left: a.username, right: b.username }, { name: "password", left: a.password, right: b.password });
  }
  for (const key of new Set([...a.searchParams.keys(), ...b.searchParams.keys()])) {
    const values = (url: URL) => url.searchParams.has(key) ? JSON.stringify(url.searchParams.getAll(key)) : undefined;
    rows.push({ name: `query[${JSON.stringify(key)}]`, left: values(a), right: values(b) });
  }
  return rows.filter(row => Boolean(row.left || row.right));
}
