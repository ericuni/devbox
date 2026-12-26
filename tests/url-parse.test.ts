import { describe, expect, test } from "bun:test";
import { formatParameters, parseURL } from "../src/tools/url/url-parse";

describe("URL parser", () => {
  test("custom schemes decode JSON once and preserve large IDs and nested JSON", () => {
    const json = '{"room_id":7713868970721692431,"recommend_info":"{\\"short_series_id\\":0}"}';
    const parsed = parseURL(`sslocal://webcast_room?room_id=7713868970721692431&ecom_live_params=${encodeURIComponent(json)}`);
    expect(parsed.parts[0]!.value).toBe("sslocal");
    expect(parsed.parts[3]!.value).toBe("webcast_room");
    expect(parsed.parameters[0]!.value).toBe("7713868970721692431");
    expect(parsed.parameters[1]!.value).toBe(json);
    const { rows, json: output } = formatParameters(parsed.parameters, true);
    expect(rows[1]!.display).toContain('"room_id": 7713868970721692431');
    expect(rows[1]!.display).toContain('"recommend_info": {');
    expect(output).toContain('"room_id": 7713868970721692431');
    expect(JSON.parse(formatParameters(parsed.parameters).json).ecom_live_params).toBe(json);
  });
  test("preserves raw parameter rows and groups duplicate keys in first-seen order", () => {
    const { rows, json } = formatParameters([
      { name: "10", value: '{"n":1}' },
      { name: "2", value: "true" },
      { name: "10", value: "[broken" },
    ], true);
    expect(rows).toEqual([
      { name: "10", value: '{"n":1}', display: '{\n  "n": 1\n}' },
      { name: "2", value: "true", display: "true" },
      { name: "10", value: "[broken", display: "[broken" },
    ]);
    expect(json).toBe(`{
  "10": [
    {
      "n": 1
    },
    "[broken"
  ],
  "2": "true"
}`);
  });
  test("duplicates, empty values, equals signs and prototype-like names survive export", () => {
    const parsed = parseURL("https://example.com/?x=1&x=2&empty&=value&__proto__=safe&eq=a=b");
    expect(parsed.parameters).toHaveLength(6);
    const result = JSON.parse(formatParameters(parsed.parameters).json);
    expect(result.x).toEqual(["1", "2"]);
    expect(result.empty).toBe("");
    expect(result[""]).toBe("value");
    expect(result.__proto__).toBe("safe");
    expect(result.eq).toBe("a=b");
  });
  test("plus applies only to query and decoding is not recursive", () => {
    const source = "https://example.com/a+b?q=a+b%2Bc&once=%2526#c+d";
    expect(parseURL(source).parameters.map(p => p.value)).toEqual(["a b+c", "%26"]);
    expect(parseURL(source, false).parameters[0]!.value).toBe("a+b+c");
    expect(parseURL(source).parts.at(-1)!.value).toBe("c+d");
  });
  test("defaults, authentication, IPv6, malformed encoding and invalid URLs", () => {
    expect(parseURL("example.com/path").parts[0]!.value).toBe("https");
    expect(parseURL("//example.com").parts[4]!.value).toBe("默认 443");
    const parsed = parseURL("http://user:p%40ss@[::1]:8080/%E4%B8%AD?q=%ZZ");
    expect(parsed.parts.map(p => p.value)).toEqual(["http", "user", "p@ss", "[::1]", "8080", "/中", ""]);
    expect(parsed.malformed).toBe(true);
    expect(parsed.parameters[0]!.value).toBe("%ZZ");
    expect(() => parseURL("https://[")).toThrow("URL 无效");
  });
});
