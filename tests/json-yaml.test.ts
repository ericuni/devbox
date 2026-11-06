import { expect, test } from "bun:test";
import { jsonToYAML, yamlToJSON } from "../src/tools/yaml/json-yaml";
import { formatJSON } from "../src/tools/json/json-format";

test("round trips nested JSON, strings, empty containers and numeric key order", () => {
  const source = '{"z":[true,null,{},[],"yes","a\\nb"],"10":10,"2":2,"__proto__":"safe"}';
  const yaml = jsonToYAML(source);
  expect(yaml).toContain('"z":\n  - true');
  expect(yamlToJSON(yaml)).toBe(formatJSON(source));
});

test("preserves big integers and high precision decimal/exponent literals", () => {
  const source = '{"big":900719925474099312345,"decimal":1.234567890123456789,"exp":1e400}';
  expect(yamlToJSON(jsonToYAML(source))).toBe(formatJSON(source));
  expect(yamlToJSON('x: +.1234567890123456789\ny: 001\nz: 1.\nn: -.5\nh: 0xff')).toBe(formatJSON('{"x":0.1234567890123456789,"y":1,"z":1.0,"n":-0.5,"h":255}'));
});

test("parses YAML comments, block strings and aliases", () => {
  const result = yamlToJSON('base: &base\n  name: devbox # comment\ncopy: *base\ntext: |\n  hello\n  world\n');
  expect(JSON.parse(result)).toEqual({ base: { name: "devbox" }, copy: { name: "devbox" }, text: "hello\nworld\n" });
});

test("rejects input that cannot be represented as JSON without loss", () => {
  for (const yaml of ['a: [', 'a: 1\na: 2', '1: value', '? [a, b]\n: value', 'a: &a [*a]', 'x: *missing', 'x: .nan', 'x: .inf', '---\na: 1\n---\na: 2', 'x: !custom value']) {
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
