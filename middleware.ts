import { NextResponse, type NextRequest } from "next/server";
import { readSession, SESSION_COOKIE, QUIEN_COOKIE } from "./lib/auth";
import { rutaPermitida } from "./lib/permisos";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api") || pathname.startsWith("/login") || pathname.startsWith("/_next") || pathname === "/favicon.ico" || pathname === "/topo.svg" || pathname.startsWith("/semana/")) {
    return NextResponse.next();
  }
  const rol = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!rol) return NextResponse.redirect(new URL("/login", req.url));
  // El viewer elige quién es una sola vez (se recuerda en cookie)
  if (rol === "viewer" && !req.cookies.get(QUIEN_COOKIE)?.value && !pathname.startsWith("/quien")) {
    return NextResponse.redirect(new URL("/quien", req.url));
  }
  if (!rutaPermitida(rol, pathname)) return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
