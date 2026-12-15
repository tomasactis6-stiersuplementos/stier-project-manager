// Reglas de negocio puras (sin base): estancamiento, vencimientos, movimientos y orden por gravedad.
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

/** Solo "en curso" ocupa lugar en el límite (que es un aviso, no un bloqueo) */
export const CUENTA_WIP: Estado[] = ["en_curso"];

/**
 * "Sin movimiento": un proyecto en curso que lleva varios días sin novedades y no tiene un paso
 * programado por delante. Si el próximo paso tiene fecha de hoy en adelante, está en producción y no cuenta.
 */
export function sinMovimiento(
  p: { status: string; last_update_at: Date | string; next_step_due: string | null; waiting_on?: string | null },
  s: Pick<Settings, "aging_warning_days" | "aging_critical_days" | "timezone">, now = new Date(),
): { inactivo: boolean; nivel: Nivel; dias: number } {
  const e = estancamiento(p.last_update_at, s, now);
  const programado = Boolean(p.next_step_due && p.next_step_due >= hoyYmd(s.timezone, now));
  // Si espera a alguien, la pelota no está de nuestro lado: no es "sin movimiento"
  const inactivo = p.status === "en_curso" && !programado && !p.waiting_on && e.nivel !== "normal";
  return { inactivo, nivel: inactivo ? e.nivel : "normal", dias: e.dias };
}

export type DatosMovimiento = { owner_id?: number | null; due_date?: string | null; nota?: string | null };

export const CAMPO_LABEL: Record<string, string> = {
  owner_id: "titular", due_date: "fecha del proyecto", nota: "motivo",
};

const vacio = (v: unknown) => v === null || v === undefined || String(v).trim() === "";

/**
 * Lo único que se exige al mover: titular y fecha del proyecto para pasarlo a en curso, y motivo para archivar.
 * Medir es opcional: un proyecto puede pasar a hecho sin métrica.
 */
export function faltantes(to: Estado, d: DatosMovimiento): string[] {
  const req: (keyof DatosMovimiento)[] = to === "en_curso" ? ["owner_id", "due_date"] : to === "archivado" ? ["nota"] : [];
  return req.filter((k) => vacio(d[k]));
}

/** ¿Mover a "to" suma uno al límite en curso? */
export function ocupaLugar(from: Estado, to: Estado) {
  return CUENTA_WIP.includes(to) && !CUENTA_WIP.includes(from);
}

const PESO_IMPACTO: Record<Impacto, number> = { alto: 0, medio: 1, bajo: 2 };

/** Orden por gravedad: sin movimiento hace mucho, pasos vencidos, fuera de fecha, sin movimiento, y después por impacto en plata y días sin tocar */
export function ordenGravedad<T extends { nivel: Nivel; vencido: boolean; fuera_de_fecha: boolean; money_impact: string; dias_sin_tocar: number }>(a: T, b: T) {
  const g = (x: T) => (x.nivel === "critico" ? 0 : x.vencido ? 1 : x.fuera_de_fecha ? 2 : x.nivel === "advertencia" ? 3 : 4);
  return g(a) - g(b) || (PESO_IMPACTO[a.money_impact as Impacto] ?? 1) - (PESO_IMPACTO[b.money_impact as Impacto] ?? 1) || b.dias_sin_tocar - a.dias_sin_tocar;
}

/** Orden de "Para empujar hoy": por impacto en plata y después por vencimiento */
export function ordenEmpujar<T extends { money_impact: string; next_step_due: string | null }>(a: T, b: T) {
  return (PESO_IMPACTO[a.money_impact as Impacto] ?? 1) - (PESO_IMPACTO[b.money_impact as Impacto] ?? 1) || String(a.next_step_due ?? "9").localeCompare(String(b.next_step_due ?? "9"));
}
