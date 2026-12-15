import Link from "next/link";
import { resolvePeriodo } from "../../lib/periodos";
import { localParts } from "../../lib/time";
import { datosSemana, plural } from "../../lib/semana";
import { fechaCorta } from "./ui";
import { SelectorPeriodo } from "./selector";
import { TiraDias, Entregas, EnMovimiento, EnCurso, LoQueViene } from "./semana";

export const dynamic = "force-dynamic";


export default async function Resumen({ searchParams }: { searchParams: Promise<{ p?: string; desde?: string; hasta?: string }> }) {
  const sp = await searchParams;
  const d = await datosSemana();
  const { s, tz, ps, hoy, hoyDow, enCurso, enMedicion, quietos, nuevas, atrasadas, sem, rangoSemana, titular, mirar, estadoGeneral } = d;
  const semana = d.agenda;
  const per = resolvePeriodo({ p: sp.p || "30d", desde: sp.desde, hasta: sp.hasta }, tz);
  const entre = (v: Date | null, a: Date, b: Date) => Boolean(v && new Date(v) >= a && new Date(v) < b);
  // Entregados: lo que pasó a rodaje o a hecho dentro del período
  const entregados = ps.filter((p) => (p.status === "en_medicion" || p.status === "hecho") && entre(p.delivered_at, per.from, per.to))
    .sort((a, b) => new Date(b.delivered_at!).getTime() - new Date(a.delivered_at!).getTime());
  const ymd = (x: Date) => localParts(new Date(x), tz).ymd;
  const nE = sem.entregados.length;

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
