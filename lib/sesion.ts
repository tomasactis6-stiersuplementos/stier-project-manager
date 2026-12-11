// Sesión del lado del servidor (server components y server actions)
import { cookies } from "next/headers";
import { readSession, SESSION_COOKIE, QUIEN_COOKIE } from "./auth";
import type { Rol } from "./permisos";

export async function rolActual(): Promise<Rol | null> {
  const c = await cookies();
  return readSession(c.get(SESSION_COOKIE)?.value);
}

/** Persona elegida en "¿Quién sos?" */
export async function quienActual(): Promise<number | null> {
  const c = await cookies();
  const v = Number(c.get(QUIEN_COOKIE)?.value);
  return Number.isInteger(v) && v > 0 ? v : null;
}
