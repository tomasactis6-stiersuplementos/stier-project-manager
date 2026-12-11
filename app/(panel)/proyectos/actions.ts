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

export async function crearAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  let id: number;
  try { id = await crearProyecto(rol!, { ...leerProyecto(fd), title: String(fd.get("title") ?? "") }); }
  catch (e) { redirect(`/proyectos/nuevo${q({ error: mensajeError(e) })}`); }
  revalidatePath("/", "layout");
  redirect(`/proyectos/${id}`);
}

export async function editarAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  const id = leerId(fd.get("id"));
  try { await editarProyecto(rol!, id, leerProyecto(fd)); }
  catch (e) { redirect(`/proyectos/${id}${q({ accion: "editar", error: mensajeError(e) })}`); }
  revalidatePath("/", "layout");
  redirect(`/proyectos/${id}`);
}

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
