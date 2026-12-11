// Proyectos: lectura, alta, actualización y cambios de estado con sus validaciones.
import { query, one } from "./db";
import { getSettings, type Settings } from "./settings";
import { exigir, type Rol } from "./permisos";
import { ACCION_LABEL, ESTADO_LABEL, type Estado, type TipoLog } from "./etiquetas";
import { estancamiento, pasoVencido, diasEntre, faltantes, ocupaLugar, TRANSICIONES, CUENTA_WIP, CAMPO_LABEL, type Nivel } from "./reglas";

export type Proyecto = {
  id: number; title: string; description: string | null; owner_id: number | null; owner_name: string | null;
  status: Estado; phase: string | null; next_step: string | null; next_step_due: string | null;
  definition_of_done: string | null; money_impact: string; blocker: string | null; blocker_with: number | null; blocker_with_name: string | null;
  result_type: string | null; metric: string | null; baseline: string | null; target: string | null; actual_result: string | null;
  review_date: string | null; result_outcome: string | null; outcome_note: string | null;
  created_at: Date; started_at: Date | null; delivered_at: Date | null; closed_at: Date | null; last_update_at: Date;
  idea_id: number | null; idea_title: string | null;
  // calculados
  nivel: Nivel; dias_sin_tocar: number; dias_en_curso: number | null; vencido: boolean;
};

export type Log = { id: number; project_id: number; type: TipoLog; body: string; contacted_person_id: number | null; contacted_name: string | null; created_at: Date };

const SELECT = `SELECT p.id, p.title, p.description, p.owner_id, o.name AS owner_name, p.status, p.phase, p.next_step,
  p.next_step_due::text AS next_step_due, p.definition_of_done, p.money_impact, p.blocker, p.blocker_with, b.name AS blocker_with_name,
  p.result_type, p.metric, p.baseline, p.target, p.actual_result, p.review_date::text AS review_date, p.result_outcome, p.outcome_note,
  p.created_at, p.started_at, p.delivered_at, p.closed_at, p.last_update_at, p.idea_id, i.title AS idea_title
  FROM projects p LEFT JOIN people o ON o.id = p.owner_id LEFT JOIN people b ON b.id = p.blocker_with LEFT JOIN ideas i ON i.id = p.idea_id`;

function enriquecer(r: any, s: Settings, now = new Date()): Proyecto {
  const enCurso = CUENTA_WIP.includes(r.status);
  const e = estancamiento(r.last_update_at, s, now);
  return {
    ...r,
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

/** Cuántos lugares del límite están ocupados (activos + frenados). Los en medición no cuentan. */
export async function cargaWip(): Promise<{ usados: number; limite: number; activos: number; frenados: number }> {
  const s = await getSettings();
  const r = await one<{ activos: number; frenados: number }>(
    `SELECT count(*) FILTER (WHERE status='activo')::int AS activos, count(*) FILTER (WHERE status='frenado')::int AS frenados FROM projects`);
  const activos = r?.activos ?? 0, frenados = r?.frenados ?? 0;
  return { usados: activos + frenados, limite: s.wip_limit, activos, frenados };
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
  idea_id?: number | null;
};

const CAMPOS_EDITABLES = ["title", "description", "owner_id", "money_impact", "definition_of_done", "next_step", "next_step_due", "result_type", "metric", "baseline", "target", "review_date"] as const;

export async function crearProyecto(rol: Rol, d: DatosAlta): Promise<number> {
  exigir(rol, "editar_proyecto");
  if (!t(d.title)) throw new Error("Falta el nombre del proyecto.");
  const r = await one<{ id: number }>(
    `INSERT INTO projects(title, description, owner_id, money_impact, definition_of_done, next_step, next_step_due, result_type, metric, baseline, target, review_date, idea_id)
     VALUES ($1,$2,$3,coalesce($4,'medio'),$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
    [t(d.title), t(d.description), d.owner_id ?? null, t(d.money_impact), t(d.definition_of_done), t(d.next_step), t(d.next_step_due),
      t(d.result_type), t(d.metric), t(d.baseline), t(d.target), t(d.review_date), d.idea_id ?? null]);
  await log(r!.id, "decision", d.idea_id ? "Se creó a partir de una idea y quedó en cola" : "Se creó el proyecto en cola");
  return r!.id;
}

/** Edita los datos generales (no el estado) */
type Edicion = Partial<Omit<DatosAlta, "title">> & { title?: string | null };
export async function editarProyecto(rol: Rol, id: number, d: Edicion) {
  exigir(rol, "editar_proyecto");
  if ("title" in d && !t(d.title)) throw new Error("El proyecto necesita un nombre.");
  const sets: string[] = [], vals: unknown[] = [];
  for (const k of CAMPOS_EDITABLES) {
    if (!(k in d)) continue;
    vals.push(k === "owner_id" ? (d.owner_id ?? null) : k === "money_impact" ? (t(d.money_impact) ?? "medio") : t((d as any)[k]));
    sets.push(`${k} = $${vals.length}`);
  }
  if (!sets.length) return;
  vals.push(id);
  await query(`UPDATE projects SET ${sets.join(", ")}, last_update_at = now() WHERE id = $${vals.length}`, vals);
}

export type Actualizacion = {
  next_step?: string | null; next_step_due?: string | null; phase?: string | null;
  blocker?: string | null; blocker_with?: number | null;
  log_type?: TipoLog | null; log_body?: string | null; contacted_person_id?: number | null;
};

/**
 * El formulario "Actualizar": próximo paso, fecha, fase, freno y una entrada de bitácora en un solo guardado.
 * Si un proyecto activo recibe un freno completo, pasa a frenado; si uno frenado queda sin freno, vuelve a activo.
 */
export async function actualizarProyecto(rol: Rol, id: number, a: Actualizacion): Promise<Resultado> {
  exigir(rol, "editar_proyecto");
  const p = await obtenerProyecto(id);
  if (!p) return { ok: false, motivo: "no_existe", mensaje: "El proyecto no existe." };
  if (!["activo", "frenado"].includes(p.status) && (t(a.blocker) || a.phase)) {
    // Fuera de curso solo se registran paso y bitácora
    a = { ...a, blocker: undefined, blocker_with: undefined, phase: undefined };
  }
  const blocker = a.blocker === undefined ? p.blocker : t(a.blocker);
  const blockerWith = a.blocker_with === undefined ? p.blocker_with : a.blocker_with ?? null;
  let nuevoEstado: Estado = p.status;
  if (p.status === "activo" && blocker && blockerWith) nuevoEstado = "frenado";
  if (p.status === "frenado" && !blocker) nuevoEstado = "activo";
  if (p.status === "frenado" && blocker && !blockerWith) return { ok: false, motivo: "faltan", faltan: ["blocker_with"], mensaje: "Indicá con quién está trabado." };
  if (p.status === "activo" && blocker && !blockerWith) return { ok: false, motivo: "faltan", faltan: ["blocker_with"], mensaje: "Para marcarlo frenado indicá con quién está trabado." };

  await query(
    `UPDATE projects SET next_step = $1, next_step_due = $2, phase = $3, blocker = $4, blocker_with = $5, status = $6, last_update_at = now() WHERE id = $7`,
    [a.next_step === undefined ? p.next_step : t(a.next_step), a.next_step_due === undefined ? p.next_step_due : t(a.next_step_due),
      ["activo", "frenado"].includes(nuevoEstado) ? (a.phase === undefined ? p.phase : t(a.phase)) ?? "definiendo" : p.phase,
      nuevoEstado === "frenado" ? blocker : null, nuevoEstado === "frenado" ? blockerWith : null, nuevoEstado, id]);

  if (nuevoEstado !== p.status) {
    await log(id, "decision", nuevoEstado === "frenado" ? `Pasó a frenado: ${blocker}` : "Se destrabó y volvió a activo");
  }
  if (t(a.log_body)) await log(id, (a.log_type ?? "nota") as TipoLog, t(a.log_body)!, a.contacted_person_id ?? null);
  return { ok: true };
}

export type Resultado =
  | { ok: true; avisos?: string[] }
  | { ok: false; motivo: "faltan" | "limite" | "transicion" | "no_existe"; mensaje: string; faltan?: string[] };

export type DatosTransicion = Partial<Pick<Proyecto, "owner_id" | "blocker" | "blocker_with" | "result_type" | "metric" | "baseline" | "target" | "review_date" | "actual_result" | "result_outcome" | "outcome_note">> & {
  nota?: string | null;
  /** Proyecto a pausar para hacer lugar (límite de trabajo en curso) */
  pausar_id?: number | null;
};

/** Cambia el estado de un proyecto respetando las reglas. Si faltan datos o no hay lugar, no cambia nada y dice por qué. */
export async function cambiarEstado(rol: Rol, id: number, to: Estado, d: DatosTransicion = {}): Promise<Resultado> {
  exigir(rol, "editar_proyecto");
  const p = await obtenerProyecto(id);
  if (!p) return { ok: false, motivo: "no_existe", mensaje: "El proyecto no existe." };
  if (p.status === to) return { ok: true };
  if (!TRANSICIONES[p.status].includes(to)) {
    return { ok: false, motivo: "transicion", mensaje: `Un proyecto ${ESTADO_LABEL[p.status][0].toLowerCase()} no puede pasar a ${ESTADO_LABEL[to][0].toLowerCase()}.` };
  }
  // Se combinan los datos actuales con los que llegan en el formulario
  const pick = <K extends keyof DatosTransicion>(k: K) => (k in d ? (d[k] as any) : (p as any)[k]);
  const datos = {
    owner_id: pick("owner_id"), blocker: t(pick("blocker")), blocker_with: pick("blocker_with"),
    result_type: t(pick("result_type")), metric: t(pick("metric")), baseline: t(pick("baseline")), target: t(pick("target")),
    review_date: t(pick("review_date")), actual_result: t(pick("actual_result")), result_outcome: t(pick("result_outcome")), outcome_note: t(pick("outcome_note")),
  };
  const faltan = faltantes(to, datos);
  if (faltan.length) {
    return { ok: false, motivo: "faltan", faltan, mensaje: `Para ${ACCION_LABEL[to].toLowerCase()} falta: ${faltan.map((f) => CAMPO_LABEL[f]).join(", ")}.` };
  }
  let pausado: Proyecto | null = null;
  if (ocupaLugar(p.status, to)) {
    const w = await cargaWip();
    if (w.usados >= w.limite) {
      if (d.pausar_id) {
        pausado = await obtenerProyecto(d.pausar_id);
        if (!pausado || !CUENTA_WIP.includes(pausado.status)) return { ok: false, motivo: "limite", mensaje: "El proyecto elegido para pausar ya no está en curso." };
      } else {
        return { ok: false, motivo: "limite", mensaje: `Ya hay ${w.usados} de ${w.limite} proyectos en curso. Pausá uno para meter este.` };
      }
    }
  }
  if (pausado) {
    await query(`UPDATE projects SET status='pausado', phase=NULL, blocker=NULL, blocker_with=NULL, last_update_at=now() WHERE id=$1`, [pausado.id]);
    await log(pausado.id, "decision", `Se pausó para hacer lugar a «${p.title}»`);
  }

  const enCurso = to === "activo" || to === "frenado";
  await query(
    `UPDATE projects SET status=$1, owner_id=$2, blocker=$3, blocker_with=$4, result_type=$5, metric=$6, baseline=$7, target=$8, review_date=$9,
       actual_result=$10, result_outcome=$11, outcome_note=$12,
       phase = CASE WHEN $13 THEN coalesce(phase, 'definiendo') ELSE NULL END,
       started_at = CASE WHEN $1 = 'activo' THEN coalesce(started_at, now()) ELSE started_at END,
       delivered_at = CASE WHEN $1 = 'en_medicion' THEN now() WHEN $1 = 'activo' THEN NULL ELSE delivered_at END,
       closed_at = CASE WHEN $1 = 'cerrado' THEN now() ELSE closed_at END,
       last_update_at = now()
     WHERE id=$14`,
    [to, datos.owner_id ?? null, to === "frenado" ? datos.blocker : null, to === "frenado" ? datos.blocker_with : null,
      datos.result_type, datos.metric, datos.baseline, datos.target, datos.review_date,
      datos.actual_result, datos.result_outcome, datos.outcome_note, enCurso, id]);

  const texto: Record<Estado, string> = {
    cola: "Volvió a la cola", activo: p.status === "frenado" ? "Se destrabó y volvió a activo" : "Pasó a activo",
    frenado: `Pasó a frenado: ${datos.blocker}`, en_medicion: `Se entregó. Se mide ${datos.metric} el ${datos.review_date}`,
    cerrado: "Se cerró", pausado: "Se pausó", descartado: "Se descartó",
  };
  await log(id, "decision", texto[to] + (t(d.nota) ? `. ${t(d.nota)}` : ""));

  // La idea de origen acompaña al proyecto cuando arranca
  if (to === "activo" && p.idea_id) await query(`UPDATE ideas SET status='en_desarrollo' WHERE id=$1 AND status <> 'en_desarrollo'`, [p.idea_id]);

  const avisos: string[] = [];
  if (to === "activo" && !datos.baseline) avisos.push("Falta la línea base: sin línea base no vas a poder comparar el resultado.");
  return { ok: true, avisos };
}

/** Registra una entrada de bitácora suelta */
export async function agregarLog(rol: Rol, id: number, type: TipoLog, body: string, contacted: number | null = null) {
  exigir(rol, "editar_proyecto");
  if (!t(body)) throw new Error("La entrada está vacía.");
  await log(id, type, t(body)!, contacted);
}
