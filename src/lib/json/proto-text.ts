const escapes: Record<string, string> = {
  a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v",
  "\\": "\\", "'": "'", '"': '"', "?": "?",
};
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

// Build JSON fragments directly so decimal literals never pass through Number.
export function protoToJSON(source: string): string {
  let pos = 0;
  function fail(reason: string): never {
    throw new Error("Proto 无效, 位置 " + (pos + 1) + ": " + reason);
  }
  function match(pattern: RegExp) {
    pattern.lastIndex = pos;
    const token = pattern.exec(source)?.[0];
    if (token) pos += token.length;
    return token;
  }
  function skip() {
    match(/(?:\s|#[^\n]*)+/y);
  }
  function take(char: string) {
    if (source[pos] !== char) return false;
    pos++;
    skip();
    return true;
  }

  function quoted() {
    let text = "";
    const bytes: number[] = [];
    function flush() {
      if (!bytes.length) return;
      try {
        text += decoder.decode(Uint8Array.from(bytes));
      } catch {
        fail("转义字节不是有效的 UTF-8");
      }
      bytes.length = 0;
    }
    do {
      const quote = source[pos++]!;
      const plain = quote === '"' ? /[^"\\\r\n]+/y : /[^'\\\r\n]+/y;
      while (source[pos] !== quote) {
        if (source[pos] !== "\\") {
          flush();
          text += match(plain) ?? fail("字符串未闭合");
          continue;
        }
        pos++;
        const byte = match(/[0-7]{1,3}|[xX][0-9a-fA-F]{1,2}/y);
        if (byte) {
          const value = /^[xX]/.test(byte) ? parseInt(byte.slice(1), 16) : parseInt(byte, 8);
          if (value > 255) fail("八进制转义超出字节范围");
          bytes.push(value);
          continue;
        }
        flush();
        const unicode = match(/u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}/y);
        if (unicode) {
          const code = parseInt(unicode.slice(1), 16);
          if (code > 0x10ffff) fail("Unicode 码点超出范围");
          text += String.fromCodePoint(code);
        } else {
          const char = escapes[source[pos]!];
          if (char === undefined) fail("无效的转义字符");
          text += char;
          pos++;
        }
      }
      pos++;
      skip();
    } while (source[pos] === '"' || source[pos] === "'");
    flush();
    return JSON.stringify(text);
  }

  function value(depth: number): string {
    if (depth > 256) fail("嵌套超过 256 层");
    if (take("<")) return message(">", depth);
    if (take("{")) return message("}", depth);
    if (source[pos] === '"' || source[pos] === "'") return quoted();
    const token = match(/[^\s,;#<>{}\[\]:'"]+/y) ?? fail("缺少字段值");
    skip();
    if (token === "true" || token === "false") return token;
    if (/^[A-Za-z_]\w*$/.test(token) || token === "-inf") return JSON.stringify(token);
    if (/^-?0(?:[xX][\da-fA-F]+|[0-7]+)$/.test(token)) {
      const unsigned = token.replace(/^-/, "").replace(/^0(?=\d)/, "0o");
      return (token.startsWith("-") ? "-" : "") + BigInt(unsigned).toString();
    }
    if (/^-?(?:(?:0|[1-9]\d*)(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?[fF]?$/.test(token)) {
      return token.replace(/[fF]$/, "").replace(/^-?(?=\.)/, "$&0").replace(/\.(?=[eE]|$)/, ".0");
    }
    return fail("无效的字段值");
  }

  function message(end: string, depth: number): string {
    const fields = new Map<string, { values: string[]; list: boolean }>();
    while (pos < source.length && source[pos] !== end) {
      const key = match(/[A-Za-z_]\w*|\d+/y) ?? fail("需要字段名");
      skip();
      if (!take(":") && source[pos] !== "<" && source[pos] !== "{") fail("缺少冒号");
      const field = fields.get(key) ?? { values: [], list: false };
      if (take("[")) {
        field.list = true;
        if (!take("]")) {
          do {
            field.values.push(value(depth + 1));
          } while (take(","));
          if (!take("]")) fail("缺少 ]");
        }
      } else {
        field.values.push(value(depth + 1));
      }
      fields.set(key, field);
      if (!take(",")) take(";");
    }
    if (end && !take(end)) fail("缺少 " + end);
    const entries = Array.from(fields, ([key, { values, list }]) => {
      const json = list || values.length > 1 ? "[" + values.join(",") + "]" : values[0];
      return JSON.stringify(key) + ":" + json;
    });
    return "{" + entries.join(",") + "}";
  }

  skip();
  const end = take("{") ? "}" : take("<") ? ">" : "";
  const result = message(end, 0);
  if (pos < source.length) fail("消息后有多余内容");
  return result;
}
