import { describe, it, expect, beforeEach } from "vitest";
import { __resetForTests, query, one } from "../lib/db";
import { saveSettings } from "../lib/settings";
import { crearProyecto, cambiarEstado, actualizarProyecto, obtenerProyecto, logsDe, cargaWip, agregarLog } from "../lib/proyectos";
import { crearIdea, convertirIdea, triarIdea, comentarIdea, listarIdeas, obtenerIdea } from "../lib/ideas";
import { guardarPersona } from "../lib/personas";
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
  return crearProyecto("admin", { title: titulo, owner_id: tomas, baseline: "10", ...extra });
}

describe("límite de trabajo en curso", () => {
  it("no deja activar si activos + frenados llegan al límite, y en medición no cuenta", async () => {
    await saveSettings({ wip_limit: 2 });
    const a = await nuevo("A"), b = await nuevo("B"), c = await nuevo("C");
    expect((await cambiarEstado("admin", a, "activo")).ok).toBe(true);
    expect((await cambiarEstado("admin", b, "activo")).ok).toBe(true);
    await cambiarEstado("admin", b, "frenado", { blocker: "Falta el diseño", blocker_with: seba });
    const r = await cambiarEstado("admin", c, "activo");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toBe("limite");
    expect((await cargaWip()).usados).toBe(2);

    // Al entregar A, deja de contar y C puede entrar
    await cambiarEstado("admin", a, "en_medicion", { result_type: "plata", metric: "Ventas", target: "20", review_date: "2027-01-10" });
    expect((await cambiarEstado("admin", c, "activo")).ok).toBe(true);
  });

  it("permite pausar uno para meter otro en el mismo paso", async () => {
    await saveSettings({ wip_limit: 1 });
    const a = await nuevo("A"), b = await nuevo("B");
    await cambiarEstado("admin", a, "activo");
    const r = await cambiarEstado("admin", b, "activo", { pausar_id: a });
    expect(r.ok).toBe(true);
    expect((await obtenerProyecto(a))!.status).toBe("pausado");
    expect((await obtenerProyecto(b))!.status).toBe("activo");
  });

  it("destrabar un frenado no pide lugar", async () => {
    await saveSettings({ wip_limit: 1 });
    const a = await nuevo("A");
    await cambiarEstado("admin", a, "activo");
    await cambiarEstado("admin", a, "frenado", { blocker: "x", blocker_with: seba });
    expect((await cambiarEstado("admin", a, "activo")).ok).toBe(true);
  });
});

describe("transiciones de estado", () => {
  it("activo exige titular y avisa si falta la línea base", async () => {
    const p = await crearProyecto("admin", { title: "Sin titular" });
    const r = await cambiarEstado("admin", p, "activo");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.faltan).toEqual(["owner_id"]);
    const r2 = await cambiarEstado("admin", p, "activo", { owner_id: valen });
    expect(r2.ok).toBe(true);
    if (r2.ok) expect(r2.avisos?.[0]).toMatch(/línea base/);
    const pr = (await obtenerProyecto(p))!;
    expect(pr.started_at).not.toBeNull();
    expect(pr.phase).toBe("definiendo");
  });

  it("frenado exige qué lo frena y con quién", async () => {
    const p = await nuevo("P");
    await cambiarEstado("admin", p, "activo");
    const r = await cambiarEstado("admin", p, "frenado", { blocker: "Esperando precios" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.faltan).toEqual(["blocker_with"]);
    expect((await cambiarEstado("admin", p, "frenado", { blocker: "Esperando precios", blocker_with: seba })).ok).toBe(true);
  });

  it("en medición exige tipo, métrica, objetivo y fecha de revisión, y guarda la fecha de entrega", async () => {
    const p = await nuevo("P");
    await cambiarEstado("admin", p, "activo");
    const r = await cambiarEstado("admin", p, "en_medicion", { metric: "Conversión" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.faltan).toEqual(["result_type", "target", "review_date"]);
    expect((await cambiarEstado("admin", p, "en_medicion", { result_type: "plata", metric: "Conversión", target: "2%", review_date: "2027-02-01" })).ok).toBe(true);
    const pr = (await obtenerProyecto(p))!;
    expect(pr.delivered_at).not.toBeNull();
    expect(pr.phase).toBeNull();
  });

  it("cerrar exige resultado real y si cumplió; sin medición pide nota", async () => {
    const p = await nuevo("P", { result_type: "plata", metric: "m", target: "t", review_date: "2027-01-01" });
    await cambiarEstado("admin", p, "activo");
    await cambiarEstado("admin", p, "en_medicion");
    expect((await cambiarEstado("admin", p, "cerrado", { result_outcome: "cumplio" })).ok).toBe(false);
    const sin = await cambiarEstado("admin", p, "cerrado", { result_outcome: "sin_medicion" });
    expect(sin.ok).toBe(false);
    if (!sin.ok) expect(sin.faltan).toEqual(["outcome_note"]);
    expect((await cambiarEstado("admin", p, "cerrado", { result_outcome: "sin_medicion", outcome_note: "Se cayó la medición de Tiendanube" })).ok).toBe(true);
    expect((await obtenerProyecto(p))!.closed_at).not.toBeNull();
  });

  it("rechaza saltos que no tienen sentido y registra cada cambio en la bitácora", async () => {
    const p = await nuevo("P");
    const r = await cambiarEstado("admin", p, "cerrado", { actual_result: "x", result_outcome: "cumplio" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toBe("transicion");
    await cambiarEstado("admin", p, "activo");
    const logs = await logsDe(p);
    expect(logs.filter((l) => l.type === "decision").map((l) => l.body)).toContain("Pasó a activo");
  });

  it("el formulario Actualizar frena y destraba con un solo guardado", async () => {
    const p = await nuevo("P");
    await cambiarEstado("admin", p, "activo");
    await actualizarProyecto("admin", p, { next_step: "Llamar a Correo", next_step_due: "2027-01-05", phase: "ejecutando", blocker: "Correo no responde", blocker_with: seba, log_type: "empuje", log_body: "Le escribí a Seba", contacted_person_id: seba });
    let pr = (await obtenerProyecto(p))!;
    expect(pr.status).toBe("frenado");
    expect(pr.phase).toBe("ejecutando");
    expect(pr.next_step_due).toBe("2027-01-05");
    expect((await logsDe(p)).some((l) => l.type === "empuje" && l.contacted_person_id === seba)).toBe(true);
    await actualizarProyecto("admin", p, { blocker: "" });
    pr = (await obtenerProyecto(p))!;
    expect(pr.status).toBe("activo");
    expect(pr.blocker).toBeNull();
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
    await cambiarEstado("admin", p, "activo");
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
    expect(faltantes("frenado", { blocker: " " })).toEqual(["blocker", "blocker_with"]);
    expect(faltantes("pausado", {})).toEqual([]);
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
    const p = (await obtenerProyecto(pid))!;
    expect(p.status).toBe("cola");
    expect(p.idea_id).toBe(id);
    let i = (await listarIdeas()).find((x) => x.id === id)!;
    expect(i.status).toBe("en_cola");
    expect(i.project_id).toBe(pid);
    expect(i.comentarios).toBe(1);
    expect(await convertirIdea("admin", id)).toBe(pid); // no duplica
    await cambiarEstado("admin", pid, "activo");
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
    await expect(cambiarEstado("viewer", p, "activo")).rejects.toBeInstanceOf(SinPermiso);
    await expect(actualizarProyecto("viewer", p, { next_step: "x" })).rejects.toBeInstanceOf(SinPermiso);
    const id = await crearIdea("viewer", { title: "Idea" });
    await expect(triarIdea("viewer", id, { status: "evaluada" })).rejects.toBeInstanceOf(SinPermiso);
    await expect(convertirIdea("viewer", id)).rejects.toBeInstanceOf(SinPermiso);
    await expect(guardarPersona("viewer", { name: "Otro" })).rejects.toBeInstanceOf(SinPermiso);
    expect((await obtenerProyecto(p))!.status).toBe("cola");
  });
});

describe("resultados", () => {
  it("cuenta cerrados, cumplimiento y empujes del período", async () => {
    const p = await nuevo("P", { result_type: "plata", metric: "m", target: "t", review_date: "2027-01-01" });
    await cambiarEstado("admin", p, "activo");
    await agregarLog("admin", p, "empuje", "Le pedí los precios a Seba", seba);
    await cambiarEstado("admin", p, "en_medicion");
    await cambiarEstado("admin", p, "cerrado", { actual_result: "u", result_outcome: "cumplio" });
    const r = await getResultados(haceDias(7), new Date(Date.now() + 60_000), "dia");
    expect(r.cerrados).toBe(1);
    expect(r.pct_cumplio).toBe(1);
    expect(r.empujes).toBe(1);
    expect(r.serie.reduce((a, b) => a + b.cerrados, 0)).toBe(1);
    expect((await one<{ n: number }>("SELECT count(*)::int n FROM project_logs WHERE project_id=$1", [p]))!.n).toBeGreaterThan(3);
  });
});
