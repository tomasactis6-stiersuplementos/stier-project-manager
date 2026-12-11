"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { VentanaMover, VentanaRetomar, type MiniProyecto, type MiniPersona } from "./ventanas";

export type Card = MiniProyecto & {
  owner: string | null; pasoDe: string | null; impacto: string; nivel: string; inactivo: boolean; vencido: boolean; fueraDeFecha: boolean;
  dias: number; resultado: string | null; area: string | null;
};

/** "Sin movimiento" no es un estado: es una columna automática para los proyectos en curso que se quedaron quietos */
const COLS: { k: string; t: string }[] = [
  { k: "cola", t: "Cola" }, { k: "en_curso", t: "En curso" }, { k: "sin_movimiento", t: "Sin movimiento" },
  { k: "en_medicion", t: "En medición" }, { k: "hecho", t: "Hecho" }, { k: "archivado", t: "Archivado" },
];
const RES: Record<string, [string, string]> = { cumplio: ["Cumplió", "verde"], parcial: ["Parcial", "ambar"], no_cumplio: ["No cumplió", "rojo"], sin_medicion: ["Sin medir", ""] };
const corta = (ymd: string) => { const [, m, d] = ymd.split("-"); return `${+d}/${+m}`; };
const columnaDe = (p: Card) => (p.inactivo ? "sin_movimiento" : p.status);

export function Tablero({ proyectos, personas, admin, limite, enCurso, diasAviso }: { proyectos: Card[]; personas: MiniPersona[]; admin: boolean; limite: number; enCurso: number; diasAviso: number }) {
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
            <section key={c.k} className={`columna${sobre === c.k ? " sobre" : ""}${c.k === "archivado" ? " archivo" : ""}${auto ? " auto" : ""}${auto && cards.length ? " con-alerta" : ""}`}
              onDragOver={admin ? (e) => { e.preventDefault(); setSobre(c.k); } : undefined}
              onDragLeave={admin ? () => setSobre((s) => (s === c.k ? null : s)) : undefined}
              onDrop={admin ? (e) => { e.preventDefault(); soltar(c.k); } : undefined}>
              <div className="columna-cab">
                <span title={auto ? `En curso, ${diasAviso}+ días sin novedades y sin un paso con fecha por delante` : undefined}>{c.t}</span>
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
                    className={`tarjeta mini${arrastrando === p.id ? " levantada" : ""}${p.nivel === "critico" ? " critica" : ""}`}>
                    {p.area && <div className="mini-area">{p.area}</div>}
                    <div className="mini-t">{p.title}</div>
                    <div className="mini-d">
                      <span>{p.owner ?? "Sin titular"}</span>
                      <span className={`impacto ${p.impacto}`}><i />{p.impacto === "alto" ? "Alto" : p.impacto === "medio" ? "Medio" : "Bajo"}</span>
                    </div>
                    {p.status === "en_curso" && p.next_step && (
                      <div className="mini-paso">{p.next_step}{p.pasoDe ? <b> · {p.pasoDe}</b> : null}</div>
                    )}
                    {p.status === "en_curso" && (
                      <div className="mini-chips">
                        {p.inactivo && <span className={`chip chico ${p.nivel === "critico" ? "rojo" : "ambar"}`}>{p.dias} días quieto</span>}
                        {p.vencido && <span className="chip chico rojo">Paso vencido {p.next_step_due ? corta(p.next_step_due) : ""}</span>}
                        {!p.vencido && p.next_step_due && <span className="chip chico">Paso {corta(p.next_step_due)}</span>}
                        {p.due_date && <span className={`chip chico${p.fueraDeFecha ? " rojo" : ""}`} title="Fecha del proyecto">Entrega {corta(p.due_date)}</span>}
                      </div>
                    )}
                    {p.status === "en_medicion" && p.review_date && <div className="mini-chips"><span className="chip chico azul">Revisar {corta(p.review_date)}</span></div>}
                    {p.status === "hecho" && p.resultado && <div className="mini-chips"><span className={`chip chico ${RES[p.resultado]?.[1] ?? ""}`}>{RES[p.resultado]?.[0]}</span></div>}
                    {p.status === "cola" && p.due_date && <div className="mini-chips"><span className="chip chico" title="Fecha del proyecto">Entrega {corta(p.due_date)}</span></div>}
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
