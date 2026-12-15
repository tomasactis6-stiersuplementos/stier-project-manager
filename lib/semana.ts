// Qué pasó en la semana (lunes a viernes) y los datos del Resumen. Lo usan la página, el link público y el mail del viernes.
import { listarProyectos, listarMovimientos, type Movimiento as Mov, type Proyecto } from "./proyectos";
import { listarIdeas } from "./ideas";
import { getSettings } from "./settings";
import { ordenGravedad, hoyYmd } from "./reglas";
import { localParts, zonedTime } from "./time";

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const diaDe = (d: Date | string, tz: string) => DIAS[new Date(localParts(new Date(d), tz).ymd + "T12:00:00Z").getUTCDay()];
export const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

export type Logro = { id: number; title: string; quien: string | null; area: string | null; texto: string | null; dia: string; pasos: number; tipo: "entrego" | "arranco" | "retomo" | "avanzo" | "archivo" };

/** Lee el texto de un cambio de estado: "En curso → Hecho: nota" */
function leerCambio(body: string) {
  const m = body.match(/^(.+?) → ([^:(]+?)(?:\s*\(.*?\))?(?::\s*(.*))?$/);
  return m ? { desde: m[1].trim(), hasta: m[2].trim(), nota: m[3]?.trim() || null } : null;
}

/** Ordena lo que pasó en la semana: cada proyecto una sola vez, en lo más importante que le pasó */
export function analizarSemana(movs: Mov[], proyectos: Proyecto[], tz: string) {
  const proy = new Map(proyectos.map((p) => [p.id, p]));
  const logros = new Map<number, Logro>();
  const peso: Record<Logro["tipo"], number> = { entrego: 5, arranco: 4, retomo: 3, archivo: 2, avanzo: 1 };
  const porDia = [0, 0, 0, 0, 0];
  const nuevos: string[] = [];
  let pasos = 0, novedades = 0;
  const textoAvance = new Map<number, string>();

  for (const m of movs) { // del más nuevo al más viejo
    const dow = new Date(localParts(new Date(m.created_at), tz).ymd + "T12:00:00Z").getUTCDay();
    const creado = m.type === "decision" && m.body.startsWith("Se creó");
    if (dow >= 1 && dow <= 5 && !creado) porDia[dow - 1]++;
    if (creado) { if (!nuevos.includes(m.project_title)) nuevos.push(m.project_title); continue; }
    let tipo: Logro["tipo"] | null = null, texto: string | null = null;
    const esPaso = m.body.startsWith("Paso hecho: ");
    if (m.type === "decision") {
      const c = leerCambio(m.body);
      if (!c) continue;
      texto = c.nota;
      if (["Hecho", "En medición", "Rodaje"].includes(c.hasta)) tipo = "entrego";
      else if (c.hasta === "En curso") tipo = c.desde === "Sin movimiento" ? "retomo" : "arranco";
      else if (c.hasta === "Archivado") tipo = "archivo";
    } else if (m.type === "avance" || m.type === "empuje") {
      tipo = "avanzo";
      if (esPaso) pasos++;
      else { novedades++; if (m.type === "avance" && !textoAvance.has(m.project_id)) textoAvance.set(m.project_id, m.body); }
    } else if (m.type === "nota") novedades++;
    if (!tipo) continue;
    const p = proy.get(m.project_id);
    const prev = logros.get(m.project_id);
    if (!prev) {
      logros.set(m.project_id, { id: m.project_id, title: m.project_title, quien: p?.owner_name ?? null, area: p?.area_name ?? null, texto, dia: diaDe(m.created_at, tz), pasos: esPaso ? 1 : 0, tipo });
    } else {
      if (esPaso) prev.pasos++;
      if (peso[tipo] > peso[prev.tipo]) { prev.tipo = tipo; prev.texto = texto ?? prev.texto; prev.dia = diaDe(m.created_at, tz); }
    }
  }
  for (const l of logros.values()) {
    if (!l.texto && l.tipo !== "entrego") l.texto = textoAvance.get(l.id) ?? null;
    const p = proy.get(l.id);
    if (!l.texto && (l.tipo === "arranco" || l.tipo === "retomo") && p?.next_step) l.texto = `Paso actual: ${p.next_step}`;
  }
  const lista = [...logros.values()];
  return {
    entregados: lista.filter((l) => l.tipo === "entrego"),
    movimiento: lista.filter((l) => l.tipo !== "entrego").sort((a, b) => peso[b.tipo] - peso[a.tipo]),
    porDia, pasos, novedades, nuevos,
  };
}


const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export type Evento = { fecha: string; t: string; quien: string | null; p: Proyecto; tipo: "paso" | "entrega" | "medir" };
export type ParaMirar = { id: number; t: string; d: string; c: "rojo" | "ambar" };

/** Todo lo que muestra el Resumen de la semana */
export async function datosSemana(ahora = new Date()) {
  const [s, ps, ideas] = await Promise.all([getSettings(), listarProyectos(ahora), listarIdeas()]);
  const tz = s.timezone;
  const hoy = hoyYmd(tz, ahora);
  const enCurso = ps.filter((p) => p.status === "en_curso").sort(ordenGravedad);
  const quietos = enCurso.filter((p) => p.inactivo);
  const vencidos = enCurso.filter((p) => p.vencido);
  const fueraDeFecha = enCurso.filter((p) => p.fuera_de_fecha);
  const enMedicion = ps.filter((p) => p.status === "en_medicion");
  const nuevas = ideas.filter((i) => i.status === "nueva");
  const atrasadas = nuevas.filter((i) => i.atrasada);

  const limite = localParts(new Date(ahora.getTime() + 7 * 86400_000), tz).ymd;
  const agenda: Evento[] = [
    ...enCurso.filter((p) => p.next_step_due && p.next_step_due <= limite).map((p) => ({ fecha: p.next_step_due!, t: p.next_step || "Paso sin escribir", quien: p.next_step_owner_name ?? p.owner_name, p, tipo: "paso" as const })),
    ...enCurso.filter((p) => p.due_date && p.due_date <= limite).map((p) => ({ fecha: p.due_date!, t: "Entrega del proyecto", quien: p.owner_name, p, tipo: "entrega" as const })),
    ...enMedicion.filter((p) => p.review_date && p.review_date <= limite).map((p) => ({ fecha: p.review_date!, t: "Fin del rodaje", quien: p.owner_name, p, tipo: "medir" as const })),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 12);

  const t = localParts(ahora, tz);
  const hoyDow = new Date(hoy + "T12:00:00Z").getUTCDay();
  const atras = (hoyDow + 6) % 7;
  const lunes = zonedTime(t.year, t.month, t.day - atras, 0, 0, tz);
  const lunesYmd = localParts(lunes, tz).ymd;
  const viernesYmd = localParts(new Date(lunes.getTime() + 4 * 86400_000 + 12 * 3600_000), tz).ymd;
  const movs = await listarMovimientos(lunes, new Date(ahora.getTime() + 60_000), true, 300);
  const sem = analizarSemana(movs, ps, tz);
  const [, lm, ld] = lunesYmd.split("-").map(Number), [, vm, vd] = viernesYmd.split("-").map(Number);
  const rangoSemana = lm === vm ? `${ld} al ${vd} de ${MESES[vm - 1]}` : `${ld} de ${MESES[lm - 1]} al ${vd} de ${MESES[vm - 1]}`;
  const nE = sem.entregados.length, nA = sem.movimiento.filter((l) => l.tipo === "arranco").length, nV = sem.movimiento.filter((l) => l.tipo === "avanzo").length;
  const partes = [nE && `se ${nE === 1 ? "entregó" : "entregaron"} ${plural(nE, "proyecto", "proyectos")}`, nA && `${nA === 1 ? "arrancó" : "arrancaron"} ${nA}`, nV && `${nV === 1 ? "avanzó" : "avanzaron"} ${nV}`].filter(Boolean) as string[];
  const titular = partes.length ? `Esta semana ${partes.length > 1 ? partes.slice(0, -1).join(", ") + " y " + partes.at(-1) : partes[0]}.` : "Todavía no hay movimientos esta semana.";
  const mirar: ParaMirar[] = [
    ...quietos.map((p) => ({ id: p.id, t: p.title, d: `${p.dias_sin_tocar} días sin novedades`, c: (p.nivel === "critico" ? "rojo" : "ambar") as ParaMirar["c"] })),
    ...vencidos.filter((p) => !p.inactivo).map((p) => ({ id: p.id, t: p.title, d: `paso vencido: ${p.next_step ?? ""}`, c: "rojo" as const })),
    ...fueraDeFecha.filter((p) => !p.inactivo && !p.vencido).map((p) => ({ id: p.id, t: p.title, d: "se pasó la fecha de entrega", c: "rojo" as const })),
    ...enCurso.filter((p) => p.waiting_on && (p.dias_esperando ?? 0) >= s.aging_critical_days).map((p) => ({ id: p.id, t: p.title, d: `esperando a ${p.waiting_on} hace ${p.dias_esperando} días`, c: "ambar" as const })),
  ];
  const estadoGeneral = mirar.length ? plural(mirar.length, "cosa para mirar", "cosas para mirar") : "Todo al día";
  return { s, tz, ps, hoy, hoyDow, enCurso, enMedicion, quietos, vencidos, nuevas, atrasadas, agenda, sem, lunesYmd, viernesYmd, rangoSemana, titular, mirar, estadoGeneral };
}
