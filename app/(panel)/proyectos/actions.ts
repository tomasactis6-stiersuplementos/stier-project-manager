"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { rolActual } from "../../../lib/sesion";
import { exigir } from "../../../lib/permisos";
import { crearProyecto, editarProyecto, cambiarEstado, actualizarProyecto, type Resultado } from "../../../lib/proyectos";
import { leerProyecto, leerTransicion, leerActualizacion, leerId, mensajeError } from "../../../lib/formulario";
import { ESTADOS, type Estado } from "../../../lib/etiquetas";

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

/** Formulario de una transición (los datos que pide la regla ya vienen en el formulario) */
export async function cambiarEstadoAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  const { id, to, datos } = leerTransicion(fd);
  let r: Resultado;
  try { r = await cambiarEstado(rol!, id, to, datos); }
  catch (e) { r = { ok: false, motivo: "transicion", mensaje: mensajeError(e) }; }
  revalidatePath("/", "layout");
  if (!r.ok) redirect(`/proyectos/${id}${q({ accion: to, error: r.mensaje })}`);
  redirect(`/proyectos/${id}${q({ aviso: r.avisos?.join(" ") })}`);
}

/** Tarjeta "Actualizar": un solo guardado */
export async function actualizarAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  const { id, datos } = leerActualizacion(fd);
  let r: Resultado;
  try { r = await actualizarProyecto(rol!, id, datos); }
  catch (e) { r = { ok: false, motivo: "transicion", mensaje: mensajeError(e) }; }
  revalidatePath("/", "layout");
  redirect(`/proyectos/${id}${q(r.ok ? { guardado: "1" } : { error: r.mensaje })}#actualizar`);
}

/** Arrastrar y soltar en el tablero. Si la regla pide datos o no hay lugar, el tablero abre el formulario. */
export async function moverAction(id: number, to: string): Promise<{ ok: boolean; abrir?: string; mensaje?: string }> {
  const rol = await rolActual();
  exigir(rol, "editar_proyecto");
  if (!ESTADOS.includes(to as Estado)) return { ok: false, mensaje: "Estado desconocido." };
  const r = await cambiarEstado(rol!, id, to as Estado);
  revalidatePath("/", "layout");
  if (r.ok) return { ok: true, mensaje: r.avisos?.join(" ") };
  if (r.motivo === "faltan" || r.motivo === "limite") return { ok: false, abrir: `/proyectos/${id}?accion=${to}` };
  return { ok: false, mensaje: r.mensaje };
}
