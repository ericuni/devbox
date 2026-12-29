import { expect, test } from "bun:test";
import { jsonToYAML, yamlToJSON } from "../src/lib/json/json-yaml";
import { formatJSON } from "../src/lib/json/json-format";

test("round trips nested JSON, strings, empty containers and numeric key order", () => {
  const source = '{"z":[true,null,{},[],"yes","a\\nb"],"10":10,"2":2,"__proto__":"safe"}';
  const yaml = jsonToYAML(source);
  expect(yaml).toContain('"z":\n  - true');
  expect(formatJSON(yamlToJSON(yaml))).toBe(formatJSON(source));
});

test("preserves big integers and high precision decimal/exponent literals", () => {
  const source = '{"big":900719925474099312345,"decimal":1.234567890123456789,"exp":1e400}';
  expect(formatJSON(yamlToJSON(jsonToYAML(source)))).toBe(formatJSON(source));
  expect(formatJSON(yamlToJSON('x: +.1234567890123456789\ny: 001\nz: 1.\nn: -.5\nh: 0xff'))).toBe(formatJSON('{"x":0.1234567890123456789,"y":1,"z":1.0,"n":-0.5,"h":255}'));
});

test("converts numeric YAML keys to strings without changing numeric values", () => {
  const yaml = `live:
  uid_to_douyin_uids: # UID mapping
    123456:
      - 12345
    1043913323592756:
      - 3709073850378732`;
  expect(formatJSON(yamlToJSON(yaml))).toBe(formatJSON('{"live":{"uid_to_douyin_uids":{"123456":[12345],"1043913323592756":[3709073850378732]}}}'));
  expect(formatJSON(yamlToJSON('900719925474099312345: 1\n001: 2\n1.234567890123456789: 3')))
    .toBe(formatJSON('{"900719925474099312345":1,"001":2,"1.234567890123456789":3}'));
});

test("checks for duplicate converted keys within each mapping", () => {
  expect(() => yamlToJSON('nested:\n  123: a\n  "123": b')).toThrow('重复键 "123"');
  expect(formatJSON(yamlToJSON('"123": {123: 1}'))).toBe(formatJSON('{"123":{"123":1}}'));
});

test("parses YAML comments, block strings and aliases", () => {
  const result = yamlToJSON('base: &base\n  name: devbox # comment\ncopy: *base\ntext: |\n  hello\n  world\n');
  expect(JSON.parse(result)).toEqual({ base: { name: "devbox" }, copy: { name: "devbox" }, text: "hello\nworld\n" });
});

test("rejects input that cannot be represented as JSON without loss", () => {
  for (const yaml of ['a: [', 'a: 1\na: 2', 'true: value', 'null: value', '.inf: value', '.nan: value', '? {a: b}\n: value', '? [a, b]\n: value', 'a: &a [*a]', 'x: *missing', 'x: .nan', 'x: .inf', '---\na: 1\n---\na: 2', 'x: !custom value']) {
    expect(() => yamlToJSON(yaml)).toThrow();
  }
  expect(() => jsonToYAML('{"a":1,"a":2}')).toThrow("重复键");
  expect(() => jsonToYAML('{"a":1,}')).toThrow();
});

test("rejects deeply nested YAML without leaking a stack overflow RangeError", () => {
  const source = "[".repeat(20000) + "1" + "]".repeat(20000);
  let caught: unknown;
  try {
    yamlToJSON(source);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(Error);
  expect(caught).not.toBeInstanceOf(RangeError);
});

for (const source of ['null', 'false', '"hello"', '[]', '{}', '123', '-0']) {
  test(`round trips scalar or empty collection ${source}`, () => expect(yamlToJSON(jsonToYAML(source))).toBe(source));
}
