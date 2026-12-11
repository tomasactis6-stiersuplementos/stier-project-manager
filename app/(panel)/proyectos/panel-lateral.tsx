"use client";
// Panel lateral del tablero: al tocar una tarjeta se abre a la derecha, sin salir de la página.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { detalleAction } from "./actions";
import { FormActualizar, type MiniPersona, type MiniProyecto } from "./ventanas";
import { fechaCorta, diasHasta, relativo, hace } from "../ui";

type Detalle = NonNullable<Awaited<ReturnType<typeof detalleAction>>>;

export const ESTADOS_PANEL: { k: string; t: string }[] = [
  { k: "cola", t: "Cola" }, { k: "en_curso", t: "En curso" }, { k: "en_medicion", t: "Rodaje" }, { k: "hecho", t: "Hecho" }, { k: "archivado", t: "Archivado" },
];
const TIPO_LOG: Record<string, [string, string]> = { avance: ["Avance", "verde"], empuje: ["Empuje", "rojo"], decision: ["Movimiento", "azul"], freno: ["Freno", "ambar"], nota: ["Nota", "gris"] };

export function PanelLateral({ id, hoy, admin, personas, version, onClose, onMover }: {
  id: number; hoy: string; admin: boolean; personas: MiniPersona[]; version: number;
  onClose: () => void; onMover: (p: MiniProyecto, to: string) => void;
}) {
  const [d, setD] = useState<Detalle | null>(null);
  const [cerrando, setCerrando] = useState(false);
  const [error, setError] = useState(false);

  const cargar = useCallback(async () => {
    const r = await detalleAction(id);
    if (r) { setD(r); setError(false); } else setError(true);
  }, [id]);
  useEffect(() => { cargar(); }, [cargar, version]);

  // Cierre con animación de salida
  const cerrar = useCallback(() => { setCerrando(true); setTimeout(onClose, 200); }, [onClose]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".ventana-fondo")) cerrar(); };
    document.addEventListener("keydown", k);
    document.body.classList.add("sin-scroll");
    return () => { document.removeEventListener("keydown", k); document.body.classList.remove("sin-scroll"); };
  }, [cerrar]);

  const p = d?.p;
  const mini: MiniProyecto | null = p ? {
    id: p.id, title: p.title, status: p.status, owner_id: p.owner_id, due_date: p.due_date, next_step: p.next_step,
    next_step_due: p.next_step_due, next_step_owner: p.next_step_owner, metric: p.metric, review_date: p.review_date, actual_result: p.actual_result,
  } : null;
  const estadoVisible = p ? (p.inactivo ? "en_curso" : p.status) : null;

  return createPortal(
    <>
      <div className={`hoja-fondo${cerrando ? " sale" : ""}`} onMouseDown={cerrar} />
      <aside className={`hoja${cerrando ? " sale" : ""}`} role="dialog" aria-modal="true" aria-label={p?.title ?? "Proyecto"}>
        {!p ? (
          <div className="hoja-cuerpo"><div className="hoja-cargando">{error ? "No se pudo abrir el proyecto." : <><i /><i /><i /></>}</div></div>
        ) : (
          <>
            <div className="hoja-cab">
              <div style={{ minWidth: 0 }}>
                {p.area_name && <div className="hoja-area">{p.area_name}</div>}
                <h2>{p.title}</h2>
                <div className="sec">Lo lleva {p.owner_name ?? "nadie todavía"} · última novedad {hace(p.dias_sin_tocar)}</div>
              </div>
              <button type="button" className="hoja-x" onClick={cerrar} aria-label="Cerrar">×</button>
            </div>

            <div className="hoja-estados" role="tablist" aria-label="Estado">
              {ESTADOS_PANEL.map((e) => (
                <button key={e.k} type="button" role="tab" aria-selected={estadoVisible === e.k} data-col={e.k}
                  className={estadoVisible === e.k ? "activo" : ""} disabled={!admin || p.status === e.k}
                  onClick={() => mini && onMover(mini, e.k)}><i />{e.t}</button>
              ))}
            </div>

            <div className="hoja-cuerpo">
              {p.inactivo && <div className={`aviso ${p.nivel === "critico" ? "rojo" : "ambar"}`} style={{ margin: 0 }}><b>{p.dias_sin_tocar} días sin novedades.</b> Cargá un avance o arrastralo a En curso para retomarlo.</div>}
              {p.fuera_de_fecha && <div className="aviso rojo" style={{ margin: 0 }}><b>Se pasó la fecha del proyecto ({fechaCorta(p.due_date)}).</b></div>}

              {p.status === "en_curso" && (
                <section className="hoja-paso">
                  <div className="mini-etq">Próximo paso</div>
                  <div className="hoja-paso-t">{p.next_step ?? <span className="tenue">Sin definir</span>}</div>
                  <div className="mini-meta">
                    {p.next_step_owner_name && <span>→ {p.next_step_owner_name}</span>}
                    {p.next_step_due ? (() => { const n = diasHasta(p.next_step_due, hoy); return <span className={n < 0 ? "rojo" : n <= 1 ? "ambar" : ""}>{n < 0 ? "Venció" : "Para el"} {fechaCorta(p.next_step_due)} · {relativo(n)}</span>; })() : <span>Sin fecha</span>}
                  </div>
                </section>
              )}

              <dl className="hoja-datos">
                <dt>Titular</dt><dd>{p.owner_name ?? <span className="tenue">Sin titular</span>}</dd>
                <dt>Entrega</dt><dd>{p.due_date ? <>{fechaCorta(p.due_date)} <span className={`sec${p.fuera_de_fecha ? " vencida" : ""}`}>· {relativo(diasHasta(p.due_date, hoy))}</span></> : <span className="tenue">Sin fecha</span>}</dd>
                {p.area_name && <><dt>Área</dt><dd>{p.area_name}</dd></>}
                {p.definition_of_done && <><dt>Terminado es</dt><dd>{p.definition_of_done}</dd></>}
                <dt>Resultado esperado</dt><dd>{p.expected_result ?? <span className="tenue">Sin definir</span>}</dd>
                {(p.status === "en_medicion" || p.status === "hecho") && <><dt>Primera lectura</dt><dd>{p.actual_result ?? <span className="tenue">{p.status === "en_medicion" ? `En rodaje${p.review_date ? ` hasta el ${fechaCorta(p.review_date)}` : ""}` : "Sin cargar"}</span>}</dd></>}
                {p.metrics_url && <><dt>Métricas</dt><dd><a href={p.metrics_url} target="_blank" rel="noreferrer" className="enlace">Abrir panel ↗</a></dd></>}
                {p.idea_title && <><dt>Vino de la idea</dt><dd>{p.idea_title}</dd></>}
              </dl>
              {p.description && <p className="hoja-desc">{p.description}</p>}

              {admin && mini && p.status !== "archivado" && p.status !== "hecho" && (
                <details className="hoja-actualizar" open={p.status === "en_curso"}>
                  <summary>Cargar una novedad</summary>
                  <FormActualizar key={d.logs[0]?.id ?? 0} p={mini} personas={personas} onDone={cargar} />
                </details>
              )}

              <section>
                <div className="mini-etq" style={{ marginBottom: 10 }}>Historial</div>
                {d.logs.length === 0 ? <p className="sec" style={{ margin: 0 }}>Todavía no hay movimientos.</p> : (
                  <ul className="hoja-log">
                    {d.logs.map((l) => (
                      <li key={l.id}>
                        <span className={`hoja-log-t ${TIPO_LOG[l.type]?.[1] ?? "gris"}`}>{TIPO_LOG[l.type]?.[0] ?? l.type}{l.type === "empuje" && l.contacted_name ? ` a ${l.contacted_name}` : ""}</span>
                        <span className="hoja-log-b">{l.body}</span>
                        <span className="hoja-log-c">{l.cuando}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <div className="hoja-pie">
              <Link href={`/proyectos/${p.id}`} className="boton">Abrir página completa</Link>
              {admin && <Link href={`/proyectos/${p.id}?accion=editar`} className="boton">Editar</Link>}
            </div>
          </>
        )}
      </aside>
    </>,
    document.body,
  );
}
