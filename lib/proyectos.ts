// Proyectos: lectura, alta, actualización, etiqueta de trabado y movimientos entre estados (con su log).
import { query, one } from "./db";
import { getSettings, type Settings } from "./settings";
import { exigir, type Rol } from "./permisos";
import { ACCION_LABEL, ESTADO_LABEL, ESTADOS, type Estado, type TipoLog } from "./etiquetas";
import { estancamiento, pasoVencido, diasEntre, faltantes, ocupaLugar, CUENTA_WIP, CAMPO_LABEL, type Nivel } from "./reglas";

export type Proyecto = {
  id: number; title: string; description: string | null; owner_id: number | null; owner_name: string | null;
  status: Estado; next_step: string | null; next_step_due: string | null;
  definition_of_done: string | null; money_impact: string; blocker: string | null; blocker_with: number | null; blocker_with_name: string | null;
  result_type: string | null; metric: string | null; baseline: string | null; target: string | null; actual_result: string | null;
  review_date: string | null; result_outcome: string | null; outcome_note: string | null;
  created_at: Date; started_at: Date | null; delivered_at: Date | null; closed_at: Date | null; last_update_at: Date;
  idea_id: number | null; idea_title: string | null; area_id: number | null; area_name: string | null;
  // calculados
  trabado: boolean; nivel: Nivel; dias_sin_tocar: number; dias_en_curso: number | null; vencido: boolean;
};

export type Log = { id: number; project_id: number; type: TipoLog; body: string; contacted_person_id: number | null; contacted_name: string | null; created_at: Date };
export type Movimiento = Log & { project_title: string; project_status: Estado };

const SELECT = `SELECT p.id, p.title, p.description, p.owner_id, o.name AS owner_name, p.status, p.next_step,
  p.next_step_due::text AS next_step_due, p.definition_of_done, p.money_impact, p.blocker, p.blocker_with, b.name AS blocker_with_name,
  p.result_type, p.metric, p.baseline, p.target, p.actual_result, p.review_date::text AS review_date, p.result_outcome, p.outcome_note,
  p.created_at, p.started_at, p.delivered_at, p.closed_at, p.last_update_at, p.idea_id, i.title AS idea_title, p.area_id, ar.name AS area_name
  FROM projects p LEFT JOIN people o ON o.id = p.owner_id LEFT JOIN people b ON b.id = p.blocker_with LEFT JOIN ideas i ON i.id = p.idea_id LEFT JOIN areas ar ON ar.id = p.area_id`;

function enriquecer(r: any, s: Settings, now = new Date()): Proyecto {
  const enCurso = r.status === "en_curso";
  const e = estancamiento(r.last_update_at, s, now);
  return {
    ...r,
    trabado: enCurso && Boolean(r.blocker),
    nivel: enCurso ? e.nivel : "normal",
    dias_sin_tocar: e.dias,
    dias_en_curso: r.started_at ? Math.max(0, diasEntre(r.started_at, r.delivered_at ?? now, s.timezone)) : null,
    vencido: enCurso && pasoVencido(r.next_step_due, s.timezone, now),
  };
}

export async function listarProyectos(now = new Date()): Promise<Proyecto[]> {
  const s = await getSettings();
  const rows = await query(`${SELECT} ORDER BY p.last_update_at DESC`);
  return rows.map((r) => enriquecer(r, s, now));
}

export async function obtenerProyecto(id: number, now = new Date()): Promise<Proyecto | null> {
  const s = await getSettings();
  const r = await one(`${SELECT} WHERE p.id = $1`, [id]);
  return r ? enriquecer(r, s, now) : null;
}

export async function logsDe(id: number): Promise<Log[]> {
  return query<Log>(`SELECT l.*, c.name AS contacted_name FROM project_logs l LEFT JOIN people c ON c.id = l.contacted_person_id
    WHERE l.project_id = $1 ORDER BY l.created_at DESC, l.id DESC`, [id]);
}

/** Log general: movimientos de estado y trabas (o toda la bitácora) de todos los proyectos */
export async function listarMovimientos(todo = false, limite = 150): Promise<Movimiento[]> {
  return query<Movimiento>(`SELECT l.*, c.name AS contacted_name, p.title AS project_title, p.status AS project_status
    FROM project_logs l JOIN projects p ON p.id = l.project_id LEFT JOIN people c ON c.id = l.contacted_person_id
    ${todo ? "" : "WHERE l.type IN ('decision', 'freno')"}
    ORDER BY l.created_at DESC, l.id DESC LIMIT $1`, [limite]);
}

/** Cuántos proyectos hay en curso contra el límite. En medición no cuenta. */
export async function cargaWip(): Promise<{ usados: number; limite: number; trabados: number }> {
  const s = await getSettings();
  const r = await one<{ usados: number; trabados: number }>(
    `SELECT count(*) FILTER (WHERE status='en_curso')::int AS usados,
            count(*) FILTER (WHERE status='en_curso' AND blocker IS NOT NULL)::int AS trabados FROM projects`);
  return { usados: r?.usados ?? 0, limite: s.wip_limit, trabados: r?.trabados ?? 0 };
}

async function log(projectId: number, type: TipoLog, body: string, contacted: number | null = null) {
  await query(`INSERT INTO project_logs(project_id, type, body, contacted_person_id) VALUES ($1,$2,$3,$4)`, [projectId, type, body, contacted]);
  await query(`UPDATE projects SET last_update_at = now() WHERE id = $1`, [projectId]);
}

const t = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v).trim(); return s || null; };

export type DatosAlta = {
  title: string; description?: string | null; owner_id?: number | null; money_impact?: string | null; definition_of_done?: string | null;
  next_step?: string | null; next_step_due?: string | null;
  result_type?: string | null; metric?: string | null; baseline?: string | null; target?: string | null; review_date?: string | null;
  idea_id?: number | null; area_id?: number | null;
};

const CAMPOS_EDITABLES = ["title", "description", "owner_id", "money_impact", "definition_of_done", "next_step", "next_step_due", "result_type", "metric", "baseline", "target", "review_date", "area_id"] as const;

export async function crearProyecto(rol: Rol, d: DatosAlta): Promise<number> {
  exigir(rol, "editar_proyecto");
  if (!t(d.title)) throw new Error("Falta el nombre del proyecto.");
  const r = await one<{ id: number }>(
    `INSERT INTO projects(title, description, owner_id, money_impact, definition_of_done, next_step, next_step_due, result_type, metric, baseline, target, review_date, idea_id, area_id)
     VALUES ($1,$2,$3,coalesce($4,'medio'),$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
    [t(d.title), t(d.description), d.owner_id ?? null, t(d.money_impact), t(d.definition_of_done), t(d.next_step), t(d.next_step_due),
      t(d.result_type), t(d.metric), t(d.baseline), t(d.target), t(d.review_date), d.idea_id ?? null, d.area_id ?? null]);
  await log(r!.id, "decision", d.idea_id ? "Se creó a partir de una idea y quedó en cola" : "Se creó y quedó en cola");
  return r!.id;
}

type Edicion = Partial<Omit<DatosAlta, "title">> & { title?: string | null };

/** Edita los datos generales (no el estado) */
export async function editarProyecto(rol: Rol, id: number, d: Edicion) {
  exigir(rol, "editar_proyecto");
  if ("title" in d && !t(d.title)) throw new Error("El proyecto necesita un nombre.");
  const sets: string[] = [], vals: unknown[] = [];
  for (const k of CAMPOS_EDITABLES) {
    if (!(k in d)) continue;
    vals.push(k === "owner_id" || k === "area_id" ? ((d as any)[k] ?? null) : k === "money_impact" ? (t(d.money_impact) ?? "medio") : t((d as any)[k]));
    sets.push(`${k} = $${vals.length}`);
  }
  if (!sets.length) return;
  vals.push(id);
  await query(`UPDATE projects SET ${sets.join(", ")}, last_update_at = now() WHERE id = $${vals.length}`, vals);
}

export type Actualizacion = {
  next_step?: string | null; next_step_due?: string | null;
  /** Etiqueta de trabado: true lo traba (pide qué y con quién), false lo destraba, undefined no la toca */
  trabado?: boolean; blocker?: string | null; blocker_with?: number | null;
  log_type?: TipoLog | null; log_body?: string | null; contacted_person_id?: number | null;
};

export type Resultado =
  | { ok: true; avisos?: string[] }
  | { ok: false; motivo: "faltan" | "no_existe"; mensaje: string; faltan?: string[] };

/** "Actualizar": qué pasó, próximo paso, fecha y la etiqueta de trabado, en un solo guardado */
export async function actualizarProyecto(rol: Rol, id: number, a: Actualizacion): Promise<Resultado> {
  exigir(rol, "editar_proyecto");
  const p = await obtenerProyecto(id);
  if (!p) return { ok: false, motivo: "no_existe", mensaje: "El proyecto no existe." };

  let blocker = p.blocker, blockerWith = p.blocker_with;
  if (a.trabado === true) {
    blocker = t(a.blocker) ?? p.blocker;
    blockerWith = a.blocker_with ?? p.blocker_with;
    const faltan = [!blocker && "blocker", !blockerWith && "blocker_with"].filter(Boolean) as string[];
    if (faltan.length) return { ok: false, motivo: "faltan", faltan, mensaje: `Para marcarlo trabado falta: ${faltan.map((f) => CAMPO_LABEL[f]).join(" y ")}.` };
  } else if (a.trabado === false) {
    blocker = null; blockerWith = null;
  }

  await query(`UPDATE projects SET next_step = $1, next_step_due = $2, blocker = $3, blocker_with = $4, last_update_at = now() WHERE id = $5`,
    [a.next_step === undefined ? p.next_step : t(a.next_step), a.next_step_due === undefined ? p.next_step_due : t(a.next_step_due), blocker, blockerWith, id]);

  if (blocker && (blocker !== p.blocker || blockerWith !== p.blocker_with)) {
    const quien = await one<{ name: string }>(`SELECT name FROM people WHERE id=$1`, [blockerWith]);
    await log(id, "freno", `${p.blocker ? "Sigue trabado" : "Se trabó"}${quien ? ` con ${quien.name}` : ""}: ${blocker}`, blockerWith);
  } else if (p.blocker && !blocker) {
    await log(id, "freno", "Se destrabó");
  }
  if (t(a.log_body)) await log(id, (a.log_type ?? "avance") as TipoLog, t(a.log_body)!, a.contacted_person_id ?? null);
  return { ok: true };
}

export type DatosMover = {
  /** Motivo o actualización que se escribe en el pop-up. Obligatorio para archivar. */
  nota?: string | null;
  owner_id?: number | null;
  next_step?: string | null; next_step_due?: string | null;
  /** Al pasar a medición: qué se va a mirar y cuándo (opcional) */
  metric?: string | null; review_date?: string | null;
  /** Al marcar hecho: qué se logró y cómo salió (opcional) */
  actual_result?: string | null; result_outcome?: string | null;
};

const ETQ = (s: Estado) => ESTADO_LABEL[s]?.[0] ?? s;

/**
 * Mueve un proyecto de estado. Se mueve libremente; solo se pide titular para pasar a en curso
 * y motivo para archivar. Cada movimiento queda en el log con lo que se escribió en el pop-up.
 */
export async function moverProyecto(rol: Rol, id: number, to: Estado, d: DatosMover = {}): Promise<Resultado> {
  exigir(rol, "editar_proyecto");
  if (!ESTADOS.includes(to)) return { ok: false, motivo: "no_existe", mensaje: "Estado desconocido." };
  const p = await obtenerProyecto(id);
  if (!p) return { ok: false, motivo: "no_existe", mensaje: "El proyecto no existe." };
  if (p.status === to) return { ok: true };

  const owner = d.owner_id ?? p.owner_id;
  const faltan = faltantes(to, { owner_id: owner, nota: d.nota });
  if (faltan.length) {
    return { ok: false, motivo: "faltan", faltan, mensaje: `Para ${ACCION_LABEL[to].toLowerCase()} falta: ${faltan.map((f) => CAMPO_LABEL[f]).join(", ")}.` };
  }
  const avisos: string[] = [];
  if (ocupaLugar(p.status, to)) {
    const w = await cargaWip();
    if (w.usados >= w.limite) avisos.push(`Ahora hay ${w.usados + 1} proyectos en curso y el límite es ${w.limite}. Conviene terminar o pausar alguno.`);
  }

  // Al marcar hecho sin decir cómo salió, queda como "entregado sin medir"
  const outcome = to === "hecho" ? (t(d.result_outcome) ?? p.result_outcome ?? "sin_medicion") : p.result_outcome;
  await query(
    `UPDATE projects SET status = $1, owner_id = $2,
       next_step = coalesce($3, next_step), next_step_due = coalesce($4::date, next_step_due),
       metric = coalesce($5, metric), review_date = coalesce($6::date, review_date),
       actual_result = coalesce($7, actual_result), result_outcome = $8,
       blocker = CASE WHEN $1 = 'en_curso' THEN blocker ELSE NULL END,
       blocker_with = CASE WHEN $1 = 'en_curso' THEN blocker_with ELSE NULL END,
       started_at = CASE WHEN $1 = 'en_curso' THEN coalesce(started_at, now()) ELSE started_at END,
       delivered_at = CASE WHEN $1 IN ('en_medicion', 'hecho') THEN coalesce(delivered_at, now()) WHEN $1 IN ('cola', 'en_curso') THEN NULL ELSE delivered_at END,
       closed_at = CASE WHEN $1 = 'hecho' THEN now() WHEN $1 = 'archivado' THEN closed_at ELSE NULL END,
       last_update_at = now()
     WHERE id = $9`,
    [to, owner ?? null, t(d.next_step), t(d.next_step_due), t(d.metric), t(d.review_date), t(d.actual_result), outcome, id]);

  const nota = t(d.nota);
  await log(id, "decision", `${ETQ(p.status)} → ${ETQ(to)}${nota ? `: ${nota}` : ""}`);

  // La idea de origen acompaña al proyecto cuando arranca
  if (to === "en_curso" && p.idea_id) await query(`UPDATE ideas SET status='en_desarrollo' WHERE id=$1 AND status <> 'en_desarrollo'`, [p.idea_id]);
  return { ok: true, avisos };
}

/** Registra una entrada de bitácora suelta */
export async function agregarLog(rol: Rol, id: number, type: TipoLog, body: string, contacted: number | null = null) {
  exigir(rol, "editar_proyecto");
  if (!t(body)) throw new Error("La entrada está vacía.");
  await log(id, type, t(body)!, contacted);
}

export { CUENTA_WIP };
