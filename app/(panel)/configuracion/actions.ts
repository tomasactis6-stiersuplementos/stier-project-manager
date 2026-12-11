"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rolActual } from "../../../lib/sesion";
import { exigir } from "../../../lib/permisos";
import { saveSettings } from "../../../lib/settings";
import { guardarPersona } from "../../../lib/personas";
import { guardarArea } from "../../../lib/areas";
import { leerIdOpcional, mensajeError } from "../../../lib/formulario";

const entero = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

export async function saveSettingsAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "configurar");
  try {
    const d = z.object({
      wip_limit: entero(1, 30), aging_warning_days: entero(1, 60), aging_critical_days: entero(1, 90), idea_triage_days: entero(1, 90),
    }).parse(Object.fromEntries(["wip_limit", "aging_warning_days", "aging_critical_days", "idea_triage_days"].map((k) => [k, fd.get(k)])));
    if (d.aging_critical_days <= d.aging_warning_days) throw new Error("Los días para crítico tienen que ser más que los de advertencia.");
    await saveSettings(d);
  } catch (e) {
    redirect(`/configuracion?error=${encodeURIComponent(e instanceof z.ZodError ? "Revisá los números: tienen que ser enteros y positivos." : mensajeError(e))}`);
  }
  revalidatePath("/", "layout");
  redirect("/configuracion?guardado=1");
}

export async function savePersonaAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "configurar");
  try {
    await guardarPersona(rol!, { id: leerIdOpcional(fd.get("id")), name: String(fd.get("name") ?? ""), role_label: String(fd.get("role_label") ?? ""), active: fd.get("active") === "on" });
  } catch (e) { redirect(`/configuracion?error=${encodeURIComponent(mensajeError(e))}#personas`); }
  revalidatePath("/", "layout");
  redirect("/configuracion#personas");
}

export async function saveAreaAction(fd: FormData) {
  const rol = await rolActual();
  exigir(rol, "configurar");
  try {
    await guardarArea(rol!, { id: leerIdOpcional(fd.get("id")), name: String(fd.get("name") ?? ""), active: fd.get("active") === "on" });
  } catch (e) { redirect(`/configuracion?error=${encodeURIComponent(mensajeError(e))}#areas`); }
  revalidatePath("/", "layout");
  redirect("/configuracion#areas");
}
