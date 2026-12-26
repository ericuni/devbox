const BEIJING_OFFSET = 8 * 60 * 60 * 1000;
const pad = (value: number, width = 2) => String(value).padStart(width, "0");

export function formatBeijing(milliseconds: number): string {
  const date = new Date(milliseconds + BEIJING_OFFSET);
  const year = date.getUTCFullYear();
  if (!Number.isFinite(date.getTime()) || year < 1 || year > 9999) throw new Error("时间超出支持范围 (0001–9999 年).");
  const fraction = date.getUTCMilliseconds();
  return `${pad(year, 4)}.${pad(date.getUTCMonth() + 1)}.${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}${fraction ? `.${pad(fraction, 3)}` : ""}`;
}

export function convertTime(input: string): { beijing: string; seconds: string; milliseconds: string; source: "date" | "seconds" | "milliseconds" } {
  const text = input.trim();
  let milliseconds: number;
  let source: "date" | "seconds" | "milliseconds";
  if (/^-?\d+$/.test(text)) {
    const digits = text.replace(/^-/, "").length;
    if (digits > 10 && digits !== 13) throw new Error("时间戳请输入最多 10 位的秒值, 或 13 位的毫秒值.");
    source = digits === 13 ? "milliseconds" : "seconds";
    milliseconds = Number(text) * (source === "seconds" ? 1000 : 1);
  } else {
    const match = /^(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2}):(\d{2})(?:\.(\d{3}))?$/.exec(text);
    if (!match) throw new Error("请输入北京时间 YYYY.MM.DD HH:mm:ss 或整数时间戳.");
    const [year, month, day, hour, minute, second, fraction] = match.slice(1).map(value => Number(value ?? 0)) as [number, number, number, number, number, number, number];
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    date.setUTCHours(hour, minute, second, fraction);
    if (year < 1 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || date.getUTCHours() !== hour || date.getUTCMinutes() !== minute || date.getUTCSeconds() !== second) throw new Error("日期或时间无效, 请检查年月日和时分秒.");
    milliseconds = date.getTime() - BEIJING_OFFSET;
    source = "date";
  }
  return { beijing: formatBeijing(milliseconds), seconds: String(milliseconds / 1000), milliseconds: String(milliseconds), source };
}
