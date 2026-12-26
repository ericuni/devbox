import { afterEach, expect, mock, spyOn, test } from "bun:test";
import * as jsonFormat from "../src/lib/json/json-format";
import { formatJSON } from "../src/lib/json/json-format";
import { createJSONSelectionResolver } from "../src/lib/json/json-path";

afterEach(() => mock.restore());

function createJSONPathResolver(source: string, output: string, nested: boolean) {
  const resolve = createJSONSelectionResolver(source, output, nested);
  return (offset: number) => resolve(offset)?.path;
}

test("defers parsing until the first selection and reuses both syntax trees", () => {
  const source = '{"a":1,"b":2}';
  const output = formatJSON(source);
  const parse = spyOn(jsonFormat, "parseJSON");
  const resolve = createJSONPathResolver(source, output, false);
  expect(parse).not.toHaveBeenCalled();
  expect(resolve(output.indexOf('"a"'))).toBe(".a");
  expect(parse).toHaveBeenCalledWith(source);
  expect(parse).toHaveBeenCalledWith(output);
  parse.mockClear();
  expect(resolve(output.indexOf('"b"'))).toBe(".b");
  expect(parse).not.toHaveBeenCalled();
});

test("reuses nested parses across fields and keeps caches local to each resolver", () => {
  const source = JSON.stringify({ outer: JSON.stringify({ inner: '{"a":1,"b":2}' }) });
  const output = formatJSON(source, false, true);
  const parse = spyOn(jsonFormat, "parseNestedJSON");
  const resolve = createJSONPathResolver(source, output, true);
  expect(parse).toHaveBeenCalledTimes(0);
  expect(resolve(output.indexOf('"a"'))).toBe(".outer | fromjson | .inner | fromjson | .a");
  expect(parse).toHaveBeenCalledTimes(2);
  expect(resolve(output.indexOf('"b"'))).toBe(".outer | fromjson | .inner | fromjson | .b");
  expect(parse).toHaveBeenCalledTimes(2);
  const other = createJSONPathResolver(source, output, true);
  expect(other(output.indexOf('"a"'))).toBe(".outer | fromjson | .inner | fromjson | .a");
  expect(parse).toHaveBeenCalledTimes(4);
});

test("resolves sorted fields and array elements through recursively encoded JSON", () => {
  const source = JSON.stringify({ z: 0, data: [{ lynx_data: JSON.stringify({
    room_id: "7712753769875786532", inner: JSON.stringify([{ "a.b": 42 }]),
  }) }] });
  const output = formatJSON(source, true, true);
  const resolve = createJSONPathResolver(source, output, true);
  expect(resolve(output.indexOf('"room_id"') + 2)).toBe(".data[0].lynx_data | fromjson | .room_id");
  expect(resolve(output.indexOf('"a.b"') + 2)).toBe('.data[0].lynx_data | fromjson | .inner | fromjson | .[0]["a.b"]');
  expect(resolve(output.indexOf("42"))).toBe('.data[0].lynx_data | fromjson | .inner | fromjson | .[0]["a.b"]');
  expect(resolve(output.indexOf('"lynx_data"'))).toBe(".data[0].lynx_data");
});

test("quotes special keys, preserves numeric literals, and does not expand when disabled", () => {
  const source = '{"":"{\\"id\\":1}","x\\\"y":9007199254740993,"0":false}';
  const output = formatJSON(source);
  const resolve = createJSONPathResolver(source, output, false);
  expect(resolve(output.indexOf('""'))).toBe('.[""]');
  expect(resolve(output.indexOf("9007199254740993"))).toBe('.["x\\\"y"]');
  expect(resolve(output.indexOf("false"))).toBe('.["0"]');
  expect(resolve(0)).toBe(".");
  expect(resolve(output.length + 1)).toBeUndefined();
});

test("does not emit an ambiguous path for duplicate keys", () => {
  const source = '{"a":1,"a":2}';
  const output = formatJSON(source);
  expect(createJSONPathResolver(source, output, false)(output.indexOf("1"))).toBeUndefined();
});


test("copies output values with decoded strings and exact numeric literals", () => {
  const source = '{"str":"a\\n\\"b","empty":"","id":7712753769875786532,"bool":false,"nil":null,"obj":{"ids":[9007199254740993]}}';
  const output = formatJSON(source);
  const resolve = createJSONSelectionResolver(source, output, false);
  const value = (key: string) => resolve(output.indexOf(JSON.stringify(key)))?.value();
  expect(value("str")).toBe('a\n"b');
  expect(value("empty")).toBe("");
  expect(value("id")).toBe("7712753769875786532");
  expect(value("bool")).toBe("false");
  expect(value("nil")).toBe("null");
  expect(value("obj")).toBe(formatJSON('{"ids":[9007199254740993]}'));
  expect(value("ids")).toBe(formatJSON('[9007199254740993]'));
  expect(resolve(output.length + 1)).toBeUndefined();
});

test("copies the displayed nested object rather than its encoded source string", () => {
  const source = JSON.stringify({ data: '{"id":9007199254740993}' });
  const output = formatJSON(source, false, true);
  const resolve = createJSONSelectionResolver(source, output, true);
  expect(resolve(output.indexOf('"data"'))?.value()).toBe(formatJSON('{"id":9007199254740993}'));
});
