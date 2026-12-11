"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { VentanaMover, VentanaRetomar, type MiniProyecto, type MiniPersona } from "./ventanas";
import { PanelLateral } from "./panel-lateral";
import { fechaCorta, diasHasta, relativo } from "../ui";

export type Card = MiniProyecto & {
  owner: string | null; pasoDe: string | null; impacto: string; nivel: string; inactivo: boolean; vencido: boolean; fueraDeFecha: boolean;
  dias: number; resultado: string | null; area: string | null; areaId: number | null;
};

/** "Sin movimiento" no es un estado: es una columna automática para los proyectos en curso que se quedaron quietos */
const COLS: { k: string; t: string; d: string }[] = [
  { k: "cola", t: "Cola", d: "Esperan su turno" },
  { k: "en_curso", t: "En curso", d: "Alguien lo está haciendo" },
  { k: "sin_movimiento", t: "Sin movimiento", d: "Varios días sin novedades" },
  { k: "en_medicion", t: "En medición", d: "Entregado, en observación" },
  { k: "hecho", t: "Hecho", d: "Terminado y funcionando" },
  { k: "archivado", t: "Archivado", d: "Pausado o descartado" },
];
const NOMBRE: Record<string, string> = Object.fromEntries(COLS.map((c) => [c.k, c.t]));
/** Botón rápido de la tarjeta: el paso natural siguiente */
const SIGUIENTE: Record<string, [string, string]> = {
  cola: ["en_curso", "Arrancar"], en_curso: ["hecho", "Hecho"], sin_movimiento: ["en_curso", "Retomar"], en_medicion: ["hecho", "Hecho"],
};
const RES: Record<string, [string, string]> = { cumplio: ["Cumplió", "verde"], parcial: ["Parcial", "ambar"], no_cumplio: ["No cumplió", "rojo"], sin_medicion: ["Sin medir", ""] };
const corta = fechaCorta;
const COLOR_AREA = ["#7fb2f0", "#4bd98a", "#c792ea", "#ffb942", "#5fd3d3", "#f78c6c", "#ef8590", "#a5d65a"];
const colorArea = (id: number | null) => (id ? COLOR_AREA[(id - 1) % COLOR_AREA.length] : "var(--texto-4)");
const tono = (d: number) => (d < 0 ? "rojo" : d <= 1 ? "ambar" : "");
const SUAVE = "cubic-bezier(.23, 1, .32, 1)";

export function Tablero({ proyectos, personas, admin, limite, enCurso, diasAviso, hoy, abrir }: {
  proyectos: Card[]; personas: MiniPersona[]; admin: boolean; limite: number; enCurso: number; diasAviso: number; hoy: string; abrir?: number | null;
}) {
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [mover, setMover] = useState<{ p: MiniProyecto; to: string } | null>(null);
  const [retomar, setRetomar] = useState<Card | null>(null);
  const [toast, setToast] = useState<{ t: string; d?: string; tono: string } | null>(null);
  const [panel, setPanel] = useState<number | null>(abrir ?? null);
  const [version, setVersion] = useState(0);
  // Mientras se confirma un movimiento, la tarjeta ya se ve en la columna de destino
  const [optimista, setOptimista] = useState<{ id: number; col: string } | null>(null);
  const confirmado = useRef(false);
  const tomado = useRef<number | null>(null);
  const primera = useRef(true);
  const [montado, setMontado] = useState(false);
  useEffect(() => { primera.current = false; setMontado(true); }, []);

  const columnaDe = (p: Card) => (optimista?.id === p.id ? optimista.col : p.inactivo ? "sin_movimiento" : p.status);

  // ── Animación FLIP: cada tarjeta se desliza desde donde estaba hasta su lugar nuevo ──
  const tablero = useRef<HTMLDivElement>(null);
  const nodos = useRef(new Map<number, HTMLElement>());
  const antes = useRef<Map<number, { x: number; y: number }> | null>(null);
  useLayoutEffect(() => {
    const base = tablero.current?.getBoundingClientRect();
    if (!base) return;
    const ahora = new Map<number, { x: number; y: number }>();
    for (const [id, el] of nodos.current) { const r = el.getBoundingClientRect(); ahora.set(id, { x: r.left - base.left, y: r.top - base.top }); }
    const prev = antes.current;
    if (prev && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const [id, el] of nodos.current) {
        const a = prev.get(id), b = ahora.get(id)!;
        if (!a) continue;
        const dx = a.x - b.x, dy = a.y - b.y;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        const lejos = Math.abs(dx) > 40;
        el.animate(
          lejos
            ? [{ transform: `translate(${dx}px, ${dy}px) scale(1.02)`, boxShadow: "0 18px 40px rgb(0 0 0 / .45)", zIndex: 5 }, { transform: "none", boxShadow: "0 0 0 rgb(0 0 0 / 0)", zIndex: 5 }]
            : [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
          { duration: lejos ? 460 : 320, easing: SUAVE },
        );
      }
    }
    antes.current = ahora;
  });

  // Cuando llegan los datos nuevos del servidor, se suelta el estado optimista
  useEffect(() => { setOptimista(null); setVersion((v) => v + 1); }, [proyectos]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3800); return () => clearTimeout(t); }, [toast]);

  // El panel abierto queda en la URL (?ver=ID) para poder compartirlo o volver
  useEffect(() => {
    const u = new URL(window.location.href);
    if (panel) u.searchParams.set("ver", String(panel)); else u.searchParams.delete("ver");
    window.history.replaceState(window.history.state, "", u.toString());
  }, [panel]);

  const pedirMovimiento = (card: Card | MiniProyecto, desde: string, to: string) => {
    if (desde === to) return;
    if (to === "sin_movimiento") { setToast({ t: "Sin movimiento se llena sola", d: `Caen acá los proyectos en curso con ${diasAviso} días o más sin novedades y sin un paso con fecha por delante.`, tono: "ambar" }); return; }
    confirmado.current = false;
    setOptimista({ id: card.id, col: to });
    if (desde === "sin_movimiento" && to === "en_curso") { setRetomar(card as Card); return; }
    setMover({ p: card, to });
  };
  const soltar = (to: string) => {
    const card = proyectos.find((p) => p.id === tomado.current);
    tomado.current = null;
    setSobre(null); setArrastrando(null);
    if (card) pedirMovimiento(card, columnaDe(card), to);
  };
  const cerrarVentana = () => {
    if (!confirmado.current) setOptimista(null); // canceló: vuelve a su lugar con la misma animación
    setMover(null); setRetomar(null);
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
          const cards = proyectos.filter((p) => columnaDe(p) === c.k);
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
                      onDragEnd={() => { setArrastrando(null); setSobre(null); }}
                      style={{ ["--area" as string]: colorArea(p.areaId), ["--i" as string]: orden++ }}
                      className={`tarjeta mini${primera.current ? " entra" : ""}${arrastrando === p.id ? " levantada" : ""}${p.nivel === "critico" && p.inactivo ? " critica" : ""}${panel === p.id ? " abierta" : ""}${optimista?.id === p.id ? " pendiente" : ""}`}>
                      <div className="mini-cab">
                        {admin && <span className="mini-asa" aria-hidden><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg></span>}
                        <div style={{ minWidth: 0 }}>
                          {p.area && <div className="mini-area"><i />{p.area}</div>}
                          <div className="mini-t">{p.title}</div>
                        </div>
                      </div>
                      {p.inactivo && col === "sin_movimiento" && <div className={`mini-alerta ${p.nivel === "critico" ? "rojo" : "ambar"}`}>{p.dias} días sin novedades</div>}
                      {p.status === "en_curso" && (
                        <div className="mini-bloque">
                          <div className="mini-etq">Próximo paso</div>
                          <div className="mini-paso">{p.next_step ?? <span className="tenue">Sin definir</span>}</div>
                          {(p.pasoDe || p.next_step_due) && (
                            <div className="mini-meta">
                              {p.pasoDe && <span title="Quién hace el paso">→ {p.pasoDe}</span>}
                              {p.next_step_due && (() => { const d = diasHasta(p.next_step_due!, hoy); return <span className={tono(d)} title="Fecha del paso">{d < 0 ? "Venció" : "Para el"} {corta(p.next_step_due!)} · {relativo(d)}</span>; })()}
                            </div>
                          )}
                        </div>
                      )}
                      {(p.status === "en_curso" || p.status === "cola") && p.due_date && (() => {
                        const d = diasHasta(p.due_date!, hoy);
                        return (
                          <div className={`mini-entrega ${p.status === "en_curso" ? (d < 0 ? "rojo" : d <= 3 ? "ambar" : "verde") : ""}`} title="Fecha de entrega del proyecto">
                            <span>Entrega</span><b>{corta(p.due_date!)}</b><em>{d < 0 ? `${-d} ${-d === 1 ? "día" : "días"} tarde` : d === 0 ? "hoy" : `faltan ${d} ${d === 1 ? "día" : "días"}`}</em>
                          </div>
                        );
                      })()}
                      {p.status === "en_medicion" && p.review_date && <div className="mini-entrega azul"><span>Revisar</span><b>{corta(p.review_date)}</b><em>{relativo(diasHasta(p.review_date, hoy))}</em></div>}
                      {p.status === "hecho" && p.resultado && <div className="mini-chips"><span className={`chip chico ${RES[p.resultado]?.[1] ?? ""}`}>{RES[p.resultado]?.[0]}</span></div>}
                      <div className="mini-pie">
                        <span className="mini-quien" title="Titular del proyecto"><b>{(p.owner ?? "?").charAt(0)}</b>{p.owner ?? "Sin titular"}</span>
                        {admin && sig && (
                          <button type="button" className="mini-sig" draggable={false}
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); pedirMovimiento(p, col, sig[0]); }}>{sig[1]} <span aria-hidden>→</span></button>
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
      <p className="sec" style={{ marginTop: 10 }}>{admin ? "Tocá una tarjeta para ver el detalle. Arrastrala a otra columna cuando avanza." : "Tocá una tarjeta para ver el detalle. Solo Tomás puede mover proyectos."}</p>

      {panel && montado && (
        <PanelLateral id={panel} hoy={hoy} admin={admin} personas={personas} version={version}
          onClose={() => setPanel(null)}
          onMover={(p, to) => pedirMovimiento(p, p.status, to)} />
      )}
      {mover && <VentanaMover p={mover.p} to={mover.to} personas={personas} onClose={cerrarVentana} onDone={listo(mover.to, mover.p.title)} />}
      {retomar && <VentanaRetomar p={retomar} dias={retomar.dias} onClose={cerrarVentana} onDone={listo("en_curso", retomar.title)} />}
      {toast && (
        <div className={`toast ${toast.tono}`} role="status" onClick={() => setToast(null)}>
          <span className="toast-i">{toast.tono === "verde" ? "✓" : "!"}</span>
          <div><b>{toast.t}</b>{toast.d && <div>{toast.d}</div>}</div>
        </div>
      )}
    </>
  );
}
