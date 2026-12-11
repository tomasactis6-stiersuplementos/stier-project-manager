// Lectura de formularios con zod: lo que llega del navegador se valida antes de tocar la base
import { z } from "zod";
import { ESTADOS, FASES, IMPACTOS, TIPOS_RESULTADO, RESULTADOS, TIPOS_LOG, ESTADOS_IDEA } from "./etiquetas";

const texto = z.string().trim().max(4000).transform((s) => s || null).nullable();
const id = z.coerce.number().int().positive();
const idOpcional = z.union([z.literal(""), z.null(), id]).transform((v) => (v === "" || v === null ? null : v));
const fecha = z.union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).transform((v) => v || null);
const opcional = <T extends readonly [string, ...string[]]>(vals: T) => z.union([z.literal(""), z.null(), z.enum(vals)]).transform((v) => (v || null) as T[number] | null);

/** Lee solo los campos que vinieron en el formulario (así no se pisan los que no estaban) */
function presentes(fd: FormData, shape: Record<string, z.ZodTypeAny>) {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(shape)) if (fd.has(k)) out[k] = fd.get(k);
  return out;
}

export const esquemaProyecto = {
  title: texto, description: texto, owner_id: idOpcional, money_impact: opcional(IMPACTOS), definition_of_done: texto,
  next_step: texto, next_step_due: fecha, result_type: opcional(TIPOS_RESULTADO), metric: texto, baseline: texto, target: texto, review_date: fecha,
};
export function leerProyecto(fd: FormData) {
  return z.object(esquemaProyecto).partial().parse(presentes(fd, esquemaProyecto));
}

const esquemaTransicion = {
  owner_id: idOpcional, blocker: texto, blocker_with: idOpcional, result_type: opcional(TIPOS_RESULTADO), metric: texto, baseline: texto,
  target: texto, review_date: fecha, actual_result: texto, result_outcome: opcional(RESULTADOS), outcome_note: texto, nota: texto, pausar_id: idOpcional,
};
export function leerTransicion(fd: FormData) {
  return {
    id: id.parse(fd.get("id")),
    to: z.enum(ESTADOS).parse(fd.get("to")),
    datos: z.object(esquemaTransicion).partial().parse(presentes(fd, esquemaTransicion)),
  };
}

const esquemaActualizar = {
  next_step: texto, next_step_due: fecha, phase: opcional(FASES), blocker: texto, blocker_with: idOpcional,
  log_type: opcional(TIPOS_LOG), log_body: texto, contacted_person_id: idOpcional,
};
export function leerActualizacion(fd: FormData) {
  return { id: id.parse(fd.get("id")), datos: z.object(esquemaActualizar).partial().parse(presentes(fd, esquemaActualizar)) };
}

export function leerIdea(fd: FormData) {
  return z.object({ title: z.string().trim().min(1, "Poné un título para la idea.").max(300), description: texto, submitted_by: idOpcional })
    .parse({ title: fd.get("title") ?? "", description: fd.get("description"), submitted_by: fd.get("submitted_by") ?? null });
}

export function leerTriaje(fd: FormData) {
  return z.object({ id, status: z.enum(ESTADOS_IDEA), estimated_money_impact: opcional(IMPACTOS), decision_note: texto })
    .parse({ id: fd.get("id"), status: fd.get("status"), estimated_money_impact: fd.get("estimated_money_impact"), decision_note: fd.get("decision_note") });
}

export const leerId = (v: FormDataEntryValue | null) => id.parse(v);
export const leerIdOpcional = (v: FormDataEntryValue | null) => idOpcional.parse(v ?? null);

/** Mensaje entendible a partir de un error (zod o de negocio) */
export function mensajeError(e: unknown): string {
  if (e instanceof z.ZodError) return e.issues[0]?.message?.startsWith("Poné") ? e.issues[0].message : "Hay un dato que no tiene el formato esperado.";
  return e instanceof Error ? e.message : "No se pudo guardar.";
}
