import Link from "next/link";
import { getResultados } from "../../../lib/resultados";
import { resultadosEjemplo, TABLA_EJEMPLO } from "../../../lib/ejemplo";
import { listarProyectos } from "../../../lib/proyectos";
import { getSettings } from "../../../lib/settings";
import { resolvePeriodo, GRAN_POR } from "../../../lib/periodos";
import { IMPACTO_LABEL, lbl } from "../../../lib/etiquetas";
import { Tarjeta, Kpis, Barras, BarrasH, Numeros, Vacio, tip, cambio, cambioPts, pct, n, fechaCorta } from "../ui";
import { ChipEstado, ChipResultado } from "../piezas";
import { SelectorPeriodo } from "../selector";

export const dynamic = "force-dynamic";

const dias = (v: number | null) => (v === null ? "—" : `${Math.round(v)}`);

export default async function Resultados({ searchParams }: { searchParams: Promise<{ p?: string; desde?: string; hasta?: string; g?: string; ejemplo?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const per = resolvePeriodo({ ...sp, p: sp.p || "90d" }, s.timezone);
  const ejemplo = sp.ejemplo === "1";
  const [r, rp] = ejemplo
    ? [resultadosEjemplo(per.from, per.to, s.timezone, per.gran), resultadosEjemplo(per.prevFrom, per.prevTo, s.timezone, per.gran)]
    : await Promise.all([getResultados(per.from, per.to, per.gran), getResultados(per.prevFrom, per.prevTo, per.gran)]);
  const vacio = !ejemplo && r.cerrados === 0 && r.entregados === 0;
  const vs = per.prevRango;

  const base: Record<string, string> = per.preset === "personalizado" ? { p: "personalizado", desde: per.desde, hasta: per.hasta } : { p: per.preset };
  const extra: Record<string, string> = { ...(sp.g ? { g: per.gran } : {}), ...(ejemplo ? { ejemplo: "1" } : {}) };
  const hrefEjemplo = "/resultados?" + new URLSearchParams({ ...base, ...(sp.g ? { g: per.gran } : {}), ...(ejemplo ? {} : { ejemplo: "1" }) }).toString();

  // Tabla: en medición y cerrados del período, con esperado contra real
  const tabla = ejemplo ? TABLA_EJEMPLO : (await listarProyectos())
    .filter((p) => p.status === "en_medicion" || (p.status === "hecho" && p.closed_at && new Date(p.closed_at) >= per.from && new Date(p.closed_at) < per.to))
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "en_medicion" ? -1 : 1));

  const tips = r.serie.map((b) => tip(b.titulo, [["Terminados", n(b.cerrados), "var(--serie-1)"], ["Entregados", n(b.entregados)]]));
  const o = r.outcomes;
  const totalO = o.cumplio + o.parcial + o.no_cumplio + o.sin_medicion;
  const maxImp = Math.max(1, ...r.porImpacto.map((x) => x.total));

  return (
    <>
      <div className="titulo">
        <h1>Resultados</h1>
        <div className="acciones">
          <Link href={hrefEjemplo} className="interruptor ambar" scroll={false}>
            <input type="checkbox" readOnly checked={ejemplo} tabIndex={-1} style={{ pointerEvents: "none" }} />
            Ver con datos de ejemplo
          </Link>
          <SelectorPeriodo per={per} base="/resultados" extra={extra} />
        </div>
      </div>

      {ejemplo && <div className="aviso ambar"><b>Datos de ejemplo.</b> No son proyectos reales: sirven para ver cómo quedan los gráficos. Apagá el interruptor para volver a los datos de verdad.</div>}
      {vacio && <div className="aviso ambar">Todavía no se terminó ningún proyecto en este período. Los gráficos se llenan solos a medida que termines proyectos. Para ver cómo van a quedar, prendé <Link href={hrefEjemplo}><b>Ver con datos de ejemplo</b></Link>.</div>}

      <Kpis ejemplo={ejemplo} items={[
        { etq: "Terminados", val: n(r.cerrados), extra: r.entregados ? `${r.entregados} entregados` : undefined, delta: { v: cambio(r.cerrados, rp.cerrados), vs } },
        { etq: "Tiempo hasta entregar", val: <>{dias(r.dias_entrega)}<small>días promedio</small></>, delta: { v: r.dias_entrega !== null && rp.dias_entrega !== null ? cambio(r.dias_entrega, rp.dias_entrega) : null, mejorBaja: true, vs } },
        { etq: "Cumplió el objetivo", val: pct(r.pct_cumplio), extra: r.medidos ? `${r.cumplieron} de ${r.medidos} medidos` : "ninguno medido", delta: { v: cambioPts(r.pct_cumplio, rp.pct_cumplio), tipo: "puntos", vs } },
        { etq: "Empujes registrados", val: n(r.empujes), delta: { v: cambio(r.empujes, rp.empujes), vs } },
      ]} />

      <div className="col-ancha" style={{ marginTop: 16 }}>
        <Tarjeta ejemplo={ejemplo} titulo={`Terminados ${GRAN_POR[per.gran]}`} sub="Proyectos que se terminaron, con o sin medición. Pasá el mouse para ver cada período.">
          {vacio ? <div className="hueco-graf">Sin proyectos terminados en el período.</div> : (
            <>
              <Barras datos={r.serie.map((b) => ({ x: b.label, y: b.cerrados }))} alto={250} tips={tips} mostrarValor formato={(v) => String(Math.round(v))} />
              <Numeros cols={["Período", "Terminados", "Entregados"]} filas={r.serie.map((b) => [b.titulo, b.cerrados, b.entregados])} />
            </>
          )}
        </Tarjeta>
        <div className="pila">
          <Tarjeta ejemplo={ejemplo} titulo="Cómo salieron" sub="Cómo salieron los terminados en el período. Los que no se midieron cuentan aparte, sin penalizar.">
            {totalO === 0 ? <div className="hueco-graf">Cuando termines proyectos, acá vas a ver cuántos cumplieron lo que se esperaba.</div> : (
              <>
                <BarrasH filas={[
                  { etq: "Cumplió", v: o.cumplio, total: totalO, color: "var(--verde)", extra: pct(o.cumplio / totalO) },
                  { etq: "Parcial", v: o.parcial, total: totalO, color: "var(--ambar)", extra: pct(o.parcial / totalO) },
                  { etq: "No cumplió", v: o.no_cumplio, total: totalO, color: "var(--serie-1)", extra: pct(o.no_cumplio / totalO) },
                  { etq: "Sin medir", v: o.sin_medicion, total: totalO, color: "var(--eje)" },
                ]} />
                <Numeros cols={["Resultado", "Proyectos"]} filas={[["Cumplió", o.cumplio], ["Parcial", o.parcial], ["No cumplió", o.no_cumplio], ["Sin medir", o.sin_medicion]]} />
              </>
            )}
          </Tarjeta>
          <Tarjeta ejemplo={ejemplo} titulo="Por impacto en plata" sub="Todos los proyectos (menos archivados) y cuántos se terminaron.">
            {r.porImpacto.every((x) => x.total === 0) ? <div className="hueco-graf">Sin proyectos cargados.</div> : (
              <>
                <BarrasH filas={r.porImpacto.map((x) => ({ etq: lbl(IMPACTO_LABEL, x.impacto), v: x.total, total: maxImp, extra: `${x.cerrados} terminados`, color: x.impacto === "alto" ? "var(--serie-1)" : x.impacto === "medio" ? "var(--ambar)" : "var(--eje)" }))} />
                <Numeros cols={["Impacto", "Proyectos", "Terminados"]} filas={r.porImpacto.map((x) => [lbl(IMPACTO_LABEL, x.impacto), x.total, x.cerrados])} />
              </>
            )}
          </Tarjeta>
        </div>
      </div>

      <Tarjeta ejemplo={ejemplo} titulo="Esperado contra real" sub="Proyectos en medición y terminados en el período." className="tabla-resultados" cuerpo={false}>
        <div style={{ padding: "12px 18px 18px" }}>
          <div className="tabla-marco">
            {tabla.length === 0 ? <Vacio icono="grafico" titulo="Nada para comparar todavía">Cuando entregues un proyecto, acá vas a ver la línea base, el objetivo y lo que se logró.</Vacio> : (
              <table>
                <thead><tr><th>Proyecto</th><th>Métrica</th><th>Línea base</th><th>Objetivo</th><th>Real</th><th>Revisión</th><th>Resultado</th></tr></thead>
                <tbody>
                  {tabla.map((p, k) => (
                    <tr key={`${p.id}-${k}`} className={p.id ? "clic" : ""}>
                      <td className="envuelve">{p.id ? <Link href={`/proyectos/${p.id}`}><b>{p.title}</b></Link> : <b>{p.title}</b>}</td>
                      <td className="envuelve">{p.metric ?? "—"}</td>
                      <td className={p.baseline ? "" : "tenue"}>{p.baseline ?? "Sin dato"}</td>
                      <td>{p.target ?? "—"}</td>
                      <td>{p.actual_result ?? <span className="tenue">—</span>}</td>
                      <td className="tenue">{fechaCorta(p.review_date)}</td>
                      <td>{p.status === "en_medicion" ? <ChipEstado s="en_medicion" /> : <ChipResultado r={p.result_outcome} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </Tarjeta>
    </>
  );
}
