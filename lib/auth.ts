// Funciona tanto en middleware (edge) como en rutas Node: usa Web Crypto
import type { Rol } from "./permisos";

const enc = new TextEncoder();

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const SESSION_COOKIE = "stier_proy_session";
/** Persona elegida en "¿Quién sos?" (autor de ideas y comentarios) */
export const QUIEN_COOKIE = "stier_proy_quien";

/**
 * Clave para firmar la cookie. Si no se define SESSION_SECRET, se deriva de las dos contraseñas:
 * así alcanza con cargar dos variables, y cambiar una contraseña cierra todas las sesiones abiertas.
 */
const secret = () =>
  process.env.SESSION_SECRET ||
  (process.env.ADMIN_PASSWORD ? `stier-proyectos:${process.env.ADMIN_PASSWORD}:${process.env.VIEWER_PASSWORD ?? ""}` : "dev-secret");

export async function makeSession(rol: Rol): Promise<string> {
  const exp = Date.now() + 14 * 24 * 3600_000;
  const payload = `${rol}.${exp}`;
  return `${payload}.${await hmac(secret(), payload)}`;
}

/** Devuelve el rol de la sesión, o null si no es válida */
export async function readSession(value: string | undefined | null): Promise<Rol | null> {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [rol, exp, sig] = parts;
  if (rol !== "admin" && rol !== "viewer") return null;
  if (Number(exp) < Date.now()) return null;
  const expected = await hmac(secret(), `${rol}.${exp}`);
  return expected === sig ? rol : null;
}

export async function validSession(value: string | undefined | null): Promise<boolean> {
  return (await readSession(value)) !== null;
}

/** Qué rol corresponde a una contraseña (null si no coincide con ninguna) */
export function rolPorPassword(pass: string): Rol | null {
  if (process.env.ADMIN_PASSWORD && pass === process.env.ADMIN_PASSWORD) return "admin";
  if (process.env.VIEWER_PASSWORD && pass === process.env.VIEWER_PASSWORD) return "viewer";
  return null;
}

/** Atributos de cookie: en https SameSite=None; Partitioned para que funcione dentro del iframe de Chatwoot */
export function cookieAttrs(req: Request, maxAge: number) {
  const url = new URL(req.url);
  const secure = url.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  return `Path=/; HttpOnly; Max-Age=${maxAge}${secure ? "; SameSite=None; Secure; Partitioned" : "; SameSite=Lax"}`;
}

/** Link público de solo lectura del resumen semanal (para mandárselo a Seba sin que tenga que iniciar sesión) */
export async function tokenResumen(): Promise<string> {
  return (await hmac(secret(), "resumen-publico")).slice(0, 24);
}
export async function tokenResumenValido(t: string | undefined | null): Promise<boolean> {
  return Boolean(t) && t === (await tokenResumen());
}
/** Clave para que solo Vercel Cron pueda disparar los envíos */
export function cronAutorizado(req: Request): boolean {
  const s = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (s) return auth === `Bearer ${s}`;
  return (req.headers.get("user-agent") ?? "").startsWith("vercel-cron");
}
