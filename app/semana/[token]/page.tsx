// Resumen de la semana de solo lectura, con link firmado: se comparte sin pedir contraseña.
import { notFound } from "next/navigation";
import { tokenResumenValido } from "../../../lib/auth";
import { datosSemana, plural } from "../../../lib/semana";
import { TiraDias, Entregas, EnMovimiento, EnCurso, LoQueViene } from "../../(panel)/semana";

export const dynamic = "force-dynamic";
export const metadata = { title: "STIER · Resumen de la semana", robots: { index: false } };

export default async function ResumenPublico({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await tokenResumenValido(token))) notFound();
  const d = await datosSemana();
  const { sem, s } = d;
  const nE = sem.entregados.length;
  return (
    <main className="pagina publico">
      <div className="resumen">
        <div className="pub-marca"><span className="marca-mini">P</span>STIER · Proyectos</div>
        <header className="r-hero">
          <div className="r-eyebrow">Semana del {d.rangoSemana}</div>
          <h1 className="r-titular">{d.titular}</h1>
          <div className="r-sub">
            <span>{plural(d.enCurso.length, "proyecto en curso", "proyectos en curso")}{d.enMedicion.length ? ` · ${d.enMedicion.length} en rodaje` : ""}</span>
            <span className={`r-estado ${d.mirar.length ? "ambar" : "verde"}`}><i />{d.estadoGeneral}</span>
          </div>
        </header>
        <section className="r-pulso">
          <div className="r-num"><b>{nE}</b><span>{nE === 1 ? "entregado" : "entregados"}</span><em>esta semana</em></div>
          <div className="r-num"><b>{sem.pasos}</b><span>{sem.pasos === 1 ? "paso hecho" : "pasos hechos"}</span><em>esta semana</em></div>
          <div className="r-num"><b>{d.enCurso.length}<small>/{s.wip_limit}</small></b><span>en curso</span></div>
          <div className="r-num"><b>{d.nuevas.length}</b><span>{d.nuevas.length === 1 ? "idea esperando" : "ideas esperando"}</span><em>respuesta</em></div>
          <div className="r-num r-tira"><TiraDias porDia={sem.porDia} hoyDow={d.hoyDow} /><em>actividad por día</em></div>
        </section>
        <div className="r-grid">
          <div className="r-main">
            {(sem.entregados.length > 0 || sem.movimiento.length > 0) && (
              <section className="r-sec"><div className="r-sec-cab"><h2>Lo que se hizo</h2></div><Entregas items={sem.entregados} /><EnMovimiento items={sem.movimiento} /></section>
            )}
            <section className="r-sec"><div className="r-sec-cab"><h2>En curso</h2></div>{d.enCurso.length ? <EnCurso proyectos={d.enCurso} hoy={d.hoy} /> : <p className="r-vacio">No hay proyectos en curso.</p>}</section>
          </div>
          <aside className="r-side">
            {d.mirar.length > 0 && (
              <section className="r-sec r-mirar"><div className="r-sec-cab"><h2>Para mirar</h2></div>
                {d.mirar.map((m, k) => <div key={k} className="mirar-item"><i className={m.c} /><div><b>{m.t}</b><span>{m.d}</span></div></div>)}
              </section>
            )}
            <section className="r-sec"><div className="r-sec-cab"><h2>Lo que viene</h2><span className="r-sec-sub">7 días</span></div><LoQueViene eventos={d.agenda} hoy={d.hoy} /></section>
          </aside>
        </div>
        <p className="pub-pie">Vista de solo lectura. <a href="/login">Entrar al sistema →</a></p>
      </div>
    </main>
  );
}
