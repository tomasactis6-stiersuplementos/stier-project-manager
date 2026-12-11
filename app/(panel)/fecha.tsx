"use client";
import { useRef, useState } from "react";

/** ISO (AAAA-MM-DD) → DD/MM/AA */
const mostrar = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : "";
};

/** Acepta 18/12, 18/12/26, 18/12/2026, 18-12-26 o 181226. Devuelve ISO o null. */
export function leerFecha(txt: string, anioActual = new Date().getFullYear()): string | null {
  const t = txt.trim();
  let d: number, m: number, y: number;
  const sep = t.match(/^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{2}|\d{4}))?$/);
  const pegado = t.match(/^(\d{2})(\d{2})(\d{2}|\d{4})?$/);
  const r = sep ?? pegado;
  if (!r) return null;
  d = +r[1]; m = +r[2];
  y = r[3] ? (r[3].length === 2 ? 2000 + +r[3] : +r[3]) : anioActual;
  const f = new Date(Date.UTC(y, m - 1, d));
  if (f.getUTCFullYear() !== y || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Campo de fecha en DD/MM/AA. El selector nativo del navegador muestra el formato de su idioma
 * (a veces MM/DD), así que se escribe en un texto propio y el calendario queda como ayuda.
 * Envía la fecha en ISO con el mismo nombre de siempre.
 */
export function Fecha({ name, defaultValue, required, onChange, disabled }: { name: string; defaultValue?: string | null; required?: boolean; onChange?: (iso: string) => void; disabled?: boolean }) {
  const [iso, setIso] = useState(defaultValue ?? "");
  // Solo avisa cuando la fecha queda firme (al salir del campo o al elegirla en el calendario), no mientras se escribe
  const firme = useRef(defaultValue ?? "");
  const confirmar = (v: string) => { if (v !== firme.current) { firme.current = v; onChange?.(v); } };
  const [txt, setTxt] = useState(mostrar(defaultValue ?? ""));
  const texto = useRef<HTMLInputElement>(null);
  const nativo = useRef<HTMLInputElement>(null);

  const escribir = (v: string, previo: string) => {
    // Agrega las barras solo al escribir (no al borrar)
    if (v.length > previo.length && /^\d{2}$|^\d{2}\/\d{2}$/.test(v)) v += "/";
    setTxt(v);
    const f = v ? leerFecha(v) : "";
    setIso(f ?? "");
    texto.current?.setCustomValidity(v && !f ? "Fecha inválida. Usá DD/MM/AA." : "");
  };
  const abrir = () => {
    const el = nativo.current;
    if (!el) return;
    try { el.showPicker(); } catch { el.focus(); el.click(); }
  };

  return (
    <span className="fecha">
      <input ref={texto} type="text" inputMode="numeric" placeholder="DD/MM/AA" maxLength={10} autoComplete="off"
        value={txt} required={required} disabled={disabled} onChange={(e) => escribir(e.target.value, txt)} onBlur={() => { if (iso) setTxt(mostrar(iso)); if (iso || !txt) confirmar(iso); }} />
      <button type="button" className="fecha-cal" onClick={abrir} disabled={disabled} aria-label="Elegir en el calendario" title="Elegir en el calendario">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>
      </button>
      <input ref={nativo} type="date" className="fecha-nativo" tabIndex={-1} aria-hidden value={iso}
        onChange={(e) => { setIso(e.target.value); setTxt(mostrar(e.target.value)); texto.current?.setCustomValidity(""); confirmar(e.target.value); }} />
      <input type="hidden" name={name} value={iso} />
    </span>
  );
}
