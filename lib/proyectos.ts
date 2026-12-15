// Proyectos: lectura, alta, actualización, etiqueta de trabado y movimientos entre estados (con su log).
import { query, one } from "./db";
import { getSettings, type Settings } from "./settings";
import { exigir, type Rol } from "./permisos";
import { ACCION_LABEL, ESTADO_LABEL, ESTADOS, type Estado, type TipoLog } from "./etiquetas";
import { sinMovimiento, pasoVencido, diasEntre, hoyYmd, faltantes, ocupaLugar, CUENTA_WIP, CAMPO_LABEL, type Nivel } from "./reglas";

export type Proyecto = {
  id: number; title: string; description: string | null; owner_id: number | null; owner_name: string | null;
  status: Estado; due_date: string | null; next_step: string | null; next_step_due: string | null; next_step_owner: number | null; next_step_owner_name: string | null;
  definition_of_done: string | null; money_impact: string; blocker: string | null; blocker_with: number | null; blocker_with_name: string | null;
  result_type: string | null; metric: string | null; baseline: string | null; target: string | null; actual_result: string | null;
  review_date: string | null; result_outcome: string | null; outcome_note: string | null;
  created_at: Date; started_at: Date | null; delivered_at: Date | null; closed_at: Date | null; last_update_at: Date;
  idea_id: number | null; idea_title: string | null; area_id: number | null; area_name: string | null;
  expected_result: string | null; metrics_url: string | null;
  pasos_total: number; pasos_hechos: number;
  waiting_on: string | null; waiting_since: Date | null; dias_esperando: number | null; queue_position: number | null;
  // calculados
  /** En curso, varios días sin novedades y sin un paso programado por delante (automático) */
  inactivo: boolean; nivel: Nivel; dias_sin_tocar: number; dias_en_curso: number | null; vencido: boolean;
  /** En curso y ya pasó la fecha del proyecto */
  fuera_de_fecha: boolean;
};

export type Log = { id: number; project_id: number; type: TipoLog; body: string; contacted_person_id: number | null; contacted_name: string | null; created_at: Date };
export type Movimiento = Log & { project_title: string; project_status: Estado };

const SELECT = `SELECT p.id, p.title, p.description, p.owner_id, o.name AS owner_name, p.status, p.due_date::text AS due_date, p.next_step,
  p.next_step_due::text AS next_step_due, p.next_step_owner, so.name AS next_step_owner_name, p.definition_of_done, p.money_impact, p.blocker, p.blocker_with, b.name AS blocker_with_name,
  p.result_type, p.metric, p.baseline, p.target, p.actual_result, p.review_date::text AS review_date, p.result_outcome, p.outcome_note,
  p.created_at, p.started_at, p.delivered_at, p.closed_at, p.last_update_at, p.idea_id, i.title AS idea_title, p.area_id, ar.name AS area_name, p.expected_result, p.metrics_url, p.waiting_on, p.waiting_since, p.queue_position,
  (SELECT count(*)::int FROM project_steps st WHERE st.project_id = p.id) AS pasos_total,
  (SELECT count(*)::int FROM project_steps st WHERE st.project_id = p.id AND st.done) AS pasos_hechos
  FROM projects p LEFT JOIN people o ON o.id = p.owner_id LEFT JOIN people b ON b.id = p.blocker_with LEFT JOIN ideas i ON i.id = p.idea_id LEFT JOIN areas ar ON ar.id = p.area_id LEFT JOIN people so ON so.id = p.next_step_owner`;

function enriquecer(r: any, s: Settings, now = new Date()): Proyecto {
  const enCurso = r.status === "en_curso";
  const m = sinMovimiento(r, s, now);
  return {
    ...r,
    inactivo: m.inactivo,
    nivel: m.nivel,
    dias_sin_tocar: m.dias,
    dias_esperando: r.waiting_on && r.waiting_since ? Math.max(0, diasEntre(r.waiting_since, now, s.timezone)) : null,
    dias_en_curso: r.started_at ? Math.max(0, diasEntre(r.started_at, r.delivered_at ?? now, s.timezone)) : null,
    vencido: enCurso && pasoVencido(r.next_step_due, s.timezone, now),
    fuera_de_fecha: enCurso && Boolean(r.due_date && r.due_date < hoyYmd(s.timezone, now)),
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

/** Log general: movimientos de estado (o toda la bitácora) de todos los proyectos, en un rango de fechas */
export async function listarMovimientos(desde: Date, hasta: Date, todo = false, limite = 400): Promise<Movimiento[]> {
  return query<Movimiento>(`SELECT l.*, c.name AS contacted_name, p.title AS project_title, p.status AS project_status
    FROM project_logs l JOIN projects p ON p.id = l.project_id LEFT JOIN people c ON c.id = l.contacted_person_id
    WHERE l.created_at >= $1 AND l.created_at < $2 ${todo ? "" : "AND l.type IN ('decision', 'freno')"}
    ORDER BY l.created_at DESC, l.id DESC LIMIT $3`, [desde, hasta, limite]);
}

/** Cuántos proyectos hay en curso contra el límite. Rodaje no cuenta. */
export async function cargaWip(): Promise<{ usados: number; limite: number }> {
  const s = await getSettings();
  const r = await one<{ usados: number }>(`SELECT count(*) FILTER (WHERE status='en_curso')::int AS usados FROM projects`);
  return { usados: r?.usados ?? 0, limite: s.wip_limit };
}

/** Anota en el historial. `cuenta` = si es progreso real (resetea "sin movimiento"); las notas automáticas no cuentan. */
async function log(projectId: number, type: TipoLog, body: string, contacted: number | null = null, cuenta = true) {
  await query(`INSERT INTO project_logs(project_id, type, body, contacted_person_id) VALUES ($1,$2,$3,$4)`, [projectId, type, body, contacted]);
  if (cuenta) await query(`UPDATE projects SET last_update_at = now() WHERE id = $1`, [projectId]);
}

const t = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v).trim(); return s || null; };

export type DatosAlta = {
  title: string; description?: string | null; owner_id?: number | null; money_impact?: string | null; definition_of_done?: string | null;
  due_date?: string | null; next_step?: string | null; next_step_due?: string | null; next_step_owner?: number | null;
  result_type?: string | null; metric?: string | null; baseline?: string | null; target?: string | null; review_date?: string | null;
  idea_id?: number | null; area_id?: number | null; expected_result?: string | null; metrics_url?: string | null; actual_result?: string | null;
};

const CAMPOS_EDITABLES = ["title", "description", "owner_id", "money_impact", "definition_of_done", "next_step", "next_step_due", "result_type", "metric", "baseline", "target", "review_date", "area_id", "due_date", "next_step_owner", "expected_result", "metrics_url", "actual_result"] as const;

export async function crearProyecto(rol: Rol, d: DatosAlta): Promise<number> {
  exigir(rol, "editar_proyecto");
  if (!t(d.title)) throw new Error("Falta el nombre del proyecto.");
  const r = await one<{ id: number }>(
    `INSERT INTO projects(title, description, owner_id, money_impact, definition_of_done, next_step, next_step_due, result_type, metric, baseline, target, review_date, idea_id, area_id, due_date, next_step_owner, expected_result)
     VALUES ($1,$2,$3,coalesce($4,'medio'),$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id`,
    [t(d.title), t(d.description), d.owner_id ?? null, t(d.money_impact), t(d.definition_of_done), t(d.next_step), t(d.next_step_due),
      t(d.result_type), t(d.metric), t(d.baseline), t(d.target), t(d.review_date), d.idea_id ?? null, d.area_id ?? null, t(d.due_date), d.next_step_owner ?? null, t(d.expected_result)]);
  if (t(d.next_step)) await fijarPasoActual(r!.id, { text: d.next_step, owner_id: d.next_step_owner ?? null, due_date: d.next_step_due ?? null });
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
    vals.push(k === "owner_id" || k === "area_id" || k === "next_step_owner" ? ((d as any)[k] ?? null) : k === "money_impact" ? (t(d.money_impact) ?? "medio") : t((d as any)[k]));
    sets.push(`${k} = $${vals.length}`);
  }
  if (!sets.length) return;
  vals.push(id);
  // Editar datos (nombre, área, fechas…) no es progreso: no toca last_update_at
  await query(`UPDATE projects SET ${sets.join(", ")} WHERE id = $${vals.length}`, vals);
  if ("next_step" in d || "next_step_owner" in d || "next_step_due" in d) {
    await fijarPasoActual(id, { text: d.next_step, owner_id: d.next_step_owner, due_date: d.next_step_due });
  }
}

export type Actualizacion = {
  next_step?: string | null; next_step_due?: string | null; next_step_owner?: number | null;
  log_type?: TipoLog | null; log_body?: string | null; contacted_person_id?: number | null;
};

export type Resultado =
  | { ok: true; avisos?: string[] }
  | { ok: false; motivo: "faltan" | "no_existe"; mensaje: string; faltan?: string[] };

/** "Actualizar": qué pasó, próximo paso, quién lo hace y para cuándo, en un solo guardado */
export async function actualizarProyecto(rol: Rol, id: number, a: Actualizacion): Promise<Resultado> {
  exigir(rol, "editar_proyecto");
  const p = await obtenerProyecto(id);
  if (!p) return { ok: false, motivo: "no_existe", mensaje: "El proyecto no existe." };
  const paso = a.next_step === undefined ? p.next_step : t(a.next_step);
  const responsable = a.next_step_owner === undefined ? p.next_step_owner : a.next_step_owner ?? null;
  if (a.next_step !== undefined || a.next_step_owner !== undefined || a.next_step_due !== undefined) {
    await fijarPasoActual(id, { text: a.next_step, owner_id: a.next_step_owner, due_date: a.next_step_due });
  }
  if (responsable && responsable !== p.next_step_owner && paso) {
    const quien = await one<{ name: string }>(`SELECT name FROM people WHERE id=$1`, [responsable]);
    if (quien && responsable !== p.owner_id) await log(id, "nota", `Próximo paso a cargo de ${quien.name}: ${paso}`, responsable, false);
  }
  if (t(a.log_body)) await log(id, (a.log_type ?? "avance") as TipoLog, t(a.log_body)!, a.contacted_person_id ?? null);
  return { ok: true };
}

/** Saca un proyecto de "sin movimiento" y lo vuelve a en curso, con una nota opcional de cómo se resolvió */
export async function retomarProyecto(rol: Rol, id: number, nota?: string | null): Promise<Resultado> {
  exigir(rol, "editar_proyecto");
  const p = await obtenerProyecto(id);
  if (!p) return { ok: false, motivo: "no_existe", mensaje: "El proyecto no existe." };
  await log(id, "decision", `Sin movimiento → En curso${p.dias_sin_tocar ? ` (después de ${p.dias_sin_tocar} días)` : ""}${t(nota) ? `: ${t(nota)}` : ""}`);
  return { ok: true };
}

export type DatosMover = {
  /** Motivo o actualización que se escribe en el pop-up. Obligatorio para archivar. */
  nota?: string | null;
  owner_id?: number | null; due_date?: string | null;
  next_step?: string | null; next_step_due?: string | null; next_step_owner?: number | null;
  /** Al pasar a medición: qué se va a mirar y cuándo (opcional) */
  metric?: string | null; review_date?: string | null;
  /** Al marcar hecho: primera lectura en texto y link al panel de métricas (opcional) */
  actual_result?: string | null; result_outcome?: string | null; metrics_url?: string | null;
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
  const due = t(d.due_date) ?? p.due_date;
  const faltan = faltantes(to, { owner_id: owner, due_date: due, nota: d.nota });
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
    `UPDATE projects SET status = $1, owner_id = $2, due_date = coalesce($10::date, due_date),
       next_step_owner = coalesce($11, next_step_owner),
       next_step = coalesce($3, next_step), next_step_due = coalesce($4::date, next_step_due),
       metric = coalesce($5, metric), review_date = coalesce($6::date, review_date),
       actual_result = coalesce($7, actual_result), result_outcome = $8, metrics_url = coalesce($12, metrics_url),
       blocker = CASE WHEN $1 = 'en_curso' THEN blocker ELSE NULL END,
       waiting_on = CASE WHEN $1 = 'en_curso' THEN waiting_on ELSE NULL END,
       waiting_since = CASE WHEN $1 = 'en_curso' THEN waiting_since ELSE NULL END,
       blocker_with = CASE WHEN $1 = 'en_curso' THEN blocker_with ELSE NULL END,
       started_at = CASE WHEN $1 = 'en_curso' THEN coalesce(started_at, now()) ELSE started_at END,
       delivered_at = CASE WHEN $1 IN ('en_medicion', 'hecho') THEN coalesce(delivered_at, now()) WHEN $1 IN ('cola', 'en_curso') THEN NULL ELSE delivered_at END,
       closed_at = CASE WHEN $1 = 'hecho' THEN now() WHEN $1 = 'archivado' THEN closed_at ELSE NULL END,
       last_update_at = now()
     WHERE id = $9`,
    [to, owner ?? null, t(d.next_step), t(d.next_step_due), t(d.metric), t(d.review_date), t(d.actual_result), outcome, id, t(d.due_date), d.next_step_owner ?? null, t(d.metrics_url)]);

  if (t(d.next_step) || d.next_step_owner !== undefined || t(d.next_step_due)) {
    await fijarPasoActual(id, { text: d.next_step ?? undefined, owner_id: d.next_step_owner, due_date: d.next_step_due ?? undefined });
  }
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

/** Después de un movimiento rápido: agrega una nota y, si se terminó, la primera lectura y el link al panel */
export async function completarMovimiento(rol: Rol, id: number, d: { nota?: string | null; actual_result?: string | null; metrics_url?: string | null }) {
  exigir(rol, "editar_proyecto");
  if (t(d.actual_result) || t(d.metrics_url)) {
    await query(`UPDATE projects SET actual_result = coalesce($2, actual_result), metrics_url = coalesce($3, metrics_url) WHERE id = $1`, [id, t(d.actual_result), t(d.metrics_url)]);
  }
  const partes = [t(d.nota), t(d.actual_result) && `Primera lectura: ${t(d.actual_result)}`].filter(Boolean);
  if (partes.length) await log(id, "nota", partes.join(" · "));
}

// ── Pasos: una sola secuencia. El paso actual es el primero sin tildar. ──
export type Paso = { id: number; project_id: number; text: string; done: boolean; position: number; owner_id: number | null; owner_name: string | null; due_date: string | null };
const SELECT_PASO = `SELECT st.id, st.project_id, st.text, st.done, st.position, st.owner_id, pe.name AS owner_name, st.due_date::text AS due_date
  FROM project_steps st LEFT JOIN people pe ON pe.id = st.owner_id`;

export async function listarPasos(projectId: number): Promise<Paso[]> {
  return query<Paso>(`${SELECT_PASO} WHERE st.project_id = $1 ORDER BY st.position, st.id`, [projectId]);
}

/** Copia el paso actual a projects.next_step* (lo usan las tarjetas, las reglas de "sin movimiento" y los resúmenes) */
export async function sincronizarPaso(projectId: number) {
  const st = await one<{ text: string; owner_id: number | null; due_date: string | null }>(
    `SELECT text, owner_id, due_date::text AS due_date FROM project_steps WHERE project_id = $1 AND NOT done ORDER BY position, id LIMIT 1`, [projectId]);
  await query(`UPDATE projects SET next_step = $2, next_step_owner = $3, next_step_due = $4::date WHERE id = $1`,
    [projectId, st?.text ?? null, st?.owner_id ?? null, st?.due_date ?? null]);
}

type CamposPaso = { text?: string | null; owner_id?: number | null; due_date?: string | null };

/** Cambia el paso actual (o lo crea si no hay ninguno pendiente). Lo usan los formularios viejos de "próximo paso". */
export async function fijarPasoActual(projectId: number, c: CamposPaso) {
  const actual = await one<{ id: number }>(`SELECT id FROM project_steps WHERE project_id = $1 AND NOT done ORDER BY position, id LIMIT 1`, [projectId]);
  if (actual) await cambiarPaso(actual.id, c);
  else if (t(c.text)) await insertarPaso(projectId, { ...c, text: t(c.text) });
  await sincronizarPaso(projectId);
}

async function insertarPaso(projectId: number, c: CamposPaso) {
  return one<{ id: number }>(
    `INSERT INTO project_steps(project_id, text, owner_id, due_date, position)
     VALUES ($1, $2, $3, $4::date, coalesce((SELECT max(position) + 1 FROM project_steps WHERE project_id = $1), 0)) RETURNING id`,
    [projectId, t(c.text)!.slice(0, 300), c.owner_id ?? null, t(c.due_date)]);
}

async function cambiarPaso(stepId: number, c: CamposPaso) {
  const sets: string[] = [], vals: unknown[] = [stepId];
  if (c.text !== undefined && t(c.text)) { vals.push(t(c.text)!.slice(0, 300)); sets.push(`text = $${vals.length}`); }
  if (c.owner_id !== undefined) { vals.push(c.owner_id ?? null); sets.push(`owner_id = $${vals.length}`); }
  if (c.due_date !== undefined) { vals.push(t(c.due_date)); sets.push(`due_date = $${vals.length}::date`); }
  if (sets.length) await query(`UPDATE project_steps SET ${sets.join(", ")} WHERE id = $1`, vals);
}

export async function agregarPaso(rol: Rol, projectId: number, text: string, extra: Omit<CamposPaso, "text"> = {}): Promise<number> {
  exigir(rol, "editar_proyecto");
  if (!t(text)) throw new Error("El paso está vacío.");
  const r = await insertarPaso(projectId, { ...extra, text });
  await sincronizarPaso(projectId);
  return r!.id;
}

export async function editarPaso(rol: Rol, stepId: number, c: CamposPaso) {
  exigir(rol, "editar_proyecto");
  const st = await one<{ project_id: number }>(`SELECT project_id FROM project_steps WHERE id = $1`, [stepId]);
  if (!st) return;
  await cambiarPaso(stepId, c);
  await sincronizarPaso(st.project_id);
}

/** Tildar un paso cuenta como avance: queda en el historial, saca al proyecto de "sin movimiento" y el siguiente pasa a ser el actual */
export async function marcarPaso(rol: Rol, stepId: number, done: boolean) {
  exigir(rol, "editar_proyecto");
  const st = await one<Paso>(`${SELECT_PASO} WHERE st.id = $1`, [stepId]);
  if (!st || st.done === done) return;
  await query(`UPDATE project_steps SET done = $2, done_at = CASE WHEN $2 THEN now() ELSE NULL END WHERE id = $1`, [stepId, done]);
  await sincronizarPaso(st.project_id);
  if (done) await log(st.project_id, "avance", `Paso hecho: ${st.text}`);
}

export async function borrarPaso(rol: Rol, stepId: number) {
  exigir(rol, "editar_proyecto");
  const st = await one<{ project_id: number }>(`DELETE FROM project_steps WHERE id = $1 RETURNING project_id`, [stepId]);
  if (st) await sincronizarPaso(st.project_id);
}

/** Cambia el orden: la lista de ids de pasos en el orden nuevo */
export async function ordenarPasos(rol: Rol, projectId: number, ids: number[]) {
  exigir(rol, "editar_proyecto");
  for (let i = 0; i < ids.length; i++) await query(`UPDATE project_steps SET position = $1 WHERE id = $2 AND project_id = $3`, [i, ids[i], projectId]);
  await sincronizarPaso(projectId);
}

/** Marca que el proyecto espera a alguien (o lo destilda con null). Mientras espera, no cae en "sin movimiento". */
export async function esperarProyecto(rol: Rol, id: number, quien: string | null) {
  exigir(rol, "editar_proyecto");
  const p = await obtenerProyecto(id);
  if (!p) throw new Error("El proyecto no existe.");
  const q = t(quien);
  if (q) {
    await query(`UPDATE projects SET waiting_on = $2, waiting_since = CASE WHEN waiting_on IS NULL THEN now() ELSE waiting_since END WHERE id = $1`, [id, q.slice(0, 80)]);
    if (q !== p.waiting_on) await log(id, "nota", `Esperando a ${q}`);
  } else if (p.waiting_on) {
    await query(`UPDATE projects SET waiting_on = NULL, waiting_since = NULL WHERE id = $1`, [id]);
    await log(id, "nota", `Ya respondió ${p.waiting_on}${p.dias_esperando ? ` (después de ${p.dias_esperando} días)` : ""}`);
  }
}

/** Orden manual de la cola: ids en el orden nuevo */
export async function ordenarCola(rol: Rol, ids: number[]) {
  exigir(rol, "editar_proyecto");
  for (let i = 0; i < ids.length; i++) await query(`UPDATE projects SET queue_position = $1 WHERE id = $2`, [i, ids[i]]);
}
