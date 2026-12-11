import Link from "next/link";
import { listarProyectos, listarMovimientos } from "../../lib/proyectos";
import { listarIdeas } from "../../lib/ideas";
import { getSettings } from "../../lib/settings";
import { resolvePeriodo } from "../../lib/periodos";
import { ordenGravedad, hoyYmd, diasEntre } from "../../lib/reglas";
import { localParts, zonedTime } from "../../lib/time";
import { LOG_LABEL } from "../../lib/etiquetas";
import { Tarjeta, Kpis, Vacio, cambio, n, fechaCorta, fechaDia } from "./ui";
import { Salud, Impacto, FechaPaso, Celda, ChipResultado, ChipEstado, Paso } from "./piezas";
import { SelectorPeriodo } from "./selector";

export const dynamic = "force-dynamic";

const dia = fechaDia;
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const TONO_LOG: Record<string, string> = { avance: "verde", empuje: "rojo", decision: "azul", freno: "rojo", nota: "gris" };

export default async function Resumen({ searchParams }: { searchParams: Promise<{ p?: string; desde?: string; hasta?: string }> }) {
  const sp = await searchParams;
  const [s, ps, ideas] = await Promise.all([getSettings(), listarProyectos(), listarIdeas()]);
  const tz = s.timezone;
  const ahora = new Date();
  const hoy = hoyYmd(tz, ahora);
  const per = resolvePeriodo({ p: sp.p || "30d", desde: sp.desde, hasta: sp.hasta }, tz);
  const entre = (v: Date | null, a: Date, b: Date) => Boolean(v && new Date(v) >= a && new Date(v) < b);

  const enCurso = ps.filter((p) => p.status === "en_curso").sort(ordenGravedad);
  const quietos = enCurso.filter((p) => p.inactivo);
  const criticos = quietos.filter((p) => p.nivel === "critico");
  const vencidos = enCurso.filter((p) => p.vencido);
  const fueraDeFecha = enCurso.filter((p) => p.fuera_de_fecha);
  const enMedicion = ps.filter((p) => p.status === "en_medicion");
  // Entregados: lo que pasó a medición o a hecho dentro del período
  const entregados = ps.filter((p) => (p.status === "en_medicion" || p.status === "hecho") && entre(p.delivered_at, per.from, per.to))
    .sort((a, b) => new Date(b.delivered_at!).getTime() - new Date(a.delivered_at!).getTime());
  const entregadosPrev = ps.filter((p) => (p.status === "en_medicion" || p.status === "hecho") && entre(p.delivered_at, per.prevFrom, per.prevTo)).length;
  const nuevas = ideas.filter((i) => i.status === "nueva");
  const atrasadas = nuevas.filter((i) => i.atrasada);

  // Esta semana: próximos pasos (vencidos y de los próximos 7 días), entregas de proyecto y revisiones de resultado
  const limite = localParts(new Date(ahora.getTime() + 7 * 86400_000), tz).ymd;
  const semana = [
    ...enCurso.filter((p) => p.next_step_due && p.next_step_due <= limite).map((p) => ({ fecha: p.next_step_due!, t: p.next_step || "Próximo paso sin escribir", quien: p.next_step_owner_name ?? p.owner_name, p, tipo: "paso" as const })),
    ...enCurso.filter((p) => p.due_date && p.due_date <= limite).map((p) => ({ fecha: p.due_date!, t: "Entrega del proyecto", quien: p.owner_name, p, tipo: "entrega" as const })),
    ...enMedicion.filter((p) => p.review_date && p.review_date <= limite).map((p) => ({ fecha: p.review_date!, t: `Medir: ${p.metric ?? "resultado"}`, quien: p.owner_name, p, tipo: "medir" as const })),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 10);
  const decididasSemana = ideas.filter((i) => i.triaged_at && diasEntre(i.triaged_at, ahora, tz) <= 7).length;
  const ymd = (d: Date) => localParts(new Date(d), tz).ymd;

  // ¿Qué se hizo esta semana? Desde el lunes de esta semana (lunes a viernes) hasta ahora
  const t = localParts(ahora, tz);
  const atras = (new Date(hoy + "T12:00:00Z").getUTCDay() + 6) % 7;
  const lunes = zonedTime(t.year, t.month, t.day - atras, 0, 0, tz);
  const lunesYmd = localParts(lunes, tz).ymd;
  const viernesYmd = localParts(new Date(lunes.getTime() + 4 * 86400_000 + 12 * 3600_000), tz).ymd;
  const hechos = await listarMovimientos(lunes, new Date(ahora.getTime() + 60_000), true, 300);
  const porProy = new Map<number, { id: number; title: string; items: typeof hechos }>();
  for (const m of hechos) {
    if (!porProy.has(m.project_id)) porProy.set(m.project_id, { id: m.project_id, title: m.project_title, items: [] });
    porProy.get(m.project_id)!.items.push(m);
  }
  const semanaHecha = [...porProy.values()];
  const cuenta = (tipo: string) => hechos.filter((m) => m.type === tipo).length;
  const entregadosSemana = ps.filter((p) => (p.status === "en_medicion" || p.status === "hecho") && p.delivered_at && new Date(p.delivered_at) >= lunes).length;

  return (
    <>
      {(criticos.length > 0 || vencidos.length > 0 || fueraDeFecha.length > 0) && (
        <div className="aviso rojo">
          <b>{[
            criticos.length && `${criticos.length} proyecto${criticos.length === 1 ? "" : "s"} sin movimiento hace ${s.aging_critical_days} días o más`,
            vencidos.length && `${vencidos.length} paso${vencidos.length === 1 ? "" : "s"} vencido${vencidos.length === 1 ? "" : "s"}`,
            fueraDeFecha.length && `${fueraDeFecha.length} proyecto${fueraDeFecha.length === 1 ? "" : "s"} fuera de fecha`,
          ].filter(Boolean).join(", ")}.</b>{" "}
          Son los primeros de la lista. <Link href="/proyectos?f=empujar">Ver para empujar hoy</Link>
        </div>
      )}
      {enCurso.length >= s.wip_limit && (
        <div className="aviso ambar"><b>Se llegó al límite sugerido: {enCurso.length} de {s.wip_limit} en curso.</b> Conviene terminar o archivar uno antes de arrancar otro.</div>
      )}

      <div className="titulo">
        <h1>Resumen</h1>
        <SelectorPeriodo per={per} base="/" sinGran />
      </div>
      <Kpis items={[
        { etq: "En curso", val: <>{enCurso.length}<small>de {s.wip_limit}</small></>, extra: enMedicion.length ? `${enMedicion.length} en medición` : "hoy" },
        { etq: "Entregados", val: n(entregados.length), delta: { v: cambio(entregados.length, entregadosPrev), vs: per.prevRango } },
        { etq: "Sin movimiento", val: n(quietos.length), extra: quietos.length ? quietos.map((p) => p.title).slice(0, 2).join(", ") + (quietos.length > 2 ? "…" : "") : "hoy" },
        { etq: "Ideas sin respuesta", val: n(nuevas.length), extra: atrasadas.length ? `${atrasadas.length} atrasada${atrasadas.length === 1 ? "" : "s"}` : undefined },
      ]} />

      <div className="dos-col" style={{ marginTop: 16 }}>
        <div className="pila">
          <section className="tarjeta">
            <div className="tarjeta-cab" style={{ paddingBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <h2 style={{ fontSize: 27 }}>En curso <span style={{ fontSize: 15, fontWeight: 400, color: "var(--texto-2)" }}>ordenado por lo más urgente</span></h2>
              <Link href="/proyectos" style={{ color: "var(--rojo-vivo)", fontSize: 14.5, fontWeight: 500 }}>Ver tablero</Link>
            </div>
            <div style={{ padding: "0 18px 18px" }}>
              <div className="tabla-marco">
                {enCurso.length === 0 ? (
                  <Vacio icono="proyecto" titulo="No hay proyectos en curso">Cuando pases un proyecto a en curso, acá vas a ver quién lo lleva, cuál es el próximo paso y si se está quedando quieto.</Vacio>
                ) : (
                  <table>
                    <thead><tr><th>Proyecto</th><th>Titular</th><th>Próximo paso</th><th>Fecha</th><th>Entrega</th><th>Estado</th></tr></thead>
                    <tbody>
                      {enCurso.map((p) => {
                        const h = `/proyectos/${p.id}`;
                        return (
                          <tr key={p.id} className="clic">
                            <Celda href={h} className="envuelve"><b>{p.title}</b><div className="sec"><Impacto v={p.money_impact} />{p.area_name && <span> · {p.area_name}</span>}</div></Celda>
                            <Celda href={h}>{p.owner_name ?? <span className="tenue">—</span>}</Celda>
                            <Celda href={h} className="envuelve paso"><Paso p={p} /></Celda>
                            <Celda href={h}><FechaPaso p={p} /></Celda>
                            <Celda href={h} className={p.fuera_de_fecha ? "vencida" : ""}>{p.due_date ? fechaCorta(p.due_date) : <span className="tenue">—</span>}</Celda>
                            <Celda href={h}><Salud p={p} /></Celda>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </section>

          <section className="tarjeta">
            <div className="tarjeta-cab" style={{ paddingBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <h2 style={{ fontSize: 27 }}>Entregados <span style={{ fontSize: 15, fontWeight: 400, color: "var(--texto-2)" }}>{per.titulo.toLowerCase()}</span></h2>
              <Link href="/resultados" style={{ color: "var(--rojo-vivo)", fontSize: 14.5, fontWeight: 500 }}>Ver resultados</Link>
            </div>
            <div style={{ padding: "0 18px 18px" }}>
              <div className="tabla-marco">
                {entregados.length === 0 ? (
                  <Vacio icono="grafico" titulo="Nada entregado en este período">Cuando pases un proyecto a medición o a hecho, aparece acá con lo que se logró. Probá con un período más largo.</Vacio>
                ) : (
                  <table>
                    <thead><tr><th>Proyecto</th><th>Titular</th><th>Entregado</th><th>Qué se logró</th><th>Resultado</th></tr></thead>
                    <tbody>
                      {entregados.map((p) => {
                        const h = `/proyectos/${p.id}`;
                        const cuando = ymd(p.delivered_at!);
                        return (
                          <tr key={p.id} className="clic">
                            <Celda href={h} className="envuelve"><b>{p.title}</b>{p.area_name && <div className="sec">{p.area_name}</div>}</Celda>
                            <Celda href={h}>{p.owner_name ?? <span className="tenue">—</span>}</Celda>
                            <Celda href={h}>{fechaCorta(cuando)}{p.due_date && <div className={`sec${p.due_date < cuando ? " vencida" : ""}`}>{p.due_date >= cuando ? "a tiempo" : "fuera de fecha"}</div>}</Celda>
                            <Celda href={h} className="envuelve paso">{p.actual_result ?? (p.metric ? <span className="tenue">Se mide: {p.metric}</span> : <span className="tenue">—</span>)}</Celda>
                            <Celda href={h}>{p.status === "hecho" ? <ChipResultado r={p.result_outcome} /> : <ChipEstado s={p.status} />}</Celda>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </section>

          <section className="tarjeta">
            <div className="tarjeta-cab" style={{ paddingBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
              <h2 style={{ fontSize: 27 }}>¿Qué se hizo esta semana? <span style={{ fontSize: 15, fontWeight: 400, color: "var(--texto-2)" }}>{dia(lunesYmd)} a {dia(viernesYmd)}</span></h2>
              <Link href="/proyectos?v=movimientos&m=todo&p=7d" style={{ color: "var(--rojo-vivo)", fontSize: 14.5, fontWeight: 500 }}>Ver movimientos</Link>
            </div>
            <div style={{ padding: "0 18px 18px" }} className="hecho-sem">
              {hechos.length === 0 ? (
                <Vacio icono="proyecto" titulo="Todavía no hay novedades esta semana">Los avances, empujes y cambios de estado que cargues desde el lunes aparecen acá, agrupados por proyecto.</Vacio>
              ) : (
                <>
                  <div className="cuentas">
                    <span className="chip chico verde">{cuenta("avance")} {cuenta("avance") === 1 ? "avance" : "avances"}</span>
                    <span className="chip chico">{cuenta("empuje")} {cuenta("empuje") === 1 ? "empuje" : "empujes"}</span>
                    <span className="chip chico azul">{cuenta("decision")} {cuenta("decision") === 1 ? "movimiento" : "movimientos"}</span>
                    {entregadosSemana > 0 && <span className="chip chico verde">{entregadosSemana} {entregadosSemana === 1 ? "entregado" : "entregados"}</span>}
                    <span className="chip chico">{semanaHecha.length} {semanaHecha.length === 1 ? "proyecto tocado" : "proyectos tocados"}</span>
                  </div>
                  {semanaHecha.map((g) => (
                    <div key={g.id} className="hecho-proy">
                      <h4><Link href={`/proyectos/${g.id}`}>{g.title}</Link><span className="sec">{g.items.length}</span></h4>
                      <ul>
                        {g.items.slice(0, 5).map((m) => {
                          const cambio = m.type === "decision";
                          const i = m.body.indexOf(":");
                          const texto = cambio ? (i > 0 ? `${m.body.slice(0, i)} — ${m.body.slice(i + 1).trim()}` : m.body) : m.body;
                          const d = localParts(new Date(m.created_at), tz);
                          return (
                            <li key={m.id}>
                              <span className={`tipo ${TONO_LOG[m.type] ?? "gris"}`}>{LOG_LABEL[m.type as keyof typeof LOG_LABEL]?.[0] ?? m.type}{m.type === "empuje" && m.contacted_name ? ` a ${m.contacted_name}` : ""}</span>
                              <span>{texto}</span>
                              <span className="cuando">{DIAS[new Date(d.ymd + "T12:00:00Z").getUTCDay()]} {String(d.hour).padStart(2, "0")}:{String(d.minute).padStart(2, "0")}</span>
                            </li>
                          );
                        })}
                        {g.items.length > 5 && <li><span /><Link href={`/proyectos/${g.id}`} className="sec">y {g.items.length - 5} más…</Link><span /></li>}
                      </ul>
                    </div>
                  ))}
                </>
              )}
            </div>
          </section>
        </div>

        <div className="pila">
          <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }}>Lo que viene</span>} sub="Vencidos y próximos 7 días" linea>
            {semana.length === 0 ? <p className="sec" style={{ margin: 0 }}>No hay pasos, entregas ni revisiones con fecha para los próximos 7 días.</p> : (
              <ul className="tiempo">
                {semana.map((e, i) => {
                  const vencido = e.fecha < hoy;
                  return (
                    <li key={i} style={{ paddingBottom: 12 }}>
                      <span className={`p chico ${vencido || e.tipo === "entrega" ? "" : e.tipo === "medir" ? "azul" : e.fecha === hoy ? "ambar" : "gris"}`} />
                      <Link href={`/proyectos/${e.p.id}`}>
                        <div className="t" style={{ fontWeight: 500 }}>{e.t}{e.quien && <span className="quien-paso"> · {e.quien}</span>}</div>
                        <div className="d">{vencido ? <span className="vencida">Venció el {dia(e.fecha)}</span> : e.fecha === hoy ? "Hoy" : dia(e.fecha)} · {e.p.title}</div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Tarjeta>

          <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }}>Ideas</span>} linea
            extra={<Link href="/ideas" style={{ color: "var(--rojo-vivo)", fontSize: 14.5, fontWeight: 500 }}>Ver todas</Link>}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
              {([["Nuevas", nuevas.length], ["En cola", ideas.filter((i) => i.status === "en_cola").length], ["Decididas", decididasSemana]] as const).map(([l, v]) => (
                <div key={l}><div style={{ color: "var(--texto-3)", fontSize: 13.5 }}>{l}</div><div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{n(v)}</div></div>
              ))}
            </div>
            <div className="sec" style={{ marginTop: 10 }}>"Decididas" cuenta las de los últimos 7 días.{atrasadas.length ? ` ${atrasadas.length} esperan respuesta hace más de ${s.idea_triage_days} días.` : ""}</div>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
