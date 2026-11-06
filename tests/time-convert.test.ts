import { expect, test } from "bun:test";
import { convertTime, formatBeijing } from "../src/tools/time/time-convert";

test("converts Beijing dates and Unix seconds independently of the host timezone", () => {
  expect(convertTime('1970.01.01 08:00:00').seconds).toBe('0');
  expect(convertTime('0').beijing).toBe('1970.01.01 08:00:00');
  const seconds = String(Date.parse('2026-11-06T22:48:30+08:00') / 1000);
  expect(convertTime('2026.11.06 22:48:30').seconds).toBe(seconds);
  expect(convertTime(seconds).beijing).toBe('2026.11.06 22:48:30');
  expect(convertTime('-1').beijing).toBe('1970.01.01 07:59:59');
});

test("retains milliseconds and recognizes their input unit", () => {
  const input = String(Date.parse('2026-11-06T22:48:30.123+08:00'));
  const result = convertTime(input);
  expect(result.source).toBe('milliseconds');
  expect(result.beijing).toBe('2026.11.06 22:48:30.123');
  expect(convertTime(result.beijing).milliseconds).toBe(input);
});

test("validates calendar dates, leap years and clock bounds", () => {
  expect(convertTime('2024.02.29 23:59:59').beijing).toBe('2024.02.29 23:59:59');
  for (const input of ['2026.02.29 12:00:00', '2026.04.31 00:00:00', '2026.13.01 00:00:00', '2026.01.00 00:00:00', '2026.01.01 24:00:00', '2026.01.01 00:60:00', '2026.01.01 00:00:60', '0000.01.01 00:00:00', 'hello', '12345678901']) {
    expect(() => convertTime(input)).toThrow();
  }
  expect(convertTime('0099.01.01 00:00:00').beijing).toBe('0099.01.01 00:00:00');
  expect(() => formatBeijing(NaN)).toThrow();
});
