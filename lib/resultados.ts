// Números de la vista Resultados para un período
import { query } from "./db";
import { getSettings } from "./settings";
import { buckets, type Gran, type Bucket } from "./periodos";
import { localParts } from "./time";

export type Resultados = {
  cerrados: number;
  entregados: number;
  dias_entrega: number | null;      // promedio de días desde que arrancó hasta que se entregó
  medidos: number;                  // cerrados con resultado medido (sin contar "sin medición")
  cumplieron: number;
  pct_cumplio: number | null;
  empujes: number;
  serie: (Bucket & { cerrados: number; entregados: number })[];
  outcomes: { cumplio: number; parcial: number; no_cumplio: number; sin_medicion: number };
  porImpacto: { impacto: string; total: number; cerrados: number }[];
  /** Entregas del período contra la fecha comprometida del proyecto */
  puntualidad: { a_tiempo: number; tarde: number; sin_fecha: number };
};

const DAY = 86400_000;

function enBucket(bs: Bucket[], d: Date, tz: string) {
  const y = localParts(d, tz).ymd;
  let k: string | null = null;
  for (const b of bs) if (b.key <= y) k = b.key;
  return k;
}

export async function getResultados(from: Date, to: Date, gran: Gran): Promise<Resultados> {
  const s = await getSettings();
  const cerr = await query<{ closed_at: Date; result_outcome: string; money_impact: string }>(
    `SELECT closed_at, result_outcome, money_impact FROM projects WHERE closed_at >= $1 AND closed_at < $2 AND status = 'hecho'`, [from, to]);
  const ent = await query<{ delivered_at: Date; started_at: Date | null; due_date: string | null }>(
    `SELECT delivered_at, started_at, due_date::text AS due_date FROM projects WHERE delivered_at >= $1 AND delivered_at < $2`, [from, to]);
  const emp = await query<{ n: number }>(`SELECT count(*)::int AS n FROM project_logs WHERE type='empuje' AND created_at >= $1 AND created_at < $2`, [from, to]);
  const imp = await query<{ impacto: string; total: number; cerrados: number }>(
    `SELECT money_impact AS impacto, count(*)::int AS total, count(*) FILTER (WHERE status='hecho')::int AS cerrados
     FROM projects WHERE status <> 'archivado' GROUP BY money_impact`);

  const outcomes = { cumplio: 0, parcial: 0, no_cumplio: 0, sin_medicion: 0 };
  for (const c of cerr) if (c.result_outcome in outcomes) outcomes[c.result_outcome as keyof typeof outcomes]++;
  const medidos = outcomes.cumplio + outcomes.parcial + outcomes.no_cumplio;
  const conInicio = ent.filter((e) => e.started_at);
  const dias = conInicio.length ? conInicio.reduce((a, e) => a + (new Date(e.delivered_at).getTime() - new Date(e.started_at!).getTime()) / DAY, 0) / conInicio.length : null;

  const puntualidad = { a_tiempo: 0, tarde: 0, sin_fecha: 0 };
  for (const e of ent) {
    if (!e.due_date) { puntualidad.sin_fecha++; continue; }
    if (localParts(new Date(e.delivered_at), s.timezone).ymd <= e.due_date) puntualidad.a_tiempo++; else puntualidad.tarde++;
  }
  const bs = buckets(from, to, gran, s.timezone);
  const serie = bs.map((b) => ({ ...b, cerrados: 0, entregados: 0 }));
  for (const c of cerr) { const k = enBucket(bs, new Date(c.closed_at), s.timezone); const b = serie.find((x) => x.key === k); if (b) b.cerrados++; }
  for (const e of ent) { const k = enBucket(bs, new Date(e.delivered_at), s.timezone); const b = serie.find((x) => x.key === k); if (b) b.entregados++; }

  const orden = ["alto", "medio", "bajo"];
  return {
    cerrados: cerr.length, entregados: ent.length, dias_entrega: dias, medidos, cumplieron: outcomes.cumplio,
    pct_cumplio: medidos ? outcomes.cumplio / medidos : null, empujes: emp[0]?.n ?? 0, serie, outcomes, puntualidad,
    porImpacto: orden.map((o) => imp.find((x) => x.impacto === o) ?? { impacto: o, total: 0, cerrados: 0 }),
  };
}
