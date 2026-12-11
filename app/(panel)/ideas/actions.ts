"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { rolActual, quienActual } from "../../../lib/sesion";
import { exigir } from "../../../lib/permisos";
import { crearIdea, comentarIdea, triarIdea, convertirIdea } from "../../../lib/ideas";
import { leerIdea, leerTriaje, leerId, leerIdOpcional, mensajeError } from "../../../lib/formulario";

export async function proponerAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "proponer_idea");
  let id: number;
  try {
    const d = leerIdea(fd);
    // El viewer firma con quien eligió al entrar; el admin puede cargar ideas a nombre de otro (por ejemplo, las que Seba dice al pasar)
    const autor = rol === "admin" && d.submitted_by ? d.submitted_by : await quienActual();
    id = await crearIdea(rol!, { ...d, submitted_by: autor });
  } catch (e) { redirect(`/ideas?nueva=1&error=${encodeURIComponent(mensajeError(e))}`); }
  revalidatePath("/", "layout");
  redirect(`/ideas/${id}?creada=1`);
}

export async function comentarAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "comentar_idea");
  const id = leerId(fd.get("idea_id"));
  try {
    const autor = rol === "admin" ? leerIdOpcional(fd.get("person_id")) ?? (await quienActual()) : await quienActual();
    await comentarIdea(rol!, id, autor, String(fd.get("body") ?? ""));
  } catch (e) { redirect(`/ideas/${id}?error=${encodeURIComponent(mensajeError(e))}#comentar`); }
  revalidatePath(`/ideas/${id}`);
  redirect(`/ideas/${id}#comentar`);
}

export async function triarAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "triar_idea");
  const d = leerTriaje(fd);
  try { await triarIdea(rol!, d.id, d); }
  catch (e) { redirect(`/ideas/${d.id}?error=${encodeURIComponent(mensajeError(e))}`); }
  revalidatePath("/", "layout");
  redirect(`/ideas/${d.id}?guardado=1`);
}

export async function convertirAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "triar_idea");
  const id = leerId(fd.get("id"));
  let pid: number;
  try { pid = await convertirIdea(rol!, id, { owner_id: leerIdOpcional(fd.get("owner_id")) }); }
  catch (e) { redirect(`/ideas/${id}?error=${encodeURIComponent(mensajeError(e))}`); }
  revalidatePath("/", "layout");
  redirect(`/proyectos/${pid}?aviso=${encodeURIComponent("Se creó el proyecto en la cola a partir de la idea.")}`);
}
