import Link from "next/link";
import { listarProyectos, listarMovimientos } from "../../lib/proyectos";
import { listarIdeas } from "../../lib/ideas";
import { getSettings } from "../../lib/settings";
import { resolvePeriodo } from "../../lib/periodos";
import { ordenGravedad, hoyYmd, diasEntre } from "../../lib/reglas";
import { localParts, zonedTime } from "../../lib/time";
import { LOG_LABEL } from "../../lib/etiquetas";
import { Tarjeta, Kpis, Vacio, cambio, n, fechaCorta, fechaDia } from "./ui";
import { Salud, FechaPaso, Celda, ChipEstado, Paso } from "./piezas";
import { SelectorPeriodo } from "./selector";
import { analizarSemana, TiraDias, Entregas, EnMovimiento, EnCurso, LoQueViene, plural } from "./semana";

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
  // Entregados: lo que pasó a rodaje o a hecho dentro del período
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
  ].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 12);
  const decididasSemana = ideas.filter((i) => i.triaged_at && diasEntre(i.triaged_at, ahora, tz) <= 7).length;
  const ymd = (d: Date) => localParts(new Date(d), tz).ymd;

  // ¿Qué se hizo esta semana? Desde el lunes de esta semana (lunes a viernes) hasta ahora
  const t = localParts(ahora, tz);
  const atras = (new Date(hoy + "T12:00:00Z").getUTCDay() + 6) % 7;
  const lunes = zonedTime(t.year, t.month, t.day - atras, 0, 0, tz);
  const lunesYmd = localParts(lunes, tz).ymd;
  const viernesYmd = localParts(new Date(lunes.getTime() + 4 * 86400_000 + 12 * 3600_000), tz).ymd;
  const hechos = await listarMovimientos(lunes, new Date(ahora.getTime() + 60_000), true, 300);
  const sem = analizarSemana(hechos, ps, tz);
  const hoyDow = new Date(hoy + "T12:00:00Z").getUTCDay();
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const [, lm, ld] = lunesYmd.split("-").map(Number), [, vm, vd] = viernesYmd.split("-").map(Number);
  const rangoSemana = lm === vm ? `${ld} al ${vd} de ${MESES[vm - 1]}` : `${ld} de ${MESES[lm - 1]} al ${vd} de ${MESES[vm - 1]}`;
  const nE = sem.entregados.length, nA = sem.movimiento.filter((l) => l.tipo === "arranco").length, nV = sem.movimiento.filter((l) => l.tipo === "avanzo").length;
  const partes = [nE && `se ${nE === 1 ? "entregó" : "entregaron"} ${plural(nE, "proyecto", "proyectos")}`, nA && `${nA === 1 ? "arrancó" : "arrancaron"} ${nA}`, nV && `${nV === 1 ? "avanzó" : "avanzaron"} ${nV}`].filter(Boolean) as string[];
  const titular = partes.length ? `Esta semana ${partes.length > 1 ? partes.slice(0, -1).join(", ") + " y " + partes.at(-1) : partes[0]}.` : "Todavía no hay movimientos esta semana.";
  const mirar = [
    ...quietos.map((p) => ({ id: p.id, t: p.title, d: `${p.dias_sin_tocar} días sin novedades`, c: p.nivel === "critico" ? "rojo" : "ambar" })),
    ...vencidos.filter((p) => !p.inactivo).map((p) => ({ id: p.id, t: p.title, d: `paso vencido: ${p.next_step ?? ""}`, c: "rojo" })),
    ...fueraDeFecha.filter((p) => !p.inactivo && !p.vencido).map((p) => ({ id: p.id, t: p.title, d: "se pasó la fecha de entrega", c: "rojo" })),
  ];
  const estadoGeneral = mirar.length ? `${plural(mirar.length, "cosa para mirar", "cosas para mirar")}` : "Todo al día";

  return (
    <div className="resumen">
      <header className="r-hero">
        <div className="r-eyebrow">Semana del {rangoSemana}</div>
        <h1 className="r-titular">{titular}</h1>
        <div className="r-sub">
          <span>{plural(enCurso.length, "proyecto en curso", "proyectos en curso")}{enMedicion.length ? ` · ${enMedicion.length} en rodaje` : ""}</span>
          <Link href={mirar.length ? "/proyectos?f=empujar" : "/proyectos"} className={`r-estado ${mirar.length ? "ambar" : "verde"}`}><i />{estadoGeneral}</Link>
        </div>
      </header>

      <section className="r-pulso">
        <div className="r-num"><b>{nE}</b><span>{nE === 1 ? "entregado" : "entregados"}</span><em>esta semana</em></div>
        <div className="r-num"><b>{sem.pasos}</b><span>{sem.pasos === 1 ? "paso hecho" : "pasos hechos"}</span><em>esta semana</em></div>
        <div className="r-num">
          <b>{enCurso.length}<small>/{s.wip_limit}</small></b><span>en curso</span>
          <div className="r-cupo">{Array.from({ length: s.wip_limit }, (_, k) => <i key={k} className={k < enCurso.length ? (quietos.length && k >= enCurso.length - quietos.length ? "ambar" : "lleno") : ""} />)}</div>
        </div>
        <Link href="/ideas" className="r-num"><b>{nuevas.length}</b><span>{nuevas.length === 1 ? "idea esperando" : "ideas esperando"}</span><em>{atrasadas.length ? `${atrasadas.length} hace más de ${s.idea_triage_days} días` : "respuesta"}</em></Link>
        <div className="r-num r-tira"><TiraDias porDia={sem.porDia} hoyDow={hoyDow} /><em>actividad por día</em></div>
      </section>

      <div className="r-grid">
        <div className="r-main">
          {(sem.entregados.length > 0 || sem.movimiento.length > 0) && (
            <section className="r-sec">
              <div className="r-sec-cab"><h2>Lo que se hizo</h2><Link href="/proyectos?v=movimientos&m=todo&p=7d">Ver el detalle →</Link></div>
              <Entregas items={sem.entregados} />
              <EnMovimiento items={sem.movimiento} />
              {sem.nuevos.length > 0 && <p className="r-nota">Se sumaron a la cola: {sem.nuevos.join(" · ")}</p>}
            </section>
          )}

          <section className="r-sec">
            <div className="r-sec-cab"><h2>En curso</h2><Link href="/proyectos">Ver tablero →</Link></div>
            {enCurso.length === 0 ? <p className="r-vacio">No hay proyectos en curso.</p> : <EnCurso proyectos={enCurso} hoy={hoy} />}
          </section>

          <section className="r-sec">
            <div className="r-sec-cab">
              <h2>Entregados <span>{per.titulo.toLowerCase()}</span></h2>
              <SelectorPeriodo per={per} base="/" sinGran />
            </div>
            {entregados.length === 0 ? <p className="r-vacio">Nada entregado en este período.</p> : (
              <div className="ent-lista">
                {entregados.map((p) => {
                  const cuando = ymd(p.delivered_at!);
                  const aTiempo = p.due_date ? p.due_date >= cuando : null;
                  return (
                    <Link key={p.id} href={`/proyectos?ver=${p.id}`} className="ent-fila">
                      <div className="ent-c">
                        <div className="ent-t">{p.title}</div>
                        <div className="ent-n">{p.actual_result ?? (p.status === "en_medicion" ? "En rodaje" : p.expected_result ? `Se esperaba: ${p.expected_result}` : "")}</div>
                      </div>
                      <span className="ent-q">{p.owner_name}</span>
                      <span className="ent-f">{fechaCorta(cuando).slice(0, 5)}</span>
                      {aTiempo !== null && <span className={`ent-chip ${aTiempo ? "verde" : "rojo"}`}>{aTiempo ? "a tiempo" : "fuera de fecha"}</span>}
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <aside className="r-side">
          {mirar.length > 0 && (
            <section className="r-sec r-mirar">
              <div className="r-sec-cab"><h2>Para mirar</h2><Link href="/proyectos?f=empujar">Empujar →</Link></div>
              {mirar.slice(0, 5).map((m, k) => (
                <Link key={k} href={`/proyectos?ver=${m.id}`} className="mirar-item"><i className={m.c} /><div><b>{m.t}</b><span>{m.d}</span></div></Link>
              ))}
            </section>
          )}
          <section className="r-sec">
            <div className="r-sec-cab"><h2>Lo que viene</h2><span className="r-sec-sub">7 días</span></div>
            <LoQueViene eventos={semana} hoy={hoy} />
          </section>
        </aside>
      </div>
    </div>
  );
}
