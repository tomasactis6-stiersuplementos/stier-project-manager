// Reglas de negocio puras (sin base): estancamiento, vencimientos, transiciones y orden por gravedad.
import { localParts } from "./time";
import type { Settings } from "./settings";
import type { Estado, Impacto } from "./etiquetas";

const DAY = 86400_000;

/** Fecha local (YYYY-MM-DD) de "ahora" en la zona horaria */
export function hoyYmd(tz: string, now = new Date()) {
  return localParts(now, tz).ymd;
}

/** Fecha local de un instante, o el mismo texto si ya es YYYY-MM-DD */
export function ymdDe(v: Date | string | null | undefined, tz: string): string | null {
  if (!v) return null;
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  return localParts(new Date(v), tz).ymd;
}

/** Días calendario (en la zona horaria) entre dos fechas: b - a */
export function diasEntre(a: Date | string, b: Date | string, tz: string): number {
  const ya = ymdDe(a, tz)!, yb = ymdDe(b, tz)!;
  return Math.round((Date.parse(yb + "T00:00:00Z") - Date.parse(ya + "T00:00:00Z")) / DAY);
}

export type Nivel = "normal" | "advertencia" | "critico";

/** Estancamiento según los días desde la última actualización */
export function estancamiento(lastUpdate: Date | string, s: Pick<Settings, "aging_warning_days" | "aging_critical_days" | "timezone">, now = new Date()): { nivel: Nivel; dias: number } {
  const dias = Math.max(0, diasEntre(lastUpdate, now, s.timezone));
  const nivel: Nivel = dias >= s.aging_critical_days ? "critico" : dias >= s.aging_warning_days ? "advertencia" : "normal";
  return { nivel, dias };
}

/** Próximo paso vencido: la fecha es anterior a hoy */
export function pasoVencido(due: Date | string | null | undefined, tz: string, now = new Date()): boolean {
  const d = ymdDe(due, tz);
  return Boolean(d && d < hoyYmd(tz, now));
}

/** Próximo paso para hoy o vencido */
export function pasoHoyOVencido(due: Date | string | null | undefined, tz: string, now = new Date()): boolean {
  const d = ymdDe(due, tz);
  return Boolean(d && d <= hoyYmd(tz, now));
}

/** Idea sin triar hace más de N días */
export function ideaAtrasada(idea: { status: string; created_at: Date | string }, s: Pick<Settings, "idea_triage_days" | "timezone">, now = new Date()) {
  const dias = Math.max(0, diasEntre(idea.created_at, now, s.timezone));
  return { atrasada: idea.status === "nueva" && dias > s.idea_triage_days, dias };
}

/** Estados que ocupan lugar en el límite de trabajo en curso */
export const CUENTA_WIP: Estado[] = ["activo", "frenado"];
export const EN_CURSO: Estado[] = ["activo", "frenado"];

/** Transiciones permitidas desde cada estado */
export const TRANSICIONES: Record<Estado, Estado[]> = {
  cola: ["activo", "pausado", "descartado"],
  activo: ["frenado", "en_medicion", "pausado", "cola", "descartado"],
  frenado: ["activo", "en_medicion", "pausado", "descartado"],
  en_medicion: ["cerrado", "activo"],
  pausado: ["activo", "cola", "descartado"],
  descartado: ["cola"],
  cerrado: [],
};

export type DatosProyecto = {
  owner_id?: number | null; blocker?: string | null; blocker_with?: number | null;
  result_type?: string | null; metric?: string | null; target?: string | null; review_date?: string | Date | null;
  actual_result?: string | null; result_outcome?: string | null; outcome_note?: string | null; baseline?: string | null;
};

export const CAMPO_LABEL: Record<string, string> = {
  owner_id: "titular", blocker: "qué lo frena", blocker_with: "con quién está trabado",
  result_type: "tipo de resultado", metric: "métrica", target: "objetivo", review_date: "fecha de revisión",
  actual_result: "resultado real", result_outcome: "si cumplió", outcome_note: "nota de por qué no se midió",
};

const vacio = (v: unknown) => v === null || v === undefined || String(v).trim() === "";

/** Campos que faltan para pasar a "to" (vacío = se puede) */
export function faltantes(to: Estado, p: DatosProyecto): string[] {
  const req: (keyof DatosProyecto)[] =
    to === "activo" ? ["owner_id"] :
    to === "frenado" ? ["blocker", "blocker_with"] :
    to === "en_medicion" ? ["result_type", "metric", "target", "review_date"] :
    to === "cerrado" ? (p.result_outcome === "sin_medicion" ? ["result_outcome", "outcome_note"] : ["actual_result", "result_outcome"]) : [];
  return req.filter((k) => vacio(p[k]));
}

/** ¿Pasar a "to" requiere lugar en el límite? (cuenta solo si entra a activo/frenado desde afuera) */
export function ocupaLugar(from: Estado, to: Estado) {
  return CUENTA_WIP.includes(to) && !CUENTA_WIP.includes(from);
}

const PESO_IMPACTO: Record<Impacto, number> = { alto: 0, medio: 1, bajo: 2 };

/** Orden por gravedad: críticos, vencidos, frenados, después por impacto en plata y días sin tocar */
export function ordenGravedad<T extends { nivel: Nivel; vencido: boolean; status: string; money_impact: string; dias_sin_tocar: number }>(a: T, b: T) {
  const g = (x: T) => (x.nivel === "critico" ? 0 : x.vencido ? 1 : x.status === "frenado" ? 2 : x.nivel === "advertencia" ? 3 : 4);
  return g(a) - g(b) || (PESO_IMPACTO[a.money_impact as Impacto] ?? 1) - (PESO_IMPACTO[b.money_impact as Impacto] ?? 1) || b.dias_sin_tocar - a.dias_sin_tocar;
}

/** Orden de "Para empujar hoy": por impacto en plata y después por vencimiento */
export function ordenEmpujar<T extends { money_impact: string; next_step_due: string | null }>(a: T, b: T) {
  return (PESO_IMPACTO[a.money_impact as Impacto] ?? 1) - (PESO_IMPACTO[b.money_impact as Impacto] ?? 1) || String(a.next_step_due ?? "9").localeCompare(String(b.next_step_due ?? "9"));
}
