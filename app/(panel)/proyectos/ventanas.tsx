"use client";
// Pop-ups de proyectos: mover de estado (con motivo, queda en el log) y actualizar en un solo guardado.
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { moverAction, actualizarAction } from "./actions";

export type MiniProyecto = {
  id: number; title: string; status: string; owner_id: number | null; next_step: string | null; next_step_due: string | null;
  blocker: string | null; blocker_with: number | null; metric: string | null; review_date: string | null; actual_result: string | null;
};
export type MiniPersona = { id: number; name: string; role_label: string | null; active: boolean };

const ESTADO: Record<string, string> = { cola: "En cola", en_curso: "En curso", en_medicion: "En medición", hecho: "Hecho", archivado: "Archivado" };
const TITULO: Record<string, string> = { cola: "Mandar a la cola", en_curso: "Pasar a en curso", en_medicion: "Pasar a medición", hecho: "Marcar hecho", archivado: "Archivar" };
const AYUDA: Record<string, string> = {
  cola: "Vuelve a esperar turno.",
  en_curso: "Arranca. Necesita un titular.",
  en_medicion: "Ya está hecho y queda en observación. Anotá qué vas a mirar, si lo sabés.",
  hecho: "Se termina. Si no se puede medir, dejá el resultado vacío: queda como entregado sin medir.",
  archivado: "Se pausa o se descarta. El motivo queda en el historial.",
};
const MOTIVO: Record<string, string> = {
  cola: "Por qué vuelve a la cola",
  en_curso: "Qué cambió o con qué arranca",
  en_medicion: "Qué se entregó",
  hecho: "Qué se logró",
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

function Personas({ name, personas, valor, vacio, requerido }: { name: string; personas: MiniPersona[]; valor?: number | null; vacio: string; requerido?: boolean }) {
  return (
    <select name={name} defaultValue={valor ?? ""} required={requerido}>
      <option value="">{vacio}</option>
      {personas.filter((p) => p.active || p.id === valor).map((p) => <option key={p.id} value={p.id}>{p.name}{p.role_label ? ` · ${p.role_label}` : ""}</option>)}
    </select>
  );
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
            <label className="campo ancho">Titular<Personas name="owner_id" personas={personas} valor={p.owner_id} vacio="Elegí quién lo lleva" requerido /></label>
            <div className="fila-campos">
              <label className="campo ancho">Próximo paso<input name="next_step" defaultValue={p.next_step ?? ""} placeholder="Una acción concreta" /></label>
              <label className="campo">Para cuándo<input type="date" name="next_step_due" defaultValue={p.next_step_due ?? ""} /></label>
            </div>
          </>
        )}
        {to === "en_medicion" && (
          <div className="fila-campos">
            <label className="campo ancho">Qué vas a mirar<input name="metric" defaultValue={p.metric ?? ""} placeholder="Ej.: recontactos por semana" /></label>
            <label className="campo">Revisar el<input type="date" name="review_date" defaultValue={p.review_date ?? ""} /></label>
          </div>
        )}
        {to === "hecho" && (
          <div className="fila-campos">
            <label className="campo ancho">Resultado<input name="actual_result" defaultValue={p.actual_result ?? ""} placeholder="Opcional. Ej.: 40 recontactos por semana" /></label>
            <label className="campo">¿Cómo salió?
              <select name="result_outcome" defaultValue="">
                <option value="">Sin medir</option>
                <option value="cumplio">Cumplió</option>
                <option value="parcial">Parcial</option>
                <option value="no_cumplio">No cumplió</option>
              </select>
            </label>
          </div>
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
export function BotonMover({ p, to, personas, primario }: { p: MiniProyecto; to: string; personas: MiniPersona[]; primario?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <>
      <button type="button" className={`boton${primario ? " primario" : ""}`} onClick={() => setAbierto(true)}>{TITULO[to]}</button>
      {abierto && <VentanaMover p={p} to={to} personas={personas} onClose={() => setAbierto(false)} onDone={(a) => a && setAviso(a)} />}
      {aviso && <div className="aviso ambar flotante" onClick={() => setAviso(null)}>{aviso}</div>}
    </>
  );
}

/** Formulario "Actualizar": qué pasó, próximo paso, fecha y la etiqueta de trabado */
export function FormActualizar({ p, personas, onDone }: { p: MiniProyecto; personas: MiniPersona[]; onDone?: () => void }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [trabado, setTrabado] = useState(Boolean(p.blocker));
  const [tipo, setTipo] = useState("avance");
  const [pend, start] = useTransition();
  const enCurso = p.status === "en_curso";
  const enviar = (fd: FormData) => start(async () => {
    const r = await actualizarAction(fd);
    if (!r.ok) { setError(r.mensaje); setOk(false); return; }
    setError(null); setOk(true);
    router.refresh();
    onDone?.();
  });
  return (
    <form action={enviar} className="pila actualizar" key={`${p.id}-${p.next_step}-${p.blocker}`}>
      <input type="hidden" name="id" value={p.id} />
      {error && <div className="aviso rojo" style={{ margin: 0 }}>{error}</div>}
      {ok && !onDone && <div className="aviso verde" style={{ margin: 0 }}>Guardado.</div>}
      <div className="tipos">
        {[["avance", "Avance"], ["empuje", "Empuje"], ["nota", "Nota"]].map(([k, l]) => (
          <label key={k} className={tipo === k ? "activo" : ""}><input type="radio" name="log_type" value={k} checked={tipo === k} onChange={() => setTipo(k)} />{l}</label>
        ))}
      </div>
      {tipo === "empuje" && <label className="campo ancho">A quién perseguiste<Personas name="contacted_person_id" personas={personas} vacio="Elegí" /></label>}
      <textarea name="log_body" rows={2} placeholder={tipo === "empuje" ? "Qué le pediste y qué te respondió" : "Qué pasó"} />
      <div className="fila-campos">
        <label className="campo ancho">Próximo paso<input name="next_step" defaultValue={p.next_step ?? ""} placeholder="Una acción concreta" /></label>
        <label className="campo">Para cuándo<input type="date" name="next_step_due" defaultValue={p.next_step_due ?? ""} /></label>
      </div>
      {enCurso && (
        <div className={`freno${trabado ? " activo" : ""}`}>
          <input type="hidden" name="trabado_mostrado" value="1" />
          <label className="check"><input type="checkbox" name="trabado" checked={trabado} onChange={(e) => setTrabado(e.target.checked)} />Está trabado</label>
          {trabado && (
            <>
              <input name="blocker" defaultValue={p.blocker ?? ""} placeholder="Qué lo traba" required />
              <Personas name="blocker_with" personas={personas} valor={p.blocker_with} vacio="Con quién está trabado" requerido />
            </>
          )}
        </div>
      )}
      <button className="boton primario" style={{ width: "100%" }} disabled={pend}>{pend ? "Guardando…" : "Guardar"}</button>
    </form>
  );
}

/** Botón "Actualizar" de cada fila de la lista: abre el formulario en un pop-up */
export function BotonActualizar({ p, personas }: { p: MiniProyecto; personas: MiniPersona[] }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" className="boton chico" onClick={(e) => { e.preventDefault(); setAbierto(true); }}>Actualizar</button>
      {abierto && (
        <Ventana titulo="Actualizar" sub={p.title} onClose={() => setAbierto(false)}>
          <FormActualizar p={p} personas={personas} onDone={() => setAbierto(false)} />
        </Ventana>
      )}
    </>
  );
}
