"use client";
import { useState, useTransition } from "react";
import { probarEnvioAction } from "./actions";

export function CopiarLink({ link }: { link: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="c-link">
      <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link del resumen" />
      <button type="button" className="boton" onClick={async () => { await navigator.clipboard.writeText(link); setOk(true); setTimeout(() => setOk(false), 1800); }}>{ok ? "✓ Copiado" : "Copiar"}</button>
      <a className="boton" href={link} target="_blank" rel="noreferrer">Abrir ↗</a>
    </div>
  );
}

export function Probar({ tipo, texto }: { tipo: "resumen" | "avisos"; texto: string }) {
  const [r, setR] = useState<{ ok: boolean; motivo?: string } | null>(null);
  const [pend, start] = useTransition();
  return (
    <div className="c-probar">
      <button type="button" className="boton" disabled={pend} onClick={() => start(async () => setR(await probarEnvioAction(tipo)))}>{pend ? "Enviando…" : texto}</button>
      {r && <span className={r.ok ? "verde" : "rojo"}>{r.ok ? (r.motivo ?? "✓ Enviado") : r.motivo}</span>}
    </div>
  );
}
