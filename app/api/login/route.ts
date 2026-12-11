import { makeSession, rolPorPassword, cookieAttrs, SESSION_COOKIE, QUIEN_COOKIE } from "../../../lib/auth";

export async function POST(req: Request) {
  const form = await req.formData();
  const rol = rolPorPassword(String(form.get("password") || ""));
  const url = new URL(req.url);
  if (!rol) return Response.redirect(new URL("/login?error=1", url), 303);
  const cookieQuien = req.headers.get("cookie")?.includes(`${QUIEN_COOKIE}=`);
  // El viewer elige quién es la primera vez; después se recuerda
  const headers = new Headers({ Location: new URL(rol === "viewer" && !cookieQuien ? "/quien" : "/", url).toString() });
  headers.append("Set-Cookie", `${SESSION_COOKIE}=${encodeURIComponent(await makeSession(rol))}; ${cookieAttrs(req, 1209600)}`);
  return new Response(null, { status: 303, headers });
}
