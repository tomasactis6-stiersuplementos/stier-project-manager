import { readSession, cookieAttrs, SESSION_COOKIE, QUIEN_COOKIE } from "../../../lib/auth";
import { one } from "../../../lib/db";

/** Guarda en cookie quién está usando el panel (autor de ideas y comentarios) */
export async function POST(req: Request) {
  const m = (req.headers.get("cookie") || "").match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  const url = new URL(req.url);
  if (!(await readSession(m ? decodeURIComponent(m[1]) : null))) return Response.redirect(new URL("/login", url), 303);
  const id = Number((await req.formData()).get("persona"));
  const p = Number.isInteger(id) ? await one("SELECT id FROM people WHERE id=$1 AND active", [id]) : null;
  if (!p) return Response.redirect(new URL("/quien?error=1", url), 303);
  const headers = new Headers({ Location: new URL("/", url).toString() });
  headers.append("Set-Cookie", `${QUIEN_COOKIE}=${id}; ${cookieAttrs(req, 365 * 86400)}`);
  return new Response(null, { status: 303, headers });
}
