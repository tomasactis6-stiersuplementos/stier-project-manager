import { describe, it, expect, beforeEach } from "vitest";
import { __resetForTests, query, one } from "../lib/db";
import { saveSettings } from "../lib/settings";
import { crearProyecto, moverProyecto, actualizarProyecto, retomarProyecto, obtenerProyecto, logsDe, cargaWip, agregarLog, listarMovimientos } from "../lib/proyectos";
import { crearIdea, convertirIdea, triarIdea, comentarIdea, listarIdeas, obtenerIdea } from "../lib/ideas";
import { guardarPersona } from "../lib/personas";
import { guardarArea, listarAreas } from "../lib/areas";
import { editarProyecto } from "../lib/proyectos";
import { estancamiento, pasoVencido, ideaAtrasada, diasEntre, faltantes } from "../lib/reglas";
import { puede, rutaPermitida, SinPermiso } from "../lib/permisos";
import { getResultados } from "../lib/resultados";

const TZ = "America/Argentina/Buenos_Aires";
const S = { aging_warning_days: 4, aging_critical_days: 7, idea_triage_days: 7, timezone: TZ };
const haceDias = (n: number) => new Date(Date.now() - n * 86400_000);

let tomas: number, seba: number, valen: number;

beforeEach(async () => {
  __resetForTests();
  await guardarPersona("admin", { name: "Tomás", role_label: "Project Manager" });
  await guardarPersona("admin", { name: "Seba", role_label: "Dueño" });
  await guardarPersona("admin", { name: "Valentín", role_label: "Programador" });
  const ps = await query<{ id: number; name: string }>("SELECT id, name FROM people ORDER BY id");
  [tomas, seba, valen] = ps.map((p) => p.id);
});

async function nuevo(titulo: string, extra: Record<string, unknown> = {}) {
  return crearProyecto("admin", { title: titulo, owner_id: tomas, baseline: "10", due_date: "2027-03-01", ...extra });
}

describe("límite de trabajo en curso", () => {
  it("es un aviso: deja pasar a en curso igual y en medición no cuenta", async () => {
    await saveSettings({ wip_limit: 1 });
    const a = await nuevo("A"), b = await nuevo("B");
    expect((await moverProyecto("admin", a, "en_curso")).ok).toBe(true);
    const r = await moverProyecto("admin", b, "en_curso");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.avisos?.[0]).toMatch(/límite es 1/);
    expect((await cargaWip()).usados).toBe(2);
    await moverProyecto("admin", a, "en_medicion");
    expect((await cargaWip()).usados).toBe(1);
  });
});

describe("movimientos de estado", () => {
  it("pasar a en curso pide titular y fecha del proyecto, y registra el arranque", async () => {
    const p = await crearProyecto("admin", { title: "Sin titular" });
    const r = await moverProyecto("admin", p, "en_curso");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.faltan).toEqual(["owner_id", "due_date"]);
    expect((await moverProyecto("admin", p, "en_curso", { owner_id: valen, due_date: "2027-02-01", nota: "Arranca con el bot" })).ok).toBe(true);
    const pr = (await obtenerProyecto(p))!;
    expect(pr.started_at).not.toBeNull();
    expect(pr.owner_id).toBe(valen);
    expect(pr.due_date).toBe("2027-02-01");
  });

  it("el próximo paso tiene su propio responsable y el titular sigue siendo el mismo", async () => {
    const p = await nuevo("Recontacto");
    await moverProyecto("admin", p, "en_curso");
    await actualizarProyecto("admin", p, { next_step: "Armar el flujo de n8n", next_step_owner: valen, log_type: "avance", log_body: "La app ya está armada" });
    const pr = (await obtenerProyecto(p))!;
    expect(pr.owner_id).toBe(tomas);
    expect(pr.next_step_owner_name).toBe("Valentín");
    expect((await logsDe(p)).some((l) => l.body.includes("a cargo de Valentín"))).toBe(true);
  });

  it("archivar pide motivo; lo demás se mueve libre y cada movimiento queda en el log con su motivo", async () => {
    const p = await nuevo("P");
    const r = await moverProyecto("admin", p, "archivado");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.faltan).toEqual(["nota"]);
    await moverProyecto("admin", p, "en_curso", { nota: "Prioridad de Seba" });
    await moverProyecto("admin", p, "cola");
    await moverProyecto("admin", p, "archivado", { nota: "Lo retomamos en marzo" });
    const decisiones = (await logsDe(p)).filter((l) => l.type === "decision").map((l) => l.body);
    expect(decisiones).toContain("En cola → En curso: Prioridad de Seba");
    expect(decisiones).toContain("En curso → En cola");
    expect(decisiones).toContain("En cola → Archivado: Lo retomamos en marzo");
    const movs = await listarMovimientos(haceDias(1), new Date(Date.now() + 60_000));
    expect(movs.filter((m) => m.project_id === p).length).toBeGreaterThanOrEqual(4);
  });

  it("medir es opcional: se puede marcar hecho sin métrica y queda como entregado sin medir", async () => {
    const p = await crearProyecto("admin", { title: "Recontacto", owner_id: tomas, due_date: "2027-01-10" });
    await moverProyecto("admin", p, "en_curso");
    expect((await moverProyecto("admin", p, "hecho", { nota: "Ya se recontacta todos los días" })).ok).toBe(true);
    const pr = (await obtenerProyecto(p))!;
    expect(pr.status).toBe("hecho");
    expect(pr.result_outcome).toBe("sin_medicion");
    expect(pr.closed_at).not.toBeNull();
    expect(pr.delivered_at).not.toBeNull();
  });

  it("en medición guarda qué mirar y cuándo, y al terminar se registra cómo salió", async () => {
    const p = await nuevo("P");
    await moverProyecto("admin", p, "en_curso");
    await moverProyecto("admin", p, "en_medicion", { metric: "Recontactos por semana", review_date: "2027-01-20" });
    let pr = (await obtenerProyecto(p))!;
    expect(pr.metric).toBe("Recontactos por semana");
    expect(pr.review_date).toBe("2027-01-20");
    expect(pr.closed_at).toBeNull();
    await moverProyecto("admin", p, "hecho", { actual_result: "45 por semana", result_outcome: "cumplio" });
    pr = (await obtenerProyecto(p))!;
    expect(pr.result_outcome).toBe("cumplio");
    expect(pr.actual_result).toBe("45 por semana");
  });

  it("sin movimiento es automático: en curso, quieto varios días y sin un paso programado", async () => {
    const p = await nuevo("P");
    await moverProyecto("admin", p, "en_curso");
    await query("UPDATE projects SET last_update_at = now() - interval '5 days' WHERE id=$1", [p]);
    let pr = (await obtenerProyecto(p))!;
    expect(pr.inactivo).toBe(true);
    expect(pr.nivel).toBe("advertencia");
    // Con un paso programado por delante no cuenta como inactivo
    await query("UPDATE projects SET next_step_due = (now() + interval '3 days')::date, last_update_at = now() - interval '9 days' WHERE id=$1", [p]);
    expect((await obtenerProyecto(p))!.inactivo).toBe(false);
    // Un paso vencido sí vuelve a contar
    await query("UPDATE projects SET next_step_due = (now() - interval '3 days')::date WHERE id=$1", [p]);
    pr = (await obtenerProyecto(p))!;
    expect(pr.inactivo).toBe(true);
    expect(pr.nivel).toBe("critico");
    // Retomarlo lo saca, con nota opcional
    await retomarProyecto("admin", p, "Valentín arranca el lunes");
    pr = (await obtenerProyecto(p))!;
    expect(pr.inactivo).toBe(false);
    expect((await logsDe(p))[0].body).toMatch(/^Sin movimiento → En curso.*Valentín arranca el lunes$/);
  });

  it("fuera de fecha: en curso con la fecha del proyecto vencida", async () => {
    const p = await nuevo("P", { due_date: "2020-01-01" });
    await moverProyecto("admin", p, "en_curso");
    expect((await obtenerProyecto(p))!.fuera_de_fecha).toBe(true);
  });
});

describe("estancamiento y vencimientos", () => {
  it("marca normal, advertencia y crítico según los días sin actualizar", () => {
    expect(estancamiento(haceDias(1), S).nivel).toBe("normal");
    expect(estancamiento(haceDias(4), S).nivel).toBe("advertencia");
    expect(estancamiento(haceDias(9), S)).toEqual({ nivel: "critico", dias: 9 });
  });

  it("cualquier cambio o entrada de bitácora reinicia el contador", async () => {
    const p = await nuevo("P");
    await moverProyecto("admin", p, "en_curso");
    await query("UPDATE projects SET last_update_at = now() - interval '10 days' WHERE id=$1", [p]);
    expect((await obtenerProyecto(p))!.nivel).toBe("critico");
    await agregarLog("admin", p, "avance", "Quedó el diseño");
    expect((await obtenerProyecto(p))!.nivel).toBe("normal");
  });

  it("próximo paso vencido es el de antes de hoy, en hora argentina", () => {
    const now = new Date("2026-12-11T02:00:00Z"); // 10/12 23:00 en Argentina
    expect(pasoVencido("2026-12-09", TZ, now)).toBe(true);
    expect(pasoVencido("2026-12-10", TZ, now)).toBe(false);
    expect(diasEntre("2026-12-01", now, TZ)).toBe(9);
  });

  it("faltantes es una regla pura", () => {
    expect(faltantes("archivado", { nota: " " })).toEqual(["nota"]);
    expect(faltantes("en_curso", { owner_id: 1 })).toEqual(["due_date"]);
    expect(faltantes("hecho", {})).toEqual([]);
  });
});

describe("ideas", () => {
  it("una idea nueva sin triar por más de N días queda atrasada", async () => {
    const id = await crearIdea("viewer", { title: "Packs para gimnasios", submitted_by: seba });
    await query("UPDATE ideas SET created_at = now() - interval '9 days' WHERE id=$1", [id]);
    expect((await obtenerIdea(id))!.atrasada).toBe(true);
    expect(ideaAtrasada({ status: "evaluada", created_at: haceDias(30) }, S).atrasada).toBe(false);
    await triarIdea("admin", id, { status: "evaluada", estimated_money_impact: "alto" });
    const i = (await obtenerIdea(id))!;
    expect(i.atrasada).toBe(false);
    expect(i.triaged_at).not.toBeNull();
  });

  it("descartar o pausar exige el motivo", async () => {
    const id = await crearIdea("viewer", { title: "TikTok Shop", submitted_by: seba });
    await expect(triarIdea("admin", id, { status: "descartada" })).rejects.toThrow(/motivo/);
    await triarIdea("admin", id, { status: "descartada", decision_note: "No está disponible en Argentina" });
    expect((await obtenerIdea(id))!.decision_note).toMatch(/Argentina/);
  });

  it("convertir crea el proyecto en cola, los vincula y la idea pasa a en desarrollo al activarlo", async () => {
    const id = await crearIdea("viewer", { title: "Recompra a 10 días", description: "Avisar antes de que se termine", submitted_by: seba });
    await comentarIdea("viewer", id, seba, "Arrancaría por creatina");
    const pid = await convertirIdea("admin", id, { owner_id: tomas });
    await query("UPDATE projects SET due_date = '2027-02-01' WHERE id=$1", [pid]);
    const p = (await obtenerProyecto(pid))!;
    expect(p.status).toBe("cola");
    expect(p.idea_id).toBe(id);
    let i = (await listarIdeas()).find((x) => x.id === id)!;
    expect(i.status).toBe("en_cola");
    expect(i.project_id).toBe(pid);
    expect(i.comentarios).toBe(1);
    expect(await convertirIdea("admin", id)).toBe(pid); // no duplica
    await moverProyecto("admin", pid, "en_curso");
    i = (await obtenerIdea(id))!;
    expect(i.status).toBe("en_desarrollo");
  });
});

describe("permisos", () => {
  it("el viewer ve, propone y comenta, pero no edita ni configura", async () => {
    expect(puede("viewer", "proponer_idea")).toBe(true);
    expect(puede("viewer", "comentar_idea")).toBe(true);
    expect(puede("viewer", "editar_proyecto")).toBe(false);
    expect(puede(null, "proponer_idea")).toBe(false);
    expect(rutaPermitida("viewer", "/configuracion")).toBe(false);
    expect(rutaPermitida("viewer", "/proyectos/nuevo")).toBe(false);
    expect(rutaPermitida("viewer", "/proyectos/3")).toBe(true);
    expect(rutaPermitida("admin", "/configuracion")).toBe(true);
  });

  it("las funciones de escritura rechazan al viewer aunque se llamen directo", async () => {
    await expect(crearProyecto("viewer", { title: "X" })).rejects.toBeInstanceOf(SinPermiso);
    const p = await nuevo("P");
    await expect(moverProyecto("viewer", p, "en_curso")).rejects.toBeInstanceOf(SinPermiso);
    await expect(actualizarProyecto("viewer", p, { next_step: "x" })).rejects.toBeInstanceOf(SinPermiso);
    const id = await crearIdea("viewer", { title: "Idea" });
    await expect(triarIdea("viewer", id, { status: "evaluada" })).rejects.toBeInstanceOf(SinPermiso);
    await expect(convertirIdea("viewer", id)).rejects.toBeInstanceOf(SinPermiso);
    await expect(guardarPersona("viewer", { name: "Otro" })).rejects.toBeInstanceOf(SinPermiso);
    expect((await obtenerProyecto(p))!.status).toBe("cola");
  });
});

describe("áreas", () => {
  it("vienen con un repertorio inicial editable, son opcionales y solo el admin las configura", async () => {
    const iniciales = await listarAreas();
    expect(iniciales.map((a) => a.name)).toContain("Logística");
    await guardarArea("admin", { name: "Producto" });
    const prod = (await listarAreas()).find((a) => a.name === "Producto")!;
    const p = await crearProyecto("admin", { title: "Sin área" });
    expect((await obtenerProyecto(p))!.area_id).toBeNull();
    await editarProyecto("admin", p, { area_id: prod.id });
    expect((await obtenerProyecto(p))!.area_name).toBe("Producto");
    await guardarArea("admin", { id: prod.id, name: "Producto", active: false });
    expect((await listarAreas(true)).some((a) => a.id === prod.id)).toBe(false);
    expect((await obtenerProyecto(p))!.area_name).toBe("Producto");
    await expect(guardarArea("viewer", { name: "X" })).rejects.toBeInstanceOf(SinPermiso);
  });
});

describe("resultados", () => {
  it("cuenta terminados, cumplimiento solo entre los medidos y empujes del período", async () => {
    const p = await nuevo("P");
    const q2 = await nuevo("Q");
    await moverProyecto("admin", p, "en_curso");
    await agregarLog("admin", p, "empuje", "Le pedí los precios a Seba", seba);
    await moverProyecto("admin", p, "hecho", { actual_result: "u", result_outcome: "cumplio" });
    await moverProyecto("admin", q2, "en_curso");
    await moverProyecto("admin", q2, "hecho");
    const r = await getResultados(haceDias(7), new Date(Date.now() + 60_000), "dia");
    expect(r.cerrados).toBe(2);
    expect(r.medidos).toBe(1);
    expect(r.pct_cumplio).toBe(1);
    expect(r.outcomes.sin_medicion).toBe(1);
    expect(r.empujes).toBe(1);
    expect(r.serie.reduce((a, b) => a + b.cerrados, 0)).toBe(2);
    expect((await one<{ n: number }>("SELECT count(*)::int n FROM project_logs WHERE project_id=$1", [p]))!.n).toBeGreaterThan(2);
  });
});

describe("pasos y paso actual unificados", () => {
  it("el paso actual es el primero sin tildar y avanza solo al tildarlo", async () => {
    const { agregarPaso, marcarPaso, listarPasos } = await import("../lib/proyectos");
    const p = await nuevo("Con pasos");
    const a = await agregarPaso("admin", p, "Armar el flujo");
    await agregarPaso("admin", p, "Probarlo con 20 carritos", { owner_id: valen });
    expect((await obtenerProyecto(p))!.next_step).toBe("Armar el flujo");
    await marcarPaso("admin", a, true);
    const pr = (await obtenerProyecto(p))!;
    expect(pr.next_step).toBe("Probarlo con 20 carritos");
    expect(pr.next_step_owner_name).toBe("Valentín");
    expect((await logsDe(p))[0].body).toBe("Paso hecho: Armar el flujo");
    expect((await listarPasos(p)).filter((x) => x.done)).toHaveLength(1);
  });
  it("responsable y fecha son opcionales, y editar el 'próximo paso' cambia el paso actual", async () => {
    const { listarPasos, marcarPaso } = await import("../lib/proyectos");
    const p = await nuevo("Sin responsables", { next_step: "Paso uno" });
    expect(await listarPasos(p)).toHaveLength(1);
    expect((await obtenerProyecto(p))!.next_step_owner).toBeNull();
    await actualizarProyecto("admin", p, { next_step: "Paso uno, corregido" });
    const ps = await listarPasos(p);
    expect(ps).toHaveLength(1);
    expect(ps[0].text).toBe("Paso uno, corregido");
    await marcarPaso("admin", ps[0].id, true);
    expect((await obtenerProyecto(p))!.next_step).toBeNull();
  });
});

describe("sin movimiento cuenta solo progreso real", () => {
  it("editar datos no saca a un proyecto de sin movimiento; cargar un avance sí", async () => {
    const p = await nuevo("Quieto", { owner_id: tomas, due_date: "2099-01-01" });
    await moverProyecto("admin", p, "en_curso");
    await query("UPDATE projects SET last_update_at = now() - interval '6 days' WHERE id=$1", [p]);
    await editarProyecto("admin", p, { title: "Quieto, renombrado", due_date: "2099-02-01" });
    expect((await obtenerProyecto(p))!.inactivo).toBe(true);
    await actualizarProyecto("admin", p, { log_type: "avance", log_body: "Se avanzó de verdad" });
    expect((await obtenerProyecto(p))!.inactivo).toBe(false);
  });
  it("esperando a alguien no cae en sin movimiento, y se limpia al responder", async () => {
    const { esperarProyecto } = await import("../lib/proyectos");
    const p = await nuevo("Espera", { owner_id: tomas, due_date: "2099-01-01" });
    await moverProyecto("admin", p, "en_curso");
    await esperarProyecto("admin", p, "proveedor de etiquetas");
    await query("UPDATE projects SET last_update_at = now() - interval '9 days', waiting_since = now() - interval '9 days' WHERE id=$1", [p]);
    let pr = (await obtenerProyecto(p))!;
    expect(pr.inactivo).toBe(false);
    expect(pr.waiting_on).toBe("proveedor de etiquetas");
    expect(pr.dias_esperando).toBe(9);
    await esperarProyecto("admin", p, null);
    pr = (await obtenerProyecto(p))!;
    expect(pr.waiting_on).toBeNull();
    expect((await logsDe(p))[0].body).toBe("Ya respondió proveedor de etiquetas (después de 9 días)");
  });
});
