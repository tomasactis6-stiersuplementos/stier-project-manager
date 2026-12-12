"use client";
// Desplegable propio (el nativo del navegador se ve claro y de otro sistema). Teclado: flechas, Enter y Escape.
import { useEffect, useRef, useState } from "react";

export type Opcion = { v: string; t: string; sub?: string };

export function Elegir({ valor, opciones, vacio, disabled, onChange, name, avatar = true }: {
  valor: string; opciones: Opcion[]; vacio: string; disabled?: boolean; onChange?: (v: string) => void; name?: string; avatar?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [actual, setActual] = useState(valor);
  const [foco, setFoco] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => setActual(valor), [valor]);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto]);

  const todas: Opcion[] = [{ v: "", t: vacio }, ...opciones];
  const sel = todas.find((o) => o.v === actual) ?? todas[0];
  const elegir = (o: Opcion) => { setActual(o.v); setAbierto(false); if (o.v !== actual) onChange?.(o.v); };
  const abrir = () => { if (disabled) return; setFoco(Math.max(0, todas.findIndex((o) => o.v === actual))); setAbierto(true); };

  return (
    <div className={`elegir${abierto ? " abierto" : ""}`} ref={caja}>
      {name && <input type="hidden" name={name} value={actual} />}
      <button type="button" className="elegir-btn" disabled={disabled} aria-haspopup="listbox" aria-expanded={abierto}
        onClick={() => (abierto ? setAbierto(false) : abrir())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!abierto) abrir(); else setFoco((f) => (f + (e.key === "ArrowDown" ? 1 : -1) + todas.length) % todas.length); }
          else if (e.key === "Enter" && abierto) { e.preventDefault(); elegir(todas[foco]); }
          else if (e.key === "Escape" && abierto) { e.preventDefault(); e.stopPropagation(); setAbierto(false); }
        }}>
        {avatar && sel.v && <b className="elegir-av">{sel.t.charAt(0)}</b>}
        <span className={sel.v ? "" : "tenue"}>{sel.t}</span>
        <svg className="elegir-flecha" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {abierto && (
        <div className="elegir-lista" role="listbox">
          {todas.map((o, i) => (
            <button key={o.v || "vacio"} type="button" role="option" aria-selected={o.v === actual}
              className={`${o.v === actual ? "sel" : ""}${i === foco ? " foco" : ""}`}
              onMouseEnter={() => setFoco(i)} onClick={() => elegir(o)}>
              {avatar && (o.v ? <b className="elegir-av">{o.t.charAt(0)}</b> : <b className="elegir-av vacio">–</b>)}
              <span>{o.t}{o.sub && <em>{o.sub}</em>}</span>
              {o.v === actual && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
