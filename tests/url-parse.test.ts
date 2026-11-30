import { describe, expect, test } from "bun:test";
import { formatParameter, parametersJSON, parseURL } from "../src/tools/url/url-parse";

describe("URL parser", () => {
  test("custom schemes decode JSON once and preserve large IDs and nested JSON", () => {
    const json = '{"room_id":7713868970721692431,"recommend_info":"{\\"short_series_id\\":0}"}';
    const parsed = parseURL(`sslocal://webcast_room?room_id=7713868970721692431&ecom_live_params=${encodeURIComponent(json)}`);
    expect(parsed.parts[0]!.value).toBe("sslocal");
    expect(parsed.parts[3]!.value).toBe("webcast_room");
    expect(parsed.parameters[0]!.value).toBe("7713868970721692431");
    expect(parsed.parameters[1]!.value).toBe(json);
    expect(formatParameter(json, true)).toContain('"room_id": 7713868970721692431');
    expect(formatParameter(json, true)).toContain('"recommend_info": {');
    expect(parametersJSON(parsed.parameters, true)).toContain('"room_id": 7713868970721692431');
    expect(JSON.parse(parametersJSON(parsed.parameters)).ecom_live_params).toBe(json);
  });
  test("duplicates, empty values, equals signs and prototype-like names survive export", () => {
    const parsed = parseURL("https://example.com/?x=1&x=2&empty&=value&__proto__=safe&eq=a=b");
    expect(parsed.parameters).toHaveLength(6);
    const result = JSON.parse(parametersJSON(parsed.parameters));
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
