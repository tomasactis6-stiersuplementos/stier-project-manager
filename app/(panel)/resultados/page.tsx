import Link from "next/link";
import { getResultados } from "../../../lib/resultados";
import { resultadosEjemplo, TABLA_EJEMPLO } from "../../../lib/ejemplo";
import { listarProyectos } from "../../../lib/proyectos";
import { getSettings } from "../../../lib/settings";
import { resolvePeriodo, GRAN_POR } from "../../../lib/periodos";
import { IMPACTO_LABEL, lbl } from "../../../lib/etiquetas";
import { Tarjeta, Kpis, Barras, BarrasH, Numeros, Vacio, tip, cambio, cambioPts, pct, n } from "../ui";
import { ChipEstado } from "../piezas";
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

  // Tabla: en rodaje y terminados del período, con lo que se esperaba y la primera lectura
  type Fila = { id: number; title: string; status: string; expected_result: string | null; actual_result: string | null; metrics_url: string | null; owner_name: string | null };
  const tabla: Fila[] = ejemplo ? TABLA_EJEMPLO : (await listarProyectos())
    .filter((p) => p.status === "en_medicion" || (p.status === "hecho" && p.closed_at && new Date(p.closed_at) >= per.from && new Date(p.closed_at) < per.to))
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "en_medicion" ? -1 : 1));

  const tips = r.serie.map((b) => tip(b.titulo, [["Terminados", n(b.cerrados), "var(--serie-1)"], ["Entregados", n(b.entregados)]]));
  const o = r.puntualidad;
  const totalO = o.a_tiempo + o.tarde + o.sin_fecha;
  const conFecha = o.a_tiempo + o.tarde, conFechaPrev = rp.puntualidad.a_tiempo + rp.puntualidad.tarde;
  const pctATiempo = conFecha ? o.a_tiempo / conFecha : null, pctATiempoPrev = conFechaPrev ? rp.puntualidad.a_tiempo / conFechaPrev : null;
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
        { etq: "Entregados a tiempo", val: pct(pctATiempo), extra: conFecha ? `${o.a_tiempo} de ${conFecha} con fecha` : "ninguno con fecha", delta: { v: cambioPts(pctATiempo, pctATiempoPrev), tipo: "puntos", vs } },
        { etq: "Empujes registrados", val: n(r.empujes), delta: { v: cambio(r.empujes, rp.empujes), vs } },
      ]} />

      <div className="col-ancha" style={{ marginTop: 16 }}>
        <Tarjeta ejemplo={ejemplo} titulo={`Terminados ${GRAN_POR[per.gran]}`} sub="Proyectos que se terminaron. Pasá el mouse para ver cada período.">
          {vacio ? <div className="hueco-graf">Sin proyectos terminados en el período.</div> : (
            <>
              <Barras datos={r.serie.map((b) => ({ x: b.label, y: b.cerrados }))} alto={250} tips={tips} mostrarValor formato={(v) => String(Math.round(v))} />
              <Numeros cols={["Período", "Terminados", "Entregados"]} filas={r.serie.map((b) => [b.titulo, b.cerrados, b.entregados])} />
            </>
          )}
        </Tarjeta>
        <div className="pila">
          <Tarjeta ejemplo={ejemplo} titulo="¿Se entregó a tiempo?" sub="Entregas del período contra la fecha comprometida del proyecto.">
            {totalO === 0 ? <div className="hueco-graf">Cuando entregues proyectos, acá vas a ver cuántos llegaron a la fecha.</div> : (
              <>
                <BarrasH filas={[
                  { etq: "A tiempo", v: o.a_tiempo, total: totalO, color: "var(--verde)", extra: pct(o.a_tiempo / totalO) },
                  { etq: "Fuera de fecha", v: o.tarde, total: totalO, color: "var(--serie-1)", extra: pct(o.tarde / totalO) },
                  { etq: "Sin fecha", v: o.sin_fecha, total: totalO, color: "var(--eje)" },
                ]} />
                <Numeros cols={["Entrega", "Proyectos"]} filas={[["A tiempo", o.a_tiempo], ["Fuera de fecha", o.tarde], ["Sin fecha", o.sin_fecha]]} />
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

      <Tarjeta ejemplo={ejemplo} titulo="Qué se esperaba y qué pasó" sub="Proyectos en rodaje y terminados en el período. Los números de cada proyecto se siguen en su propio panel." className="tabla-resultados" cuerpo={false}>
        <div style={{ padding: "12px 18px 18px" }}>
          <div className="tabla-marco">
            {tabla.length === 0 ? <Vacio icono="grafico" titulo="Nada para mostrar todavía">Cuando entregues un proyecto, acá vas a ver lo que se esperaba y la primera lectura.</Vacio> : (
              <table>
                <thead><tr><th>Proyecto</th><th>Resultado esperado</th><th>Primera lectura</th><th>Panel</th><th>Estado</th></tr></thead>
                <tbody>
                  {tabla.map((p, k) => (
                    <tr key={`${p.id}-${k}`} className={p.id ? "clic" : ""}>
                      <td className="envuelve">{p.id ? <Link href={`/proyectos/${p.id}`}><b>{p.title}</b></Link> : <b>{p.title}</b>}{p.owner_name && <div className="sec">{p.owner_name}</div>}</td>
                      <td className="envuelve">{p.expected_result ?? <span className="tenue">Sin definir</span>}</td>
                      <td className="envuelve">{p.actual_result ?? <span className="tenue">{p.status === "en_medicion" ? "En rodaje" : "—"}</span>}</td>
                      <td>{p.metrics_url ? <a href={p.metrics_url} target="_blank" rel="noreferrer" className="enlace">Abrir ↗</a> : <span className="tenue">—</span>}</td>
                      <td><ChipEstado s={p.status as "hecho"} /></td>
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
