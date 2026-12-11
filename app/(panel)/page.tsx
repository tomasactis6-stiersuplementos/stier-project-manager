import Link from "next/link";
import { listarProyectos } from "../../lib/proyectos";
import { listarIdeas } from "../../lib/ideas";
import { getSettings } from "../../lib/settings";
import { ordenGravedad, hoyYmd, diasEntre } from "../../lib/reglas";
import { localParts } from "../../lib/time";
import { Tarjeta, Kpis, Vacio, cambio, n, fechaCorta } from "./ui";
import { Salud, Impacto, Fase, FechaPaso, Celda, ChipResultado, ChipEstado } from "./piezas";

export const dynamic = "force-dynamic";

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const dia = (ymd: string) => `${DIAS[new Date(ymd + "T12:00:00Z").getUTCDay()]} ${fechaCorta(ymd)}`;

export default async function Resumen() {
  const [s, ps, ideas] = await Promise.all([getSettings(), listarProyectos(), listarIdeas()]);
  const tz = s.timezone;
  const ahora = new Date();
  const hoy = hoyYmd(tz, ahora);
  const d30 = new Date(ahora.getTime() - 30 * 86400_000), d60 = new Date(ahora.getTime() - 60 * 86400_000);
  const entre = (v: Date | null, a: Date, b: Date) => Boolean(v && new Date(v) >= a && new Date(v) < b);

  const enCurso = ps.filter((p) => p.status === "activo" || p.status === "frenado").sort(ordenGravedad);
  const frenados = enCurso.filter((p) => p.status === "frenado");
  const criticos = enCurso.filter((p) => p.nivel === "critico");
  const vencidos = enCurso.filter((p) => p.vencido);
  const enMedicion = ps.filter((p) => p.status === "en_medicion");
  const cerrados = ps.filter((p) => entre(p.closed_at, d30, ahora)).length;
  const cerradosPrev = ps.filter((p) => entre(p.closed_at, d60, d30)).length;
  const nuevas = ideas.filter((i) => i.status === "nueva");
  const atrasadas = nuevas.filter((i) => i.atrasada);

  // Esta semana: próximos pasos (vencidos y de los próximos 7 días) y revisiones de resultado
  const limite = localParts(new Date(ahora.getTime() + 7 * 86400_000), tz).ymd;
  const semana = [
    ...enCurso.filter((p) => p.next_step_due && p.next_step_due <= limite).map((p) => ({ fecha: p.next_step_due!, t: p.next_step || "Próximo paso sin escribir", p, tipo: "paso" as const })),
    ...enMedicion.filter((p) => p.review_date && p.review_date <= limite).map((p) => ({ fecha: p.review_date!, t: `Medir: ${p.metric}`, p, tipo: "medir" as const })),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 8);

  const entregados = ps.filter((p) => p.delivered_at && (p.status === "en_medicion" || p.status === "cerrado"))
    .sort((a, b) => new Date(b.delivered_at!).getTime() - new Date(a.delivered_at!).getTime()).slice(0, 4);
  const decididasSemana = ideas.filter((i) => i.triaged_at && diasEntre(i.triaged_at, ahora, tz) <= 7).length;

  return (
    <>
      {(criticos.length > 0 || vencidos.length > 0) && (
        <div className="aviso rojo">
          <b>{[criticos.length && `${criticos.length} proyecto${criticos.length === 1 ? "" : "s"} sin tocar hace ${s.aging_critical_days} días o más`, vencidos.length && `${vencidos.length} próximo${vencidos.length === 1 ? "" : "s"} paso${vencidos.length === 1 ? "" : "s"} vencido${vencidos.length === 1 ? "" : "s"}`].filter(Boolean).join(" y ")}.</b>{" "}
          Son los primeros de la lista. <Link href="/proyectos?f=empujar">Ver para empujar hoy</Link>
        </div>
      )}
      {enCurso.length >= s.wip_limit && (
        <div className="aviso ambar"><b>Se llegó al límite: {enCurso.length} de {s.wip_limit} en curso.</b> Para arrancar otro proyecto hay que entregar, pausar o descartar uno.</div>
      )}

      <div className="linea-info">
        <span>Últimos 30 días</span>
        <Link href="/resultados">Ver resultados</Link>
      </div>
      <Kpis items={[
        { etq: "En curso", val: <>{enCurso.length}<small>de {s.wip_limit}</small></>, extra: enMedicion.length ? `${enMedicion.length} en medición` : undefined },
        { etq: "Cerrados", val: n(cerrados), delta: { v: cambio(cerrados, cerradosPrev), vs: "30 días anteriores" } },
        { etq: "Frenados", val: n(frenados.length), extra: frenados.length ? `${frenados.reduce((a, p) => a + p.dias_sin_tocar, 0)} días trabados en total` : undefined },
        { etq: "Ideas sin respuesta", val: n(nuevas.length), extra: atrasadas.length ? `${atrasadas.length} atrasada${atrasadas.length === 1 ? "" : "s"}` : undefined },
      ]} />

      <div className="dos-col" style={{ marginTop: 16 }}>
        <section className="tarjeta">
          <div className="tarjeta-cab" style={{ paddingBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 style={{ fontSize: 27 }}>En curso <span style={{ fontSize: 15, fontWeight: 400, color: "var(--texto-2)" }}>ordenado por lo más urgente</span></h2>
            <Link href="/proyectos?f=curso" style={{ color: "var(--rojo-vivo)", fontSize: 14.5, fontWeight: 500 }}>Ver todos</Link>
          </div>
          <div style={{ padding: "0 18px 18px" }}>
            <div className="tabla-marco">
              {enCurso.length === 0 ? (
                <Vacio icono="proyecto" titulo="No hay proyectos en curso">Cuando actives un proyecto, acá vas a ver quién lo lleva, cuál es el próximo paso y si se está trabando.</Vacio>
              ) : (
                <table>
                  <thead><tr><th>Proyecto</th><th>Titular</th><th>Fase</th><th>Próximo paso</th><th>Fecha</th><th className="num">Días</th><th>Estado</th></tr></thead>
                  <tbody>
                    {enCurso.map((p) => {
                      const h = `/proyectos/${p.id}`;
                      return (
                        <tr key={p.id} className="clic">
                          <Celda href={h} className="envuelve"><b>{p.title}</b><div className="sec"><Impacto v={p.money_impact} /></div></Celda>
                          <Celda href={h}>{p.owner_name ?? <span className="tenue">—</span>}</Celda>
                          <Celda href={h}><Fase v={p.phase} /></Celda>
                          <Celda href={h} className="envuelve paso">{p.status === "frenado" ? <span className="tenue">Trabado: {p.blocker}</span> : p.next_step ?? <span className="tenue">Sin próximo paso</span>}</Celda>
                          <Celda href={h}><FechaPaso p={p} /></Celda>
                          <Celda href={h} className="num"><span title="Días en curso">{p.dias_en_curso ?? "—"}</span></Celda>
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

        <div className="pila">
          <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }}>Esta semana</span>} linea>
            {semana.length === 0 ? <p className="sec" style={{ margin: 0 }}>No hay pasos ni revisiones con fecha para los próximos 7 días.</p> : (
              <ul className="tiempo">
                {semana.map((e, i) => {
                  const vencido = e.fecha < hoy;
                  return (
                    <li key={i} style={{ paddingBottom: 12 }}>
                      <span className={`p chico ${vencido ? "" : e.tipo === "medir" ? "azul" : e.fecha === hoy ? "ambar" : "gris"}`} />
                      <Link href={`/proyectos/${e.p.id}`}>
                        <div className="t" style={{ fontWeight: 500 }}>{e.t}</div>
                        <div className="d">{vencido ? <span className="vencida">Venció el {dia(e.fecha)}</span> : e.fecha === hoy ? "Hoy" : dia(e.fecha)} · {e.p.title}</div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Tarjeta>

          <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }}>Últimos entregados</span>} linea cuerpo={false}
            extra={<Link href="/resultados" style={{ color: "var(--rojo-vivo)", fontSize: 14.5, fontWeight: 500 }}>Ver todos</Link>}>
            {entregados.length === 0 ? <p className="sec" style={{ padding: "14px 18px", margin: 0 }}>Cuando entregues un proyecto, acá vas a ver qué se esperaba y qué se logró.</p> : entregados.map((p) => (
              <Link key={p.id} href={`/proyectos/${p.id}`} className="fila-lista">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                  <b>{p.title}</b>{p.status === "cerrado" ? <ChipResultado r={p.result_outcome} /> : <ChipEstado s={p.status} />}
                </div>
                <div className="sec">Esperado {p.target ?? "—"} · Real {p.actual_result ?? (p.review_date ? `se mide el ${fechaCorta(p.review_date)}` : "—")}</div>
              </Link>
            ))}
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
