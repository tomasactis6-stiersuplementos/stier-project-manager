"use server";
import { revalidatePath } from "next/cache";
import { rolActual, quienActual } from "../../../lib/sesion";
import { exigir } from "../../../lib/permisos";
import { crearIdea, comentarIdea, triarIdea, convertirIdea, obtenerIdea, comentariosDe } from "../../../lib/ideas";
import { leerProyecto } from "../../../lib/formulario";
import type { EstadoIdea } from "../../../lib/etiquetas";
import { leerIdea, leerId, mensajeError } from "../../../lib/formulario";

type R = { ok: boolean; mensaje?: string; id?: number };

export async function detalleIdeaAction(id: number) {
  const rol = await rolActual();
  if (!rol) return null;
  const [i, cs] = await Promise.all([obtenerIdea(Number(id)), comentariosDe(Number(id))]);
  if (!i) return null;
  const { fmtLocal } = await import("../../../lib/time");
  const { getSettings } = await import("../../../lib/settings");
  const s = await getSettings();
  return {
    i: { ...i, created_at: String(i.created_at), triaged_at: i.triaged_at ? String(i.triaged_at) : null },
    comentarios: cs.map((c) => ({ id: c.id, person_name: c.person_name, body: c.body, cuando: fmtLocal(c.created_at, s.timezone) })),
  };
}

/** Cambiar de columna: idea / en evaluación / archivada (archivar pide motivo) */
export async function moverIdeaAction(id: number, status: EstadoIdea, nota?: string, impacto?: string | null): Promise<R> {
  const rol = await rolActual();
  exigir(rol, "triar_idea");
  try {
    const i = await obtenerIdea(Number(id));
    if (!i) return { ok: false, mensaje: "La idea no existe." };
    if (i.project_id) return { ok: false, mensaje: "Ya es un proyecto: se sigue desde Proyectos." };
    await triarIdea(rol!, Number(id), { status, estimated_money_impact: impacto === undefined ? i.estimated_money_impact : impacto, decision_note: nota ?? (status === i.status ? i.decision_note : null) });
  } catch (e) { return { ok: false, mensaje: mensajeError(e) }; }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function comentarIdeaAction(id: number, body: string): Promise<R> {
  const rol = await rolActual();
  exigir(rol, "comentar_idea");
  try { await comentarIdea(rol!, Number(id), await quienActual(), body); }
  catch (e) { return { ok: false, mensaje: mensajeError(e) }; }
  revalidatePath("/ideas", "layout");
  return { ok: true };
}

/** Aprobar: se completa el proyecto en el panel y entra a la cola */
export async function aprobarIdeaAction(fd: FormData): Promise<R> {
  const rol = await rolActual();
  exigir(rol, "triar_idea");
  try {
    const d = leerProyecto(fd);
    const pid = await convertirIdea(rol!, leerId(fd.get("idea_id")), {
      title: String(fd.get("title") ?? ""), description: d.description, owner_id: d.owner_id, area_id: d.area_id,
      due_date: d.due_date, expected_result: d.expected_result, pasos: fd.getAll("paso").map(String),
    });
    revalidatePath("/", "layout");
    return { ok: true, id: pid };
  } catch (e) { return { ok: false, mensaje: mensajeError(e) }; }
}

/** Alta rápida desde el panel lateral */
export async function proponerRapidoAction(fd: FormData): Promise<R> {
  const rol = await rolActual();
  exigir(rol, "proponer_idea");
  try {
    const d = leerIdea(fd);
    const autor = rol === "admin" && d.submitted_by ? d.submitted_by : await quienActual();
    const id = await crearIdea(rol!, { ...d, submitted_by: autor });
    revalidatePath("/", "layout");
    return { ok: true, id };
  } catch (e) { return { ok: false, mensaje: mensajeError(e) }; }
}
