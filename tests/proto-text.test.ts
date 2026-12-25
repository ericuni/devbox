import { expect, test } from "bun:test";
import { protoToJSON } from "../src/lib/json/proto-text";
import { formatJSON } from "../src/lib/json/json-format";

test("converts compact Go messages, preserving field order, unknown tags and numeric literals", () => {
  const source = String.raw`user:<id:3853832839514685587 auth:true 25:123 > header:<display_name:"\347\225\252\350\214\204\345\205\215\350\264\271\345\260\217\350\257\264" 520:"507150490" > debug:false 19:"P1"`;
  expect(protoToJSON(source)).toBe('{"user":{"id":3853832839514685587,"auth":true,"25":123},"header":{"display_name":"番茄免费小说","520":"507150490"},"debug":false,"19":"P1"}');
});

test("decodes each escape layer once, leaving nested JSON optional", () => {
  const source = String.raw`params:"{\"definition\":\"\350\223\235\345\205\211\",\"log_extra\":\"{\\\"pid\\\":3853832839514685587}\",\"play_mode\":\"[normal]\"}"`;
  const json = protoToJSON(source);
  expect(typeof JSON.parse(json).params).toBe("string");
  const expanded = formatJSON(json, false, true);
  expect(expanded).toContain('"pid": 3853832839514685587');
  expect(expanded).toContain('"definition": "蓝光"');
  expect(expanded).toContain('"play_mode": "[normal]"');
});

test("groups repeated values, including messages and explicit lists", () => {
  expect(protoToJSON('{a {x:READY} b:[] a:<x:DONE>; c:[1] d:1 d:[2,3] # comment\n}'))
    .toBe('{"a":[{"x":"READY"},{"x":"DONE"}],"b":[],"c":[1],"d":[1,2,3]}');
  expect(protoToJSON("<__proto__:1 constructor:2>")).toBe('{"__proto__":1,"constructor":2}');
});

test("supports adjacent strings, escaped bytes, Unicode and numeric forms", () => {
  expect(JSON.parse(protoToJSON(String.raw`s:'\xe8' "\223\235\u5149\U0001F600\n\\\"" empty:""`)))
    .toEqual({ s: '蓝光😀\n\\"', empty: "" });
  expect(protoToJSON("n:[-0.12345678901234567890,1e+3,-.5,1.f,077,-0xff,0xffffffffffffffff]"))
    .toBe('{"n":[-0.12345678901234567890,1e+3,-0.5,1.0,63,-255,18446744073709551615]}');
});

test("rejects broken messages and invalid escapes with a position", () => {
  for (const text of ["a:<x:1", "a {x:1>", "x:", "a:1bad", "a:[1 2]", "a 1", "a:'", "a:'\\q'", "a:'\\400'", "a:'\\xff'", "{} x:1"]) {
    expect(() => protoToJSON(text)).toThrow(/Proto 无效, 位置 \d+/);
  }
  expect(() => protoToJSON("a:{".repeat(257) + "}".repeat(257))).toThrow("超过 256 层");
});
