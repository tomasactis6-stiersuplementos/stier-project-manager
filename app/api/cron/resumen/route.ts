import { cronAutorizado } from "../../../../lib/auth";
import { enviarResumen } from "../../../../lib/envios";

export const dynamic = "force-dynamic";

/** Vercel Cron: viernes 18:00 (Argentina). Manda el resumen de la semana. */
export async function GET(req: Request) {
  if (!cronAutorizado(req)) return Response.json({ ok: false, motivo: "no autorizado" }, { status: 401 });
  return Response.json(await enviarResumen(new URL(req.url).origin));
}
