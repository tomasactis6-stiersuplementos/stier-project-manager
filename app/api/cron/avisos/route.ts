import { cronAutorizado } from "../../../../lib/auth";
import { enviarAvisos } from "../../../../lib/envios";

export const dynamic = "force-dynamic";

/** Vercel Cron: días hábiles 9:00 (Argentina). Avisa lo vencido o que vence hoy, y lo trabado. */
export async function GET(req: Request) {
  if (!cronAutorizado(req)) return Response.json({ ok: false, motivo: "no autorizado" }, { status: 401 });
  return Response.json(await enviarAvisos(new URL(req.url).origin));
}
