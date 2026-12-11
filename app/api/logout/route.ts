import { SESSION_COOKIE } from "../../../lib/auth";
export async function POST(req: Request) {
  // La persona elegida se mantiene: en la próxima entrada no se vuelve a preguntar
  return new Response(null, {
    status: 303,
    headers: { Location: new URL("/login", req.url).toString(), "Set-Cookie": `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=None; Secure; Partitioned` },
  });
}
