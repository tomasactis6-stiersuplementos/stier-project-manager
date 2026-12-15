"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { rolActual } from "../../../lib/sesion";
import { exigir } from "../../../lib/permisos";
import { crearProyecto, editarProyecto, moverProyecto, actualizarProyecto, retomarProyecto, type Resultado } from "../../../lib/proyectos";
import { leerProyecto, leerMovimiento, leerActualizacion, leerId, mensajeError } from "../../../lib/formulario";

const q = (o: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v) as [string, string][]).toString();
  return s ? `?${s}` : "";
};

/** Pop-up de movimiento (tablero y detalle): devuelve el resultado para mostrarlo en el mismo pop-up */
export async function moverAction(fd: FormData): Promise<Resultado> {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  try {
    const { id, to, datos } = leerMovimiento(fd);
    const r = await moverProyecto(rol!, id, to, datos);
    if (r.ok) revalidatePath("/", "layout");
    return r;
  } catch (e) {
    return { ok: false, motivo: "faltan", mensaje: mensajeError(e) };
  }
}

/** "Actualizar" (desde la lista o el detalle): un solo guardado */
export async function actualizarAction(fd: FormData): Promise<Resultado> {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  try {
    const { id, datos } = leerActualizacion(fd);
    const r = await actualizarProyecto(rol!, id, datos);
    if (r.ok) revalidatePath("/", "layout");
    return r;
  } catch (e) {
    return { ok: false, motivo: "faltan", mensaje: mensajeError(e) };
  }
}

/** Saca un proyecto de "Sin movimiento" (tablero): nota opcional de cómo se resolvió */
export async function retomarAction(fd: FormData): Promise<Resultado> {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  try {
    const r = await retomarProyecto(rol!, leerId(fd.get("id")), String(fd.get("nota") ?? ""));
    if (r.ok) revalidatePath("/", "layout");
    return r;
  } catch (e) {
    return { ok: false, motivo: "faltan", mensaje: mensajeError(e) };
  }
}

/** Datos para el panel lateral del tablero (se piden al abrir una tarjeta) */
export async function detalleAction(id: number) {
  const rol = await rolActual();
  if (!rol) return null;
  const { obtenerProyecto, logsDe, listarPasos } = await import("../../../lib/proyectos");
  const { getSettings } = await import("../../../lib/settings");
  const { fmtLocal } = await import("../../../lib/time");
  const p = await obtenerProyecto(Number(id));
  if (!p) return null;
  const [s, logs, pasos] = await Promise.all([getSettings(), logsDe(p.id), listarPasos(p.id)]);
  return {
    p: { ...p, created_at: String(p.created_at), started_at: p.started_at ? String(p.started_at) : null, delivered_at: p.delivered_at ? String(p.delivered_at) : null, closed_at: p.closed_at ? String(p.closed_at) : null, last_update_at: String(p.last_update_at) },
    pasos,
    logs: logs.map((l) => ({ id: l.id, type: l.type, body: l.body, contacted_name: l.contacted_name, cuando: fmtLocal(l.created_at, s.timezone) })),
  };
}

/** Nota o primera lectura que se agrega desde el aviso después de mover una tarjeta */
export async function completarAction(fd: FormData): Promise<{ ok: boolean; mensaje?: string }> {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  const { completarMovimiento } = await import("../../../lib/proyectos");
  const url = String(fd.get("metrics_url") ?? "").trim();
  try {
    await completarMovimiento(rol!, leerId(fd.get("id")), {
      nota: String(fd.get("nota") ?? ""), actual_result: String(fd.get("actual_result") ?? ""),
      metrics_url: url ? (/^https?:\/\//i.test(url) ? url : `https://${url}`) : null,
    });
  } catch (e) { return { ok: false, mensaje: mensajeError(e) }; }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Guarda un solo campo desde el panel lateral (se edita en el lugar, sin botón Guardar) */
export async function guardarCampoAction(fd: FormData): Promise<{ ok: boolean; mensaje?: string }> {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  try { await editarProyecto(rol!, leerId(fd.get("id")), leerProyecto(fd)); }
  catch (e) { return { ok: false, mensaje: mensajeError(e) }; }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Pasos: agregar, editar (texto, responsable, fecha), tildar/destildar, borrar y ordenar */
export async function pasoAction(accion: "agregar" | "editar" | "marcar" | "borrar" | "ordenar", id: number, valor?: unknown): Promise<{ ok: boolean; mensaje?: string }> {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  const L = await import("../../../lib/proyectos");
  try {
    if (accion === "agregar") await L.agregarPaso(rol!, Number(id), String(valor ?? ""));
    else if (accion === "editar") {
      const v = (valor ?? {}) as { text?: string; owner_id?: string | number | null; due_date?: string | null };
      await L.editarPaso(rol!, Number(id), {
        ...(v.text !== undefined ? { text: String(v.text) } : {}),
        ...(v.owner_id !== undefined ? { owner_id: v.owner_id ? Number(v.owner_id) : null } : {}),
        ...(v.due_date !== undefined ? { due_date: v.due_date && /^\d{4}-\d{2}-\d{2}$/.test(v.due_date) ? v.due_date : null } : {}),
      });
    }
    else if (accion === "marcar") await L.marcarPaso(rol!, Number(id), Boolean(valor));
    else if (accion === "borrar") await L.borrarPaso(rol!, Number(id));
    else await L.ordenarPasos(rol!, Number(id), (valor as number[]).map(Number));
  } catch (e) { return { ok: false, mensaje: mensajeError(e) }; }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Alta desde el panel lateral: devuelve el id para abrirlo enseguida */
export async function crearRapidoAction(fd: FormData): Promise<{ ok: boolean; id?: number; mensaje?: string }> {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  try {
    const id = await crearProyecto(rol!, { ...leerProyecto(fd), title: String(fd.get("title") ?? "") });
    const pasos = fd.getAll("paso").map(String).map((x) => x.trim()).filter(Boolean);
    if (pasos.length) { const { agregarPaso } = await import("../../../lib/proyectos"); for (const x of pasos) await agregarPaso(rol!, id, x); }
    else if (fd.get("next_step")) { /* ya lo crea crearProyecto */ }
    revalidatePath("/", "layout");
    return { ok: true, id };
  } catch (e) { return { ok: false, mensaje: mensajeError(e) }; }
}

/** "Esperando a alguien": quién (texto libre) o null para destildar */
export async function esperarAction(id: number, quien: string | null): Promise<{ ok: boolean; mensaje?: string }> {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  const { esperarProyecto } = await import("../../../lib/proyectos");
  try { await esperarProyecto(rol!, Number(id), quien); }
  catch (e) { return { ok: false, mensaje: mensajeError(e) }; }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Orden manual de la cola */
export async function ordenarColaAction(ids: number[]): Promise<{ ok: boolean; mensaje?: string }> {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  const { ordenarCola } = await import("../../../lib/proyectos");
  try { await ordenarCola(rol!, ids.map(Number)); }
  catch (e) { return { ok: false, mensaje: mensajeError(e) }; }
  revalidatePath("/", "layout");
  return { ok: true };
}
