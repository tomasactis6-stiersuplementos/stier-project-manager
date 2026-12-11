import { localParts, zonedTime } from "./time";

export type Gran = "dia" | "semana" | "mes";
export const GRAN_SQL: Record<Gran, string> = { dia: "day", semana: "week", mes: "month" };
export const GRAN_LABEL: Record<Gran, string> = { dia: "Día", semana: "Semana", mes: "Mes" };
export const GRAN_POR: Record<Gran, string> = { dia: "por día", semana: "por semana", mes: "por mes" };

export const PRESETS: { k: string; t: string; grupo: number }[] = [
  { k: "hoy", t: "Hoy", grupo: 0 },
  { k: "ayer", t: "Ayer", grupo: 0 },
  { k: "7d", t: "Últimos 7 días", grupo: 1 },
  { k: "30d", t: "Últimos 30 días", grupo: 1 },
  { k: "90d", t: "Últimos 90 días", grupo: 1 },
  { k: "este-mes", t: "Este mes", grupo: 2 },
  { k: "mes-pasado", t: "Mes pasado", grupo: 2 },
  { k: "este-trimestre", t: "Este trimestre", grupo: 3 },
  { k: "trimestre-pasado", t: "Trimestre pasado", grupo: 3 },
  { k: "este-semestre", t: "Este semestre", grupo: 3 },
  { k: "semestre-pasado", t: "Semestre pasado", grupo: 3 },
  { k: "este-anio", t: "Este año", grupo: 4 },
  { k: "anio-pasado", t: "Año pasado", grupo: 4 },
];

const DAY = 86400_000;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_L = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_L = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export type Periodo = {
  preset: string; titulo: string; rango: string; gran: Gran;
  from: Date; to: Date; prevFrom: Date; prevTo: Date; prevRango: string;
  desde: string; hasta: string;
};

const ymd = (d: Date, tz: string) => localParts(d, tz).ymd;
function corto(d: Date, tz: string, conAnio = false) {
  const p = localParts(d, tz);
  return `${p.day} ${MESES[p.month - 1]}${conAnio ? ` ${String(p.year).slice(2)}` : ""}`;
}
export function rangoTexto(from: Date, to: Date, tz: string) {
  const a = localParts(from, tz), b = localParts(new Date(to.getTime() - 1), tz);
  const otroAnio = a.year !== b.year || a.year !== localParts(new Date(), tz).year;
  if (a.ymd === b.ymd) return corto(from, tz, otroAnio);
  return `${corto(from, tz, otroAnio)} – ${corto(new Date(to.getTime() - 1), tz, otroAnio)}`;
}

export function resolvePeriodo(q: { p?: string; desde?: string; hasta?: string; g?: string }, tz: string, now = new Date()): Periodo {
  const t = localParts(now, tz);
  const d = (y: number, m: number, day: number) => zonedTime(y, m, day, 0, 0, tz);
  const hoy0 = d(t.year, t.month, t.day), manana0 = d(t.year, t.month, t.day + 1);
  let preset = q.p || "30d";
  let from: Date, to: Date, prevFrom: Date, prevTo: Date;
  const ultimos = (n: number) => { from = d(t.year, t.month, t.day - n + 1); to = manana0; prevFrom = d(t.year, t.month, t.day - 2 * n + 1); prevTo = from; };
  const enCurso = (y: number, m: number, mesesAtras: number) => {
    from = d(y, m, 1); to = manana0;
    prevFrom = d(y, m - mesesAtras, 1); prevTo = new Date(prevFrom.getTime() + (to.getTime() - from.getTime()));
  };
  const cerrado = (y: number, m: number, meses: number) => { from = d(y, m, 1); to = d(y, m + meses, 1); prevFrom = d(y, m - meses, 1); prevTo = from; };
  const q0 = Math.floor((t.month - 1) / 3) * 3 + 1;
  const s0 = t.month <= 6 ? 1 : 7;

  switch (preset) {
    case "hoy": from = hoy0; to = manana0; prevFrom = d(t.year, t.month, t.day - 1); prevTo = hoy0; break;
    case "ayer": from = d(t.year, t.month, t.day - 1); to = hoy0; prevFrom = d(t.year, t.month, t.day - 2); prevTo = from; break;
    case "7d": ultimos(7); break;
    case "90d": ultimos(90); break;
    case "este-mes": enCurso(t.year, t.month, 1); break;
    case "mes-pasado": cerrado(t.year, t.month - 1, 1); break;
    case "este-trimestre": enCurso(t.year, q0, 3); break;
    case "trimestre-pasado": cerrado(t.year, q0 - 3, 3); break;
    case "este-semestre": enCurso(t.year, s0, 6); break;
    case "semestre-pasado": cerrado(t.year, s0 - 6, 6); break;
    case "este-anio": enCurso(t.year, 1, 12); break;
    case "anio-pasado": cerrado(t.year - 1, 1, 12); break;
    case "personalizado": {
      const pa = (s?: string) => { const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? [+m[1], +m[2], +m[3]] : null; };
      const a = pa(q.desde), b = pa(q.hasta);
      if (a && b) {
        from = d(a[0], a[1], a[2]); to = d(b[0], b[1], b[2] + 1);
        if (to <= from) [from, to] = [d(b[0], b[1], b[2]), d(a[0], a[1], a[2] + 1)];
        const len = to.getTime() - from.getTime();
        prevTo = from; prevFrom = new Date(from.getTime() - len);
        break;
      }
      preset = "30d"; ultimos(30); break;
    }
    default: preset = "30d"; ultimos(30);
  }
  const dias = Math.round((to!.getTime() - from!.getTime()) / DAY);
  const auto: Gran = dias <= 35 ? "dia" : dias <= 200 ? "semana" : "mes";
  const gran: Gran = (["dia", "semana", "mes"] as const).includes(q.g as Gran) ? (q.g as Gran) : auto;
  const rango = rangoTexto(from!, to!, tz);
  return {
    preset, gran, from: from!, to: to!, prevFrom: prevFrom!, prevTo: prevTo!,
    titulo: preset === "personalizado" ? rango : PRESETS.find((p) => p.k === preset)?.t ?? rango,
    rango, prevRango: rangoTexto(prevFrom!, prevTo!, tz),
    desde: ymd(from!, tz), hasta: ymd(new Date(to!.getTime() - 1), tz),
  };
}

export type Bucket = { key: string; label: string; titulo: string };

/** Períodos (día, semana o mes) que cubren el rango, con las mismas claves que date_trunc de Postgres */
export function buckets(from: Date, to: Date, gran: Gran, tz: string): Bucket[] {
  const out: Bucket[] = [];
  const p = localParts(from, tz);
  let y = p.year, m = p.month, day = p.day;
  if (gran === "semana") { const dow = (new Date(Date.UTC(y, m - 1, day)).getUTCDay() + 6) % 7; day -= dow; }
  if (gran === "mes") day = 1;
  for (let i = 0; i < 400; i++) {
    const start = new Date(Date.UTC(y, m - 1, day));
    const k = start.toISOString().slice(0, 10);
    const sy = start.getUTCFullYear(), sm = start.getUTCMonth(), sd = start.getUTCDate();
    if (zonedTime(sy, sm + 1, sd, 0, 0, tz).getTime() >= to.getTime()) break;
    let label: string, titulo: string;
    if (gran === "dia") { label = `${sd}/${sm + 1}`; titulo = `${DIAS_L[start.getUTCDay()]} ${sd}/${sm + 1}`; day += 1; }
    else if (gran === "semana") {
      const fin = new Date(Date.UTC(sy, sm, sd + 6));
      label = `${sd}/${sm + 1}`; titulo = `Semana del ${sd}/${sm + 1} al ${fin.getUTCDate()}/${fin.getUTCMonth() + 1}`; day += 7;
    } else { label = `${MESES[sm]} ${String(sy).slice(2)}`; titulo = `${MESES_L[sm].charAt(0).toUpperCase() + MESES_L[sm].slice(1)} ${sy}`; m += 1; }
    out.push({ key: k, label, titulo });
  }
  return out;
}
