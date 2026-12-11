"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { VentanaMover, type MiniProyecto, type MiniPersona } from "./ventanas";

export type Card = MiniProyecto & { owner: string | null; impacto: string; nivel: string; vencido: boolean; dias: number; trabado: boolean; blockerWithName: string | null; resultado: string | null; area: string | null };

const COLS: { k: string; t: string }[] = [
  { k: "cola", t: "Cola" }, { k: "en_curso", t: "En curso" }, { k: "en_medicion", t: "En medición" }, { k: "hecho", t: "Hecho" }, { k: "archivado", t: "Archivado" },
];
const RES: Record<string, [string, string]> = { cumplio: ["Cumplió", "verde"], parcial: ["Parcial", "ambar"], no_cumplio: ["No cumplió", "rojo"], sin_medicion: ["Sin medir", ""] };
const corta = (ymd: string) => { const [, m, d] = ymd.split("-"); return `${+d}/${+m}`; };

/** Tablero por estado. Al soltar una tarjeta en otra columna se abre un pop-up para escribir el motivo, que queda en el log. */
export function Tablero({ proyectos, personas, admin, limite, enCurso }: { proyectos: Card[]; personas: MiniPersona[]; admin: boolean; limite: number; enCurso: number }) {
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const tomado = useRef<number | null>(null); // el id se guarda en un ref para no depender del próximo render
  const [sobre, setSobre] = useState<string | null>(null);
  const [mover, setMover] = useState<{ p: Card; to: string } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const soltar = (to: string) => {
    const card = proyectos.find((p) => p.id === tomado.current);
    tomado.current = null;
    setSobre(null); setArrastrando(null);
    if (card && card.status !== to) setMover({ p: card, to });
  };

  return (
    <>
      {aviso && <div className="aviso ambar" onClick={() => setAviso(null)}>{aviso}</div>}
      <div className="tablero">
        {COLS.map((c) => {
          const cards = proyectos.filter((p) => p.status === c.k);
          const lleno = c.k === "en_curso" && enCurso >= limite;
          return (
            <section key={c.k} className={`columna${sobre === c.k ? " sobre" : ""}${c.k === "archivado" ? " archivo" : ""}`}
              onDragOver={admin ? (e) => { e.preventDefault(); setSobre(c.k); } : undefined}
              onDragLeave={admin ? () => setSobre((s) => (s === c.k ? null : s)) : undefined}
              onDrop={admin ? (e) => { e.preventDefault(); soltar(c.k); } : undefined}>
              <div className="columna-cab">
                <span>{c.t}</span>
                <span className={`contador${lleno ? " ambar" : ""}`} title={c.k === "en_curso" ? `Límite sugerido: ${limite}` : undefined}>
                  {c.k === "en_curso" ? `${enCurso} de ${limite}` : cards.length}
                </span>
              </div>
              <div className="columna-cuerpo">
                {cards.length === 0 && <div className="columna-vacia">{admin ? "Soltá un proyecto acá" : "Sin proyectos"}</div>}
                {cards.map((p) => (
                  <Link key={p.id} href={`/proyectos/${p.id}`} draggable={admin}
                    onDragStart={admin ? (e) => { tomado.current = p.id; setArrastrando(p.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(p.id)); } : undefined}
                    onDragEnd={() => { setArrastrando(null); setSobre(null); }}
                    className={`tarjeta mini${arrastrando === p.id ? " levantada" : ""}${p.nivel === "critico" || p.trabado ? " critica" : ""}`}>
                    {p.area && <div className="mini-area">{p.area}</div>}
                    <div className="mini-t">{p.title}</div>
                    <div className="mini-d">
                      <span>{p.owner ?? "Sin titular"}</span>
                      <span className={`impacto ${p.impacto}`}><i />{p.impacto === "alto" ? "Alto" : p.impacto === "medio" ? "Medio" : "Bajo"}</span>
                    </div>
                    {p.status === "en_curso" && (
                      <div className="mini-chips">
                        {p.trabado && <span className="chip chico rojo" title={p.blocker ?? ""}>Trabado{p.blockerWithName ? ` · ${p.blockerWithName}` : ""}</span>}
                        {p.nivel === "critico" && <span className="chip chico rojo">{p.dias} días sin tocar</span>}
                        {p.nivel === "advertencia" && <span className="chip chico ambar">Quieto {p.dias} días</span>}
                        {p.vencido && <span className="chip chico rojo">Vencido {p.next_step_due ? corta(p.next_step_due) : ""}</span>}
                        {!p.vencido && !p.trabado && p.next_step_due && p.nivel === "normal" && <span className="chip chico">Paso {corta(p.next_step_due)}</span>}
                      </div>
                    )}
                    {p.status === "en_medicion" && p.review_date && <div className="mini-chips"><span className="chip chico azul">Revisar {corta(p.review_date)}</span></div>}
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
    </>
  );
}
