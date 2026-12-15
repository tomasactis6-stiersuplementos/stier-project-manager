"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { moverAction, retomarAction, ordenarColaAction } from "./actions";
import { VentanaMover, VentanaCompletar, type MiniProyecto, type MiniPersona } from "./ventanas";
import { PanelLateral, type MiniArea } from "./panel-lateral";
import { fechaCorta, diasHasta, relativo } from "../ui";

export type Card = MiniProyecto & {
  owner: string | null; pasoDe: string | null; impacto: string; nivel: string; inactivo: boolean; vencido: boolean; fueraDeFecha: boolean;
  dias: number; resultado: string | null; area: string | null; areaId: number | null; metrics_url: string | null; pasosT: number; pasosH: number; esperando: string | null; diasEsperando: number | null; colaPos: number | null;
};

/** "Sin movimiento" no es un estado: es una columna automática para los proyectos en curso que se quedaron quietos */
const COLS: { k: string; t: string; d: string }[] = [
  { k: "cola", t: "Cola", d: "Esperan su turno" },
  { k: "en_curso", t: "En curso", d: "Alguien lo está haciendo" },
  { k: "sin_movimiento", t: "Sin movimiento", d: "Varios días sin novedades" },
  { k: "en_medicion", t: "Rodaje", d: "Entregado, se sigue de cerca" },
  { k: "hecho", t: "Hecho", d: "Terminado y funcionando" },
  { k: "archivado", t: "Archivado", d: "Pausado o descartado" },
];
const NOMBRE: Record<string, string> = Object.fromEntries(COLS.map((c) => [c.k, c.t]));
/** Botón rápido de la tarjeta: el paso natural siguiente */
const SIGUIENTE: Record<string, [string, string]> = {
  cola: ["en_curso", "Arrancar"], en_curso: ["hecho", "Hecho"], sin_movimiento: ["en_curso", "Retomar"], en_medicion: ["hecho", "Hecho"],
};
const corta = fechaCorta;
const COLOR_AREA = ["#7fb2f0", "#4bd98a", "#c792ea", "#ffb942", "#5fd3d3", "#f78c6c", "#ef8590", "#a5d65a"];
const colorArea = (id: number | null) => (id ? COLOR_AREA[(id - 1) % COLOR_AREA.length] : "var(--texto-4)");
const tono = (d: number) => (d < 0 ? "rojo" : d <= 1 ? "ambar" : "");
const SUAVE = "cubic-bezier(.23, 1, .32, 1)";

export function Tablero({ proyectos, personas, areas, admin, limite, enCurso, diasAviso, hoy, abrir }: {
  proyectos: Card[]; personas: MiniPersona[]; areas: MiniArea[]; admin: boolean; limite: number; enCurso: number; diasAviso: number; hoy: string; abrir?: number | null;
}) {
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [mover, setMover] = useState<{ p: MiniProyecto; to: string } | null>(null);
  const [completar, setCompletar] = useState<{ id: number; title: string; to: string } | null>(null);
  const [toast, setToast] = useState<{ t: string; d?: string; tono: string; accion?: { id: number; title: string; to: string } } | null>(null);
  const [, start] = useTransition();
  const router = useRouter();
  const pausa = useRef(false);
  const [panel, setPanel] = useState<number | null>(abrir ?? null);
  const [version, setVersion] = useState(0);
  // Mientras se confirma un movimiento, la tarjeta ya se ve en la columna de destino
  const [optimista, setOptimista] = useState<{ id: number; col: string } | null>(null);
  const confirmado = useRef(false);
  // Orden de la cola (optimista mientras se guarda) e indicador de dónde cae la tarjeta
  const [ordenCola, setOrdenCola] = useState<number[] | null>(null);
  const [antesDe, setAntesDe] = useState<number | null>(null);
  const tomado = useRef<number | null>(null);
  const primera = useRef(true);
  const [montado, setMontado] = useState(false);
  useEffect(() => { primera.current = false; setMontado(true); }, []);

  const columnaDe = (p: Card) => (optimista?.id === p.id ? optimista.col : p.inactivo ? "sin_movimiento" : p.status);

  // ── Animación FLIP: cada tarjeta se desliza desde donde estaba hasta su lugar nuevo ──
  const tablero = useRef<HTMLDivElement>(null);
  const nodos = useRef(new Map<number, HTMLElement>());
  const antes = useRef<Map<number, { x: number; y: number }> | null>(null);
  // Las posiciones se miden con offsetTop/offsetLeft (no con getBoundingClientRect): así el hover, el
  // arrastre o el resaltado de la columna no mueven nada y las tarjetas no tiemblan.
  const posicion = (el: HTMLElement) => {
    let x = 0, y = 0, e: HTMLElement | null = el;
    while (e && e !== tablero.current) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent as HTMLElement | null; }
    return { x, y };
  };
  useLayoutEffect(() => {
    if (!tablero.current) return;
    const ahora = new Map<number, { x: number; y: number }>();
    for (const [id, el] of nodos.current) ahora.set(id, posicion(el));
    const prev = antes.current;
    antes.current = ahora;
    if (!prev || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [id, el] of nodos.current) {
      const a = prev.get(id), b = ahora.get(id)!;
      if (!a) continue;
      const dx = a.x - b.x, dy = a.y - b.y;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) continue;
      el.getAnimations().forEach((an) => an.cancel());
      const lejos = Math.abs(dx) > 40;
      el.animate(
        lejos
          ? [{ transform: `translate(${dx}px, ${dy}px) scale(1.03) rotate(-1deg)`, boxShadow: "0 22px 44px rgb(0 0 0 / .5)", zIndex: 5 },
             { transform: "translate(0, 0) scale(1) rotate(0)", boxShadow: "0 0 0 rgb(0 0 0 / 0)", zIndex: 5 }]
          : [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
        { duration: lejos ? 420 : 300, easing: SUAVE },
      );
    }
  }, [proyectos, optimista, ordenCola]);

  useEffect(() => { if (abrir) setPanel(abrir); }, [abrir]);
  // Cuando llegan los datos nuevos del servidor, se suelta el estado optimista
  useEffect(() => { setOptimista(null); setOrdenCola(null); setVersion((v) => v + 1); }, [proyectos]);
  useEffect(() => {
    if (!toast) return;
    const t = setInterval(() => { if (!pausa.current) { setToast(null); } }, toast.accion ? 6500 : 4000);
    return () => clearInterval(t);
  }, [toast]);

  // El panel abierto queda en la URL (?ver=ID) para poder compartirlo o volver
  useEffect(() => {
    const u = new URL(window.location.href);
    if (panel) u.searchParams.set("ver", String(panel)); else u.searchParams.delete("ver");
    window.history.replaceState(window.history.state, "", u.toString());
  }, [panel]);

  /** Mover: es instantáneo; el cuadro solo aparece si falta algo obligatorio (titular y fecha para arrancar, motivo para archivar) */
  const pedirMovimiento = (card: Card | MiniProyecto, desde: string, to: string) => {
    if (desde === to) return;
    if (to === "sin_movimiento") { setToast({ t: "Sin movimiento se llena sola", d: `Caen acá los proyectos en curso con ${diasAviso} días o más sin novedades y sin un paso con fecha por delante.`, tono: "ambar" }); return; }
    confirmado.current = false;
    setOptimista({ id: card.id, col: to });
    const falta = to === "archivado" || (to === "en_curso" && desde !== "sin_movimiento" && (!card.owner_id || !card.due_date));
    if (falta) { setMover({ p: card, to }); return; }
    const fd = new FormData();
    fd.set("id", String(card.id)); fd.set("to", to === "sin_movimiento" ? "en_curso" : to);
    start(async () => {
      const r = desde === "sin_movimiento" && to === "en_curso" ? await retomarAction(fd) : await moverAction(fd);
      if (!r.ok) { setMover({ p: card, to }); return; } // el servidor pidió algo más: se completa en el cuadro
      confirmado.current = true;
      setToast({
        t: desde === "sin_movimiento" ? "Se retomó" : `Pasó a «${NOMBRE[to] ?? to}»`,
        d: r.avisos?.length ? `${card.title}. ${r.avisos.join(" ")}` : card.title,
        tono: r.avisos?.length ? "ambar" : "verde",
        accion: { id: card.id, title: card.title, to },
      });
      router.refresh();
    });
  };
  const soltar = (to: string) => {
    const card = proyectos.find((p) => p.id === tomado.current);
    tomado.current = null;
    setSobre(null); setArrastrando(null);
    if (card) pedirMovimiento(card, columnaDe(card), to);
  };
  const cerrarVentana = () => {
    if (!confirmado.current) setOptimista(null); // canceló: vuelve a su lugar con la misma animación
    setMover(null);
  };
  const listo = (to: string, titulo: string) => (aviso?: string) => {
    confirmado.current = true;
    setToast({ t: `Pasó a «${NOMBRE[to] ?? to}»`, d: aviso ? `${titulo}. ${aviso}` : titulo, tono: aviso ? "ambar" : "verde" });
  };

  let orden = 0;
  return (
    <>
      <div className="tablero seis" ref={tablero}>
        {COLS.map((c) => {
          let cards = proyectos.filter((p) => columnaDe(p) === c.k);
          if (c.k === "cola") {
            // La cola tiene orden manual: la de arriba es la próxima en arrancar
            const pos = (p: Card) => (ordenCola ? ordenCola.indexOf(p.id) : -1);
            cards = [...cards].sort((a, b) => ordenCola
              ? (pos(a) < 0 ? 1e9 : pos(a)) - (pos(b) < 0 ? 1e9 : pos(b))
              : (a.colaPos ?? 1e9) - (b.colaPos ?? 1e9) || a.id - b.id);
          }
          const lleno = c.k === "en_curso" && enCurso >= limite;
          const auto = c.k === "sin_movimiento";
          return (
            <section key={c.k} data-col={c.k} className={`columna${sobre === c.k ? " sobre" : ""}${c.k === "archivado" ? " archivo" : ""}${auto ? " auto" : ""}${auto && cards.length ? " con-alerta" : ""}`}
              onDragOver={admin ? (e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (sobre !== c.k) setSobre(c.k); } : undefined}
              onDragLeave={admin ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSobre((s) => (s === c.k ? null : s)); } : undefined}
              onDrop={admin ? (e) => { e.preventDefault(); soltar(c.k); } : undefined}>
              <div className="columna-cab">
                <div>
                  <span className="col-t"><i />{c.t}</span>
                  <div className="col-d">{c.d}</div>
                </div>
                <span className={`contador${lleno || (auto && cards.length) ? " ambar" : ""}`} title={c.k === "en_curso" ? `Límite sugerido: ${limite} (incluye los que están sin movimiento)` : undefined}>
                  {c.k === "en_curso" ? `${enCurso} de ${limite}` : cards.length}
                </span>
              </div>
              <div className="columna-cuerpo">
                {cards.length === 0 && <div className="columna-vacia">{auto ? "Todo se está moviendo" : admin ? "Arrastrá un proyecto hasta acá" : "Sin proyectos"}</div>}
                {cards.map((p) => {
                  const col = columnaDe(p);
                  const sig = SIGUIENTE[col];
                  return (
                    <Link key={p.id} href={`/proyectos/${p.id}`} draggable={admin} prefetch={false}
                      ref={(el) => { if (el) nodos.current.set(p.id, el); else nodos.current.delete(p.id); }}
                      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); setPanel(p.id); }}
                      onDragStart={admin ? (e) => { tomado.current = p.id; setArrastrando(p.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(p.id)); } : undefined}
                      onDragEnd={() => { setArrastrando(null); setSobre(null); setAntesDe(null); }}
                      onDragOver={admin && c.k === "cola" ? (e) => { const t = proyectos.find((x) => x.id === tomado.current); if (t && columnaDe(t) === "cola") { e.preventDefault(); if (antesDe !== p.id) setAntesDe(p.id); } } : undefined}
                      onDrop={admin && c.k === "cola" ? (e) => {
                        const id = tomado.current;
                        const t = proyectos.find((x) => x.id === id);
                        if (!t || columnaDe(t) !== "cola") return; // viene de otra columna: lo maneja la columna
                        e.preventDefault(); e.stopPropagation();
                        tomado.current = null; setSobre(null); setArrastrando(null); setAntesDe(null);
                        const ids = cards.map((x) => x.id).filter((x) => x !== id);
                        ids.splice(ids.indexOf(p.id), 0, id!);
                        setOrdenCola(ids);
                        ordenarColaAction(ids).then(() => router.refresh());
                      } : undefined}
                      style={{ ["--area" as string]: colorArea(p.areaId), ["--i" as string]: orden++ }}
                      className={`tarjeta t${primera.current ? " entra" : ""}${arrastrando === p.id ? " levantada" : ""}${p.nivel === "critico" && p.inactivo ? " critica" : ""}${panel === p.id ? " abierta" : ""}${optimista?.id === p.id ? " pendiente" : ""}${antesDe === p.id && arrastrando !== p.id ? " antes" : ""}`}>
                      <div className="t-cab">
                        {p.area && <span className="t-area"><i />{p.area}</span>}
                        {admin && <span className="t-asa" aria-hidden><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg></span>}
                      </div>
                      {c.k === "cola" && cards[0]?.id === p.id && cards.length > 1 && <span className="t-proxima">Próximo en arrancar</span>}
                      <div className="t-titulo">{p.title}</div>
                      {p.esperando && p.status === "en_curso" && <div className="t-espera">⏳ Esperando a {p.esperando}{p.diasEsperando ? ` · ${p.diasEsperando} d` : ""}</div>}
                      {p.status === "en_curso" && (
                        <div className="t-paso">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                          <div style={{ minWidth: 0 }}>
                            <div className="t-paso-t">{p.next_step ?? <span className="tenue">Sin próximo paso</span>}</div>
                            {(p.pasoDe || p.next_step_due) && (
                              <div className="t-paso-m">
                                {[p.pasoDe, p.next_step_due && (() => { const d = diasHasta(p.next_step_due!, hoy); return d < 0 ? `venció ${corta(p.next_step_due!).slice(0, 5)}` : d === 0 ? "hoy" : d === 1 ? "mañana" : `para el ${corta(p.next_step_due!).slice(0, 5)}`; })()].filter(Boolean).map((x, i) => (
                                  <span key={i} className={i === (p.pasoDe ? 1 : 0) && p.next_step_due ? tono(diasHasta(p.next_step_due, hoy)) : ""}>{x}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      {p.status === "hecho" && p.actual_result && <div className="t-lectura">{p.actual_result}</div>}
                      {p.pasosT > 1 && p.status !== "hecho" && p.status !== "archivado" && (
                        <div className="t-pasos" title={`${p.pasosH} de ${p.pasosT} pasos hechos`}>
                          <div><span style={{ width: `${(p.pasosH / p.pasosT) * 100}%` }} /></div><em>{p.pasosH}/{p.pasosT}</em>
                        </div>
                      )}
                      <div className="t-pie">
                        <span className="t-quien" title="Titular del proyecto"><b>{(p.owner ?? "?").charAt(0)}</b>{p.owner ?? "Sin titular"}</span>
                        <span className="t-meta">
                          {p.inactivo && col === "sin_movimiento" && <span className={p.nivel === "critico" ? "rojo" : "ambar"}>{p.dias} días quieto</span>}
                          {!(p.inactivo && col === "sin_movimiento") && (p.status === "en_curso" || p.status === "cola") && p.due_date && (() => {
                            const d = diasHasta(p.due_date!, hoy);
                            const t = p.status === "en_curso" ? (d < 0 ? "rojo" : d <= 3 ? "ambar" : "") : "";
                            return <span className={t} title={`Entrega del proyecto: ${corta(p.due_date!)}`}>{d < 0 ? `Entrega: ${-d} ${-d === 1 ? "día" : "días"} tarde` : d === 0 ? "Entrega hoy" : `Entrega ${corta(p.due_date!).slice(0, 5)}`}</span>;
                          })()}
                          {p.status === "en_medicion" && p.review_date && <span title="Fin del rodaje">Rodaje hasta {corta(p.review_date).slice(0, 5)}</span>}
                          {p.status === "hecho" && p.metrics_url && <span>panel ↗</span>}
                        </span>
                        {admin && sig && (
                          <button type="button" className="t-sig" draggable={false}
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); pedirMovimiento(p, col, sig[0]); }}>{sig[1]} →</button>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {panel && montado && (
        <PanelLateral id={panel} hoy={hoy} admin={admin} personas={personas} areas={areas} version={version}
          onClose={() => setPanel(null)}
          onMover={(p, to) => pedirMovimiento(p, p.status, to)} />
      )}
      {mover && <VentanaMover p={mover.p} to={mover.to} personas={personas} onClose={cerrarVentana} onDone={listo(mover.to, mover.p.title)} />}
      {completar && <VentanaCompletar {...completar} onClose={() => setCompletar(null)} />}
      {toast && (
        <div className={`toast ${toast.tono}`} role="status" onMouseEnter={() => { pausa.current = true; }} onMouseLeave={() => { pausa.current = false; }}>
          <span className="toast-i">{toast.tono === "verde" ? "✓" : "!"}</span>
          <div style={{ minWidth: 0 }}><b>{toast.t}</b>{toast.d && <div>{toast.d}</div>}</div>
          {admin && toast.accion && toast.accion.to !== "archivado" && (
            <button type="button" className="toast-btn" onClick={() => { setCompletar(toast.accion!); setToast(null); pausa.current = false; }}>
              {toast.accion.to === "hecho" ? "Primera lectura" : "Agregar nota"}
            </button>
          )}
          <button type="button" className="toast-x" aria-label="Cerrar" onClick={() => { setToast(null); pausa.current = false; }}>×</button>
        </div>
      )}
    </>
  );
}
