// Utilidades de zona horaria sin dependencias (Argentina no tiene horario de verano, pero se resuelve genérico)

export function offsetMinutes(date: Date, tz: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" })
    .formatToParts(date)
    .find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = name.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  if (!m) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (parseInt(m[2], 10) * 60 + parseInt(m[3] ?? "0", 10));
}

export function localParts(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    year: +get("year"), month: +get("month"), day: +get("day"),
    hour: +get("hour"), minute: +get("minute"), weekday: get("weekday"),
    ymd: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

/** Convierte fecha/hora local de la zona a Date (UTC) */
export function zonedTime(year: number, month: number, day: number, hour: number, minute: number, tz: string): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const off = offsetMinutes(guess, tz);
  return new Date(guess.getTime() - off * 60_000);
}

function hm(s: string) {
  const [h, m] = s.split(":").map((x) => parseInt(x, 10));
  return { h: h || 0, m: m || 0 };
}

export function inWindow(date: Date, tz: string, start: string, end: string): boolean {
  const p = localParts(date, tz);
  const cur = p.hour * 60 + p.minute;
  const a = hm(start), b = hm(end);
  return cur >= a.h * 60 + a.m && cur < b.h * 60 + b.m;
}

/** Próximo inicio de ventana de envío posterior a "date" */
export function nextWindowStart(date: Date, tz: string, start: string): Date {
  const p = localParts(date, tz);
  const s = hm(start);
  let candidate = zonedTime(p.year, p.month, p.day, s.h, s.m, tz);
  if (candidate.getTime() <= date.getTime()) {
    const tomorrow = new Date(date.getTime() + 24 * 3600_000);
    const q = localParts(tomorrow, tz);
    candidate = zonedTime(q.year, q.month, q.day, s.h, s.m, tz);
  }
  return candidate;
}

/** Inicio del día local (00:00) como Date UTC */
export function startOfLocalDay(date: Date, tz: string): Date {
  const p = localParts(date, tz);
  return zonedTime(p.year, p.month, p.day, 0, 0, tz);
}

export function fmtLocal(date: Date | string | null | undefined, tz = "America/Argentina/Buenos_Aires") {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  const p = localParts(d, tz);
  const dd = (v: number) => String(v).padStart(2, "0");
  return `${dd(p.day)}/${dd(p.month)}/${String(p.year).slice(2)} ${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}
