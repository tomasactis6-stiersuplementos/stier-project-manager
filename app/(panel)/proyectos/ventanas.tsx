"use client";
// Pop-ups de proyectos: mover de estado (con motivo, queda en el log) y actualizar en un solo guardado.
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { moverAction, actualizarAction, retomarAction, completarAction } from "./actions";
import { Fecha } from "../fecha";
import { Elegir } from "../elegir";

export type MiniProyecto = {
  id: number; title: string; status: string; owner_id: number | null; due_date: string | null;
  next_step: string | null; next_step_due: string | null; next_step_owner: number | null;
  metric: string | null; review_date: string | null; actual_result: string | null;
};
export type MiniPersona = { id: number; name: string; role_label: string | null; active: boolean };

const ESTADO: Record<string, string> = { cola: "En cola", en_curso: "En curso", en_medicion: "Rodaje", hecho: "Hecho", archivado: "Archivado" };
const TITULO: Record<string, string> = { cola: "Mandar a la cola", en_curso: "Pasar a en curso", en_medicion: "Pasar a rodaje", hecho: "Marcar hecho", archivado: "Archivar" };
const AYUDA: Record<string, string> = {
  cola: "Vuelve a esperar turno.",
  en_curso: "Arranca. Necesita un titular y una fecha para el proyecto.",
  en_medicion: "Ya se entregó. Se sigue de cerca unas semanas hasta que quede andando solo.",
  hecho: "Se termina. Si querés, anotá una primera lectura de cómo anda.",
  archivado: "Se pausa o se descarta. El motivo queda en el historial.",
};
const MOTIVO: Record<string, string> = {
  cola: "Por qué vuelve a la cola",
  en_curso: "Qué cambió o con qué arranca",
  en_medicion: "Qué se entregó",
  hecho: "Nota",
  archivado: "Motivo (obligatorio)",
};

function Ventana({ titulo, sub, onClose, children }: { titulo: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  // Se dibuja en <body> para que ninguna tabla o columna lo tape
  return createPortal(
    <div className="ventana-fondo" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ventana tarjeta" role="dialog" aria-modal="true">
        <div className="tarjeta-cab con-linea">
          <div><h3>{titulo}</h3>{sub && <p className="sub" style={{ margin: "4px 0 0" }}>{sub}</p>}</div>
          <button type="button" className="cerrar" onClick={onClose} aria-label="Cerrar">×</button>
        </div>
        <div className="tarjeta-cuerpo">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

function Personas({ name, personas, valor, vacio }: { name: string; personas: MiniPersona[]; valor?: number | null; vacio: string; requerido?: boolean }) {
  return <Elegir name={name} valor={valor ? String(valor) : ""} vacio={vacio} opciones={personas.filter((x) => x.active || x.id === valor).map((x) => ({ v: String(x.id), t: x.name, sub: x.role_label ?? undefined }))} />;
}

/** Pop-up de movimiento: lo usan el tablero (al soltar) y los botones del detalle */
export function VentanaMover({ p, to, personas, onClose, onDone }: { p: MiniProyecto; to: string; personas: MiniPersona[]; onClose: () => void; onDone?: (aviso?: string) => void }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pend, start] = useTransition();
  const enviar = (fd: FormData) => start(async () => {
    const r = await moverAction(fd);
    if (!r.ok) { setError(r.mensaje); return; }
    onDone?.(r.avisos?.join(" ") || undefined);
    onClose();
    router.refresh();
  });
  return (
    <Ventana titulo={<>{TITULO[to]}</>} sub={<><b style={{ color: "var(--texto-2)" }}>{p.title}</b> · {ESTADO[p.status]} → {ESTADO[to]}. {AYUDA[to]}</>} onClose={onClose}>
      <form action={enviar} className="pila">
        <input type="hidden" name="id" value={p.id} />
        <input type="hidden" name="to" value={to} />
        {error && <div className="aviso rojo" style={{ margin: 0 }}>{error}</div>}
        <label className="campo ancho">{MOTIVO[to]}
          <textarea name="nota" rows={2} autoFocus required={to === "archivado"} placeholder={to === "archivado" ? "Ej.: Seba prefiere esperar a que esté el local nuevo" : "Opcional"} />
        </label>
        {to === "en_curso" && (
          <>
            <div className="fila-campos">
              <label className="campo ancho">Titular del proyecto<Personas name="owner_id" personas={personas} valor={p.owner_id} vacio="Elegí quién lo lleva" requerido /></label>
              <label className="campo">Fecha del proyecto<Fecha name="due_date" defaultValue={p.due_date ?? ""} required /></label>
            </div>
            <Paso p={p} personas={personas} />
          </>
        )}
        {to === "en_medicion" && (
          <label className="campo">Fin del rodaje<Fecha name="review_date" defaultValue={p.review_date ?? ""} /></label>
        )}
        {to === "hecho" && (
          <>
            <label className="campo ancho">Primera lectura<input name="actual_result" defaultValue={p.actual_result ?? ""} placeholder="Opcional. Ej.: funciona y Juan lo usa todos los días" /></label>
            <label className="campo ancho">Link al panel de métricas<input name="metrics_url" placeholder="Opcional" inputMode="url" /></label>
          </>
        )}
        <div className="acciones">
          <button className="boton primario" disabled={pend}>{pend ? "Guardando…" : TITULO[to]}</button>
          <button type="button" className="boton" onClick={onClose}>Cancelar</button>
        </div>
        <p className="sec" style={{ margin: 0 }}>Queda registrado en el historial y en Movimientos.</p>
      </form>
    </Ventana>
  );
}

/** Botón que abre el pop-up de movimiento (detalle del proyecto) */
function Paso({ p, personas }: { p: MiniProyecto; personas: MiniPersona[] }) {
  return (
    <div className="paso-campos">
      <label className="campo ancho">Próximo paso<input name="next_step" defaultValue={p.next_step ?? ""} placeholder="Una acción concreta" /></label>
      <div className="fila-campos">
        <label className="campo ancho">Lo hace<Personas name="next_step_owner" personas={personas} valor={p.next_step_owner ?? p.owner_id} vacio="El titular" /></label>
        <label className="campo">Para cuándo<Fecha name="next_step_due" defaultValue={p.next_step_due ?? ""} /></label>
      </div>
    </div>
  );
}

/** Pop-up para sacar un proyecto de "Sin movimiento": todo opcional, para que sea ágil */
export function VentanaCompletar({ id, title, to, onClose }: { id: number; title: string; to: string; onClose: () => void }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pend, start] = useTransition();
  const hecho = to === "hecho";
  const enviar = (fd: FormData) => start(async () => {
    const r = await completarAction(fd);
    if (!r.ok) { setError(r.mensaje ?? "No se pudo guardar."); return; }
    onClose();
    router.refresh();
  });
  return (
    <Ventana titulo={hecho ? "Primera lectura" : "Agregar una nota"} sub={<><b style={{ color: "var(--texto-2)" }}>{title}</b> · pasó a {ESTADO[to] ?? to}.</>} onClose={onClose}>
      <form action={enviar} className="pila">
        <input type="hidden" name="id" value={id} />
        {error && <div className="aviso rojo" style={{ margin: 0 }}>{error}</div>}
        {hecho ? (
          <>
            <label className="campo ancho">¿Cómo anda?<input name="actual_result" autoFocus placeholder="Ej.: funciona y Juan lo usa todos los días" /></label>
            <label className="campo ancho">Link al panel de métricas<input name="metrics_url" placeholder="Opcional" inputMode="url" /></label>
          </>
        ) : (
          <label className="campo ancho">Nota<textarea name="nota" rows={3} autoFocus placeholder="Qué cambió o por qué se movió" /></label>
        )}
        <div className="acciones">
          <button className="boton primario" disabled={pend}>{pend ? "Guardando…" : "Guardar"}</button>
          <button type="button" className="boton" onClick={onClose}>Ahora no</button>
        </div>
      </form>
    </Ventana>
  );
}
