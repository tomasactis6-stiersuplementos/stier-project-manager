import Link from "next/link";
import { PRESETS, GRAN_LABEL, type Periodo, type Gran } from "../../lib/periodos";
import { Fecha } from "./fecha";

/** Selector de período (estilo Tiendanube) + agrupación día / semana / mes. Funciona sin JavaScript. */
export function SelectorPeriodo({ per, base, extra = {}, sinGran }: { per: Periodo; base: string; extra?: Record<string, string>; sinGran?: boolean }) {
  const qs = (o: Record<string, string | undefined>) => {
    const all: Record<string, string> = { ...extra };
    for (const [k, v] of Object.entries(o)) if (v) all[k] = v;
    const s = new URLSearchParams(all).toString();
    return `${base}${s ? `?${s}` : ""}`;
  };
  const actual = per.preset === "personalizado" ? { p: "personalizado", desde: per.desde, hasta: per.hasta } : { p: per.preset };
  let grupo = -1;
  return (
    <div className="acciones">
      <details className="selector">
        <summary>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
          {per.titulo}{per.preset !== "personalizado" && <small>{per.rango}</small>}
        </summary>
        <div className="selector-pop">
          <div className="presets">
            {PRESETS.map((p) => {
              const sep = grupo !== -1 && p.grupo !== grupo; grupo = p.grupo;
              return (
                <span key={p.k} style={{ display: "contents" }}>
                  {sep && <hr />}
                  <Link href={qs({ p: p.k })} className={per.preset === p.k ? "activo" : ""} scroll={false}>{p.t}</Link>
                </span>
              );
            })}
          </div>
          <form method="get" action={base}>
            <h4>Personalizado</h4>
            <input type="hidden" name="p" value="personalizado" />
            {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <label className="campo">Desde<Fecha name="desde" defaultValue={per.desde} required /></label>
            <label className="campo">Hasta<Fecha name="hasta" defaultValue={per.hasta} required /></label>
            <button className="boton primario">Aplicar</button>
            <span className="sec">Se compara con el mismo largo de tiempo justo antes.</span>
          </form>
        </div>
      </details>
      {!sinGran && <div className="segmentos">
        {(["dia", "semana", "mes"] as Gran[]).map((g) => <Link key={g} href={qs({ ...actual, g })} className={per.gran === g ? "activo" : ""} scroll={false}>{GRAN_LABEL[g]}</Link>)}
      </div>}
    </div>
  );
}
