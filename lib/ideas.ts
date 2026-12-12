// Ideas: alta (cualquiera), comentarios, triaje y conversión en proyecto (admin).
import { query, one } from "./db";
import { getSettings } from "./settings";
import { exigir, type Rol } from "./permisos";
import { ideaAtrasada } from "./reglas";
import { crearProyecto, agregarPaso } from "./proyectos";
import type { EstadoIdea } from "./etiquetas";

export type Idea = {
  id: number; title: string; description: string | null; submitted_by: number | null; submitted_name: string | null;
  created_at: Date; status: EstadoIdea; estimated_money_impact: string | null; decision_note: string | null;
  triaged_at: Date | null; project_id: number | null; project_title: string | null; project_status: string | null;
  comentarios: number; atrasada: boolean; dias: number;
};
export type Comentario = { id: number; idea_id: number; person_id: number | null; person_name: string | null; body: string; created_at: Date };

const SELECT = `SELECT i.*, p.name AS submitted_name, pr.title AS project_title, pr.status AS project_status,
  (SELECT count(*) FROM idea_comments c WHERE c.idea_id = i.id)::int AS comentarios
  FROM ideas i LEFT JOIN people p ON p.id = i.submitted_by LEFT JOIN projects pr ON pr.id = i.project_id`;

export async function listarIdeas(now = new Date()): Promise<Idea[]> {
  const s = await getSettings();
  const rows = await query<any>(`${SELECT} ORDER BY i.created_at DESC`);
  return rows.map((r) => ({ ...r, ...ideaAtrasada(r, s, now) }));
}

export async function obtenerIdea(id: number, now = new Date()): Promise<Idea | null> {
  const s = await getSettings();
  const r = await one<any>(`${SELECT} WHERE i.id = $1`, [id]);
  return r ? { ...r, ...ideaAtrasada(r, s, now) } : null;
}

export async function comentariosDe(id: number): Promise<Comentario[]> {
  return query<Comentario>(`SELECT c.*, p.name AS person_name FROM idea_comments c LEFT JOIN people p ON p.id = c.person_id WHERE c.idea_id = $1 ORDER BY c.created_at, c.id`, [id]);
}

const t = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v).trim(); return s || null; };

export async function crearIdea(rol: Rol, d: { title: string; description?: string | null; submitted_by?: number | null }): Promise<number> {
  exigir(rol, "proponer_idea");
  if (!t(d.title)) throw new Error("Poné un título para la idea.");
  const r = await one<{ id: number }>(`INSERT INTO ideas(title, description, submitted_by) VALUES ($1,$2,$3) RETURNING id`, [t(d.title), t(d.description), d.submitted_by ?? null]);
  return r!.id;
}

export async function comentarIdea(rol: Rol, ideaId: number, personId: number | null, body: string) {
  exigir(rol, "comentar_idea");
  if (!t(body)) throw new Error("El comentario está vacío.");
  await query(`INSERT INTO idea_comments(idea_id, person_id, body) VALUES ($1,$2,$3)`, [ideaId, personId, t(body)]);
}

/** Triaje: estado, impacto estimado y nota. La nota es obligatoria al descartar o pausar. */
export async function triarIdea(rol: Rol, id: number, d: { status: EstadoIdea; estimated_money_impact?: string | null; decision_note?: string | null }) {
  exigir(rol, "triar_idea");
  if ((d.status === "descartada" || d.status === "pausada") && !t(d.decision_note)) {
    throw new Error(`Para dejarla ${d.status} escribí el motivo: es lo que va a ver quien la propuso.`);
  }
  if (d.status === "en_cola" || d.status === "en_desarrollo") {
    const i = await one<{ project_id: number | null }>(`SELECT project_id FROM ideas WHERE id=$1`, [id]);
    if (!i?.project_id) throw new Error("Para mandarla a la cola, convertila en proyecto.");
  }
  await query(
    `UPDATE ideas SET status=$1, estimated_money_impact=$2, decision_note=$3,
       triaged_at = CASE WHEN $1 = 'nueva' THEN NULL ELSE now() END WHERE id=$4`,
    [d.status, t(d.estimated_money_impact), t(d.decision_note), id]);
}

export type DatosAprobacion = {
  title?: string | null; description?: string | null; owner_id?: number | null; money_impact?: string | null;
  area_id?: number | null; due_date?: string | null; expected_result?: string | null; pasos?: string[];
};

/** Aprobar = crear el proyecto en la cola con los datos que se completan al aprobar, y vincularlo a la idea */
export async function convertirIdea(rol: Rol, id: number, extra: DatosAprobacion = {}): Promise<number> {
  exigir(rol, "triar_idea");
  const i = await one<any>(`SELECT * FROM ideas WHERE id=$1`, [id]);
  if (!i) throw new Error("La idea no existe.");
  if (i.project_id) return i.project_id;
  const pid = await crearProyecto(rol, {
    title: t(extra.title) ?? i.title, description: t(extra.description) ?? i.description, idea_id: id,
    owner_id: extra.owner_id ?? null, money_impact: extra.money_impact ?? i.estimated_money_impact ?? "medio",
    area_id: extra.area_id ?? null, due_date: t(extra.due_date), expected_result: t(extra.expected_result),
  });
  for (const x of extra.pasos ?? []) if (t(x)) await agregarPaso(rol, pid, x);
  await query(`UPDATE ideas SET status='en_cola', project_id=$1, triaged_at=coalesce(triaged_at, now()) WHERE id=$2`, [pid, id]);
  return pid;
}
