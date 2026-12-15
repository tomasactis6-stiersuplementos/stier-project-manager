// Resumen del viernes y avisos de la mañana: arma los datos, el link público y manda el mail.
import { datosSemana } from "./semana";
import { htmlResumen, htmlAvisos, enviarMail, listaMails } from "./correo";
import { tokenResumen } from "./auth";
import { query } from "./db";

export const urlBase = (origen?: string) => (process.env.APP_URL || origen || "https://stier-project-manager.vercel.app").replace(/\/$/, "");
export const linkResumen = async (origen?: string) => `${urlBase(origen)}/semana/${await tokenResumen()}`;

async function registrar(tipo: string, r: { ok: boolean; motivo?: string }) {
  await query(`INSERT INTO kv(key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [`envio:${tipo}`, JSON.stringify({ ...r, cuando: new Date().toISOString() })]);
}

export async function enviarResumen(origen?: string) {
  const d = await datosSemana();
  const link = await linkResumen(origen);
  const r = await enviarMail(listaMails(d.s.resumen_para), `Proyectos · ${d.titular}`, htmlResumen(d, link));
  await registrar("resumen", r);
  return r;
}

export async function enviarAvisos(origen?: string) {
  const d = await datosSemana();
  const html = htmlAvisos(d, `${urlBase(origen)}/proyectos?f=empujar`);
  if (!html) { const r = { ok: true, motivo: "No había nada vencido ni trabado: no se mandó." }; await registrar("avisos", r); return r; }
  const vencidos = d.agenda.filter((e) => e.fecha < d.hoy).length;
  const r = await enviarMail(listaMails(d.s.avisos_para), vencidos ? `Proyectos · ${vencidos} ${vencidos === 1 ? "cosa vencida" : "cosas vencidas"} para hoy` : "Proyectos · para hoy", html);
  await registrar("avisos", r);
  return r;
}

export async function ultimoEnvio(tipo: "resumen" | "avisos"): Promise<{ ok: boolean; motivo?: string; cuando: string } | null> {
  const rows = await query<{ value: { ok: boolean; motivo?: string; cuando: string } }>(`SELECT value FROM kv WHERE key = $1`, [`envio:${tipo}`]);
  return rows[0]?.value ?? null;
}
