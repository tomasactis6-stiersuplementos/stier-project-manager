"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { VentanaMover, VentanaRetomar, type MiniProyecto, type MiniPersona } from "./ventanas";
import { fechaCorta, diasHasta, relativo } from "../ui";

export type Card = MiniProyecto & {
  owner: string | null; pasoDe: string | null; impacto: string; nivel: string; inactivo: boolean; vencido: boolean; fueraDeFecha: boolean;
  dias: number; resultado: string | null; area: string | null; areaId: number | null;
};

/** "Sin movimiento" no es un estado: es una columna automática para los proyectos en curso que se quedaron quietos */
const COLS: { k: string; t: string }[] = [
  { k: "cola", t: "Cola" }, { k: "en_curso", t: "En curso" }, { k: "sin_movimiento", t: "Sin movimiento" },
  { k: "en_medicion", t: "En medición" }, { k: "hecho", t: "Hecho" }, { k: "archivado", t: "Archivado" },
];
const RES: Record<string, [string, string]> = { cumplio: ["Cumplió", "verde"], parcial: ["Parcial", "ambar"], no_cumplio: ["No cumplió", "rojo"], sin_medicion: ["Sin medir", ""] };
const corta = fechaCorta;
/** Color fijo por área (se reparte por id) */
const COLOR_AREA = ["#7fb2f0", "#4bd98a", "#c792ea", "#ffb942", "#5fd3d3", "#f78c6c", "#ef8590", "#a5d65a"];
const colorArea = (id: number | null) => (id ? COLOR_AREA[(id - 1) % COLOR_AREA.length] : "var(--texto-4)");
/** Tono según cuánto falta: pasado = rojo, hoy/mañana = ámbar, resto = neutro */
const tono = (d: number) => (d < 0 ? "rojo" : d <= 1 ? "ambar" : "");
const columnaDe = (p: Card) => (p.inactivo ? "sin_movimiento" : p.status);

export function Tablero({ proyectos, personas, admin, limite, enCurso, diasAviso, hoy }: { proyectos: Card[]; personas: MiniPersona[]; admin: boolean; limite: number; enCurso: number; diasAviso: number; hoy: string }) {
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [mover, setMover] = useState<{ p: Card; to: string } | null>(null);
  const [retomar, setRetomar] = useState<Card | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const tomado = useRef<number | null>(null); // el id se guarda en un ref para no depender del próximo render

  const soltar = (to: string) => {
    const card = proyectos.find((p) => p.id === tomado.current);
    tomado.current = null;
    setSobre(null); setArrastrando(null);
    if (!card) return;
    const desde = columnaDe(card);
    if (desde === to) return;
    if (to === "sin_movimiento") { setAviso(`"Sin movimiento" se llena sola: caen acá los proyectos en curso con ${diasAviso} días o más sin novedades y sin un paso con fecha por delante.`); return; }
    if (desde === "sin_movimiento" && to === "en_curso") { setRetomar(card); return; }
    setMover({ p: card, to });
  };

  return (
    <>
      {aviso && <div className="aviso ambar" onClick={() => setAviso(null)}>{aviso}</div>}
      <div className="tablero seis">
        {COLS.map((c) => {
          const cards = proyectos.filter((p) => columnaDe(p) === c.k);
          const lleno = c.k === "en_curso" && enCurso >= limite;
          const auto = c.k === "sin_movimiento";
          return (
            <section key={c.k} data-col={c.k} className={`columna${sobre === c.k ? " sobre" : ""}${c.k === "archivado" ? " archivo" : ""}${auto ? " auto" : ""}${auto && cards.length ? " con-alerta" : ""}`}
              onDragOver={admin ? (e) => { e.preventDefault(); setSobre(c.k); } : undefined}
              onDragLeave={admin ? () => setSobre((s) => (s === c.k ? null : s)) : undefined}
              onDrop={admin ? (e) => { e.preventDefault(); soltar(c.k); } : undefined}>
              <div className="columna-cab">
                <span className="col-t" title={auto ? `En curso, ${diasAviso}+ días sin novedades y sin un paso con fecha por delante` : undefined}><i />{c.t}</span>
                <span className={`contador${lleno || (auto && cards.length) ? " ambar" : ""}`} title={c.k === "en_curso" ? `Límite sugerido: ${limite} (incluye los que están sin movimiento)` : undefined}>
                  {c.k === "en_curso" ? `${enCurso} de ${limite}` : cards.length}
                </span>
              </div>
              <div className="columna-cuerpo">
                {cards.length === 0 && <div className="columna-vacia">{auto ? "Todo se está moviendo" : admin ? "Soltá un proyecto acá" : "Sin proyectos"}</div>}
                {auto && cards.length > 0 && <div className="columna-nota">Revisalos. Arrastralos a En curso para retomarlos.</div>}
                {cards.map((p) => (
                  <Link key={p.id} href={`/proyectos/${p.id}`} draggable={admin}
                    onDragStart={admin ? (e) => { tomado.current = p.id; setArrastrando(p.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(p.id)); } : undefined}
                    onDragEnd={() => { setArrastrando(null); setSobre(null); }}
                    className={`tarjeta mini${arrastrando === p.id ? " levantada" : ""}${p.nivel === "critico" ? " critica" : ""}`}
                    style={{ ["--area" as string]: colorArea(p.areaId) }}>
                    {p.area && <div className="mini-area"><i />{p.area}</div>}
                    <div className="mini-t">{p.title}</div>
                    <div className="mini-d"><span className="mini-quien" title="Titular del proyecto"><b>{(p.owner ?? "?").charAt(0)}</b>{p.owner ?? "Sin titular"}</span></div>
                    {p.inactivo && <div className={`mini-alerta ${p.nivel === "critico" ? "rojo" : "ambar"}`}>{p.dias} días sin novedades</div>}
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
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <p className="sec" style={{ marginTop: 10 }}>{admin ? "Arrastrá una tarjeta a otra columna: se abre un cuadro para anotar el motivo y queda en Movimientos." : "Solo Tomás puede mover proyectos."}</p>
      {mover && <VentanaMover p={mover.p} to={mover.to} personas={personas} onClose={() => setMover(null)} onDone={(a) => a && setAviso(a)} />}
      {retomar && <VentanaRetomar p={retomar} dias={retomar.dias} onClose={() => setRetomar(null)} />}
    </>
  );
}
