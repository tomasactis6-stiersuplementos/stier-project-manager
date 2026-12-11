"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { moverAction } from "./actions";

type Card = { id: number; title: string; status: string; owner: string | null; impacto: string; nivel: string; vencido: boolean; dias: number; due: string | null; blocker: string | null; resultado: string | null };

const COLS: { k: string; t: string }[] = [
  { k: "cola", t: "Cola" }, { k: "activo", t: "Activo" }, { k: "frenado", t: "Frenado" }, { k: "en_medicion", t: "En medición" }, { k: "cerrado", t: "Cerrado" },
];
const RES: Record<string, [string, string]> = { cumplio: ["Cumplió", "verde"], parcial: ["Parcial", "ambar"], no_cumplio: ["No cumplió", "rojo"], sin_medicion: ["Sin medición", ""] };
const corta = (ymd: string) => { const [, m, d] = ymd.split("-"); return `${+d}/${+m}`; };

/** Tablero por estado. El admin arrastra tarjetas; si la regla pide datos, se abre el formulario en vez de fallar. */
export function Tablero({ proyectos, admin, limite, enCurso }: { proyectos: Card[]; admin: boolean; limite: number; enCurso: number }) {
  const router = useRouter();
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pend, start] = useTransition();

  const soltar = (to: string) => {
    const id = arrastrando;
    setSobre(null); setArrastrando(null);
    const card = proyectos.find((p) => p.id === id);
    if (!id || !card || card.status === to) return;
    start(async () => {
      const r = await moverAction(id, to);
      if (r.abrir) router.push(r.abrir);
      else { setMsg(r.mensaje ?? null); router.refresh(); }
    });
  };

  return (
    <>
      {msg && <div className="aviso ambar" onClick={() => setMsg(null)}>{msg}</div>}
      <div className={`tablero${pend ? " ocupado" : ""}`}>
        {COLS.map((c) => {
          const cards = proyectos.filter((p) => p.status === c.k);
          const lleno = c.k === "activo" && enCurso >= limite;
          return (
            <section key={c.k} className={`columna${sobre === c.k ? " sobre" : ""}`}
              onDragOver={admin ? (e) => { e.preventDefault(); setSobre(c.k); } : undefined}
              onDragLeave={admin ? () => setSobre((s) => (s === c.k ? null : s)) : undefined}
              onDrop={admin ? (e) => { e.preventDefault(); soltar(c.k); } : undefined}>
              <div className="columna-cab">
                <span>{c.t}</span>
                <span className={`contador${lleno ? " ambar" : ""}`} title={c.k === "activo" ? "Activos y frenados cuentan para el límite" : undefined}>
                  {c.k === "activo" ? `${enCurso} de ${limite}` : cards.length}
                </span>
              </div>
              <div className="columna-cuerpo">
                {cards.length === 0 && <div className="columna-vacia">{admin ? "Arrastrá un proyecto acá" : "Sin proyectos"}</div>}
                {cards.map((p) => (
                  <Link key={p.id} href={`/proyectos/${p.id}`} draggable={admin}
                    onDragStart={admin ? (e) => { setArrastrando(p.id); e.dataTransfer.effectAllowed = "move"; } : undefined}
                    onDragEnd={() => { setArrastrando(null); setSobre(null); }}
                    className={`tarjeta mini${arrastrando === p.id ? " levantada" : ""}${p.nivel === "critico" ? " critica" : ""}`}>
                    <div className="mini-t">{p.title}</div>
                    <div className="mini-d">
                      <span>{p.owner ?? "Sin titular"}</span>
                      <span className={`impacto ${p.impacto}`}><i />{p.impacto === "alto" ? "Alto" : p.impacto === "medio" ? "Medio" : "Bajo"}</span>
                    </div>
                    {(p.status === "activo" || p.status === "frenado") && (
                      <div className="mini-chips">
                        {p.status === "frenado" && <span className="chip chico rojo" title={p.blocker ?? ""}>Frenado</span>}
                        {p.nivel === "critico" && <span className="chip chico rojo">{p.dias} días sin tocar</span>}
                        {p.nivel === "advertencia" && <span className="chip chico ambar">Quieto {p.dias} días</span>}
                        {p.vencido && <span className="chip chico rojo">Vencido {p.due ? corta(p.due) : ""}</span>}
                        {!p.vencido && p.due && p.status === "activo" && p.nivel === "normal" && <span className="chip chico">Paso {corta(p.due)}</span>}
                      </div>
                    )}
                    {p.status === "cerrado" && p.resultado && <div className="mini-chips"><span className={`chip chico ${RES[p.resultado]?.[1] ?? ""}`}>{RES[p.resultado]?.[0]}</span></div>}
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <p className="sec" style={{ marginTop: 10 }}>{admin ? "Arrastrá las tarjetas para cambiar el estado. Pausados y descartados están en la lista." : "Pausados y descartados están en la lista."}</p>
    </>
  );
}
