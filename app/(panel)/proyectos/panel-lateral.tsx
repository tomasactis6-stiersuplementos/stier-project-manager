"use client";
// Panel lateral del tablero (estilo Faro): todo se edita en el lugar y se guarda solo.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { detalleAction, guardarCampoAction, actualizarAction, pasoAction, crearRapidoAction, esperarAction } from "./actions";
import type { MiniPersona, MiniProyecto } from "./ventanas";
import { Fecha } from "../fecha";
import { Elegir } from "../elegir";
import { diasHasta, relativo } from "../ui";

type Detalle = NonNullable<Awaited<ReturnType<typeof detalleAction>>>;
export type MiniArea = { id: number; name: string; active: boolean };

export const ESTADOS_PANEL: { k: string; t: string }[] = [
  { k: "cola", t: "Cola" }, { k: "en_curso", t: "En curso" }, { k: "en_medicion", t: "Rodaje" }, { k: "hecho", t: "Hecho" },
];
const TIPO_LOG: Record<string, [string, string]> = { avance: ["Avance", "verde"], empuje: ["Empuje", "rojo"], decision: ["Movimiento", "azul"], freno: ["Freno", "ambar"], nota: ["Nota", "gris"] };

/** Contenedor común: fondo oscurecido + hoja que entra desde la derecha */
export function Hoja({ onClose, etiqueta, children }: { onClose: () => void; etiqueta: string; children: (cerrar: () => void) => ReactNode }) {
  const [cerrando, setCerrando] = useState(false);
  const cerrar = useCallback(() => { setCerrando(true); setTimeout(onClose, 200); }, [onClose]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".ventana-fondo")) cerrar(); };
    document.addEventListener("keydown", k);
    document.body.classList.add("sin-scroll");
    return () => { document.removeEventListener("keydown", k); document.body.classList.remove("sin-scroll"); };
  }, [cerrar]);
  return createPortal(
    <>
      <div className={`hoja-fondo${cerrando ? " sale" : ""}`} onMouseDown={cerrar} />
      <aside className={`hoja${cerrando ? " sale" : ""}`} role="dialog" aria-modal="true" aria-label={etiqueta}>{children(cerrar)}</aside>
    </>,
    document.body,
  );
}

/** Textarea que crece con el contenido */
export function Crece({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const ajustar = () => {
    const el = ref.current;
    if (!el || (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content"))) return; // el navegador ya lo hace solo
    el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`;
  };
  useEffect(ajustar);
  return <textarea ref={ref} rows={1} className={className} onInput={ajustar} {...props} />;
}

export function Pasos({ pasos, admin, onAgregar, onMarcar, onBorrar }: {
  pasos: { id: number; text: string; done: boolean }[]; admin: boolean;
  onAgregar: (t: string) => void; onMarcar: (id: number, v: boolean) => void; onBorrar?: (id: number) => void;
}) {
  const [nuevo, setNuevo] = useState("");
  const hechos = pasos.filter((p) => p.done).length;
  return (
    <div className="pasos">
      {pasos.length > 0 && (
        <div className="pasos-barra"><div><span style={{ width: `${(hechos / pasos.length) * 100}%` }} /></div><em>{hechos} de {pasos.length}</em></div>
      )}
      {pasos.map((p) => (
        <div key={p.id} className={`paso-item${p.done ? " hecho" : ""}`}>
          <button type="button" className="paso-check" role="checkbox" aria-checked={p.done} aria-label={p.done ? "Desmarcar" : "Marcar como hecho"} disabled={!admin} onClick={() => onMarcar(p.id, !p.done)}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </button>
          <span className="paso-t">{p.text}</span>
          {admin && onBorrar && <button type="button" className="paso-x" aria-label="Borrar paso" onClick={() => onBorrar(p.id)}>×</button>}
        </div>
      ))}
      {admin && (
        <label className="paso-nuevo">
          <span aria-hidden>+</span>
          <input value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Agregar un paso (y Enter)…"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (nuevo.trim()) { onAgregar(nuevo.trim()); setNuevo(""); } } }} />
        </label>
      )}
    </div>
  );
}

export function SelectPersona({ valor, personas, vacio, disabled, onChange, name }: { valor: number | null; personas: MiniPersona[]; vacio: string; disabled?: boolean; onChange?: (v: string) => void; name?: string }) {
  return (
    <Elegir valor={valor ? String(valor) : ""} vacio={vacio} disabled={disabled} onChange={onChange} name={name}
      opciones={personas.filter((p) => p.active || p.id === valor).map((p) => ({ v: String(p.id), t: p.name, sub: p.role_label ?? undefined }))} />
  );
}

type PasoD = Detalle["pasos"][number];

/** "Esperando a alguien": si la pelota está del otro lado, el proyecto no cae en "sin movimiento" */
function Esperando({ quien, dias, admin, onCambiar }: { quien: string | null; dias: number | null; admin: boolean; onCambiar: (v: string | null) => void }) {
  const [editando, setEditando] = useState(false);
  const [txt, setTxt] = useState("");
  if (quien) return (
    <div className="espera on">
      <span className="espera-i" aria-hidden>⏳</span>
      <div className="espera-c"><b>Esperando a {quien}</b><span>{dias ? `hace ${dias} ${dias === 1 ? "día" : "días"}` : "desde hoy"} · no cuenta como sin movimiento</span></div>
      {admin && <button type="button" className="h-pie-btn" onClick={() => onCambiar(null)}>Ya respondió</button>}
    </div>
  );
  if (!admin) return null;
  if (!editando) return <button type="button" className="espera-add" onClick={() => setEditando(true)}>+ Marcar que espera a alguien</button>;
  return (
    <label className="paso-nuevo espera-input">
      <span aria-hidden>⏳</span>
      <input autoFocus value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="¿A quién? (ej.: Seba, el proveedor) y Enter"
        onBlur={() => { if (!txt.trim()) setEditando(false); }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (txt.trim()) { onCambiar(txt.trim()); setTxt(""); setEditando(false); } } if (e.key === "Escape") { e.stopPropagation(); setEditando(false); } }} />
    </label>
  );
}

/** Pasos y paso actual en una sola lista: el actual es el primero sin tildar; al tildarlo, avanza solo */
function Secuencia({ pasos, admin, personas, hoy, onAccion }: {
  pasos: PasoD[]; admin: boolean; personas: MiniPersona[]; hoy: string;
  onAccion: (accion: "agregar" | "editar" | "marcar" | "borrar" | "ordenar", id: number, valor?: unknown) => void;
}) {
  const [nuevo, setNuevo] = useState("");
  const [abierto, setAbierto] = useState<number | null>(null);
  const [verHechos, setVerHechos] = useState(false);
  const [arrastra, setArrastra] = useState<number | null>(null);
  const hechos = pasos.filter((p) => p.done);
  const pendientes = pasos.filter((p) => !p.done);
  const actual = pendientes[0];

  const editor = (p: PasoD) => (
    <div className="sec-editor">
      <div className="h-fila">
        <SelectPersona valor={p.owner_id} personas={personas} vacio="Sin responsable" disabled={!admin} onChange={(v) => onAccion("editar", p.id, { owner_id: v || null })} />
        <Fecha key={`${p.id}-${p.due_date}`} name={`paso-${p.id}`} defaultValue={p.due_date} disabled={!admin} onChange={(v) => onAccion("editar", p.id, { due_date: v || null })} />
      </div>
    </div>
  );
  const meta = (p: PasoD) => {
    const d = p.due_date ? diasHasta(p.due_date, hoy) : null;
    if (!p.owner_name && d === null) return null;
    return (
      <span className="sec-meta">
        {p.owner_name && <span>{p.owner_name}</span>}
        {d !== null && <span className={d < 0 ? "rojo" : d <= 1 ? "ambar" : ""}>{d < 0 ? `venció ${relativo(d)}` : relativo(d)}</span>}
      </span>
    );
  };
  const texto = (p: PasoD, clase: string) => (
    <Crece key={`tx-${p.id}-${p.text}`} className={clase} defaultValue={p.text} readOnly={!admin}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
      onBlur={(e) => { const v = e.target.value.trim(); if (!v) e.target.value = p.text; else if (v !== p.text) onAccion("editar", p.id, { text: v }); }} />
  );
  const check = (p: PasoD) => (
    <button type="button" className="paso-check" role="checkbox" aria-checked={p.done} aria-label={p.done ? "Desmarcar" : "Marcar como hecho"} disabled={!admin}
      onClick={(e) => { e.stopPropagation(); onAccion("marcar", p.id, !p.done); }}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </button>
  );
  const soltarEn = (destino: number) => {
    if (arrastra === null || arrastra === destino) return;
    const ids = pendientes.map((p) => p.id).filter((i) => i !== arrastra);
    ids.splice(ids.indexOf(destino), 0, arrastra);
    onAccion("ordenar", 0, [...hechos.map((h) => h.id), ...ids]);
    setArrastra(null);
  };

  return (
    <div className="secuencia">
      {pasos.length > 0 && (
        <div className="pasos-barra"><div><span style={{ width: `${(hechos.length / pasos.length) * 100}%` }} /></div><em>{hechos.length} de {pasos.length}</em></div>
      )}
      {hechos.length > 0 && (
        <>
          <button type="button" className="sec-hechos-t" onClick={() => setVerHechos(!verHechos)}>
            <span className="sec-ok">✓</span>{hechos.length} {hechos.length === 1 ? "paso hecho" : "pasos hechos"}<i className={verHechos ? "abierto" : ""}>›</i>
          </button>
          {verHechos && hechos.map((p) => (
            <div key={p.id} className="paso-item hecho">{check(p)}<span className="paso-t">{p.text}</span>{admin && <button type="button" className="paso-x" aria-label="Borrar paso" onClick={() => onAccion("borrar", p.id)}>×</button>}</div>
          ))}
        </>
      )}

      {actual ? (
        <div className="sec-actual" key={`actual-${actual.id}`}>
          <div className="sec-actual-etq">Paso actual {meta(actual)}</div>
          <div className="sec-actual-fila">{check(actual)}{texto(actual, "sec-actual-t")}{admin && <button type="button" className="paso-x" aria-label="Borrar paso" onClick={() => onAccion("borrar", actual.id)}>×</button>}</div>
          {editor(actual)}
        </div>
      ) : pasos.length > 0 ? (
        <div className="sec-listo">✓ Todos los pasos hechos. Agregá el siguiente o pasalo a Rodaje.</div>
      ) : null}

      {pendientes.slice(1).map((p, i) => (
        <div key={p.id} className={`paso-item siguiente${abierto === p.id ? " abierto" : ""}${arrastra === p.id ? " arrastrando" : ""}`}
          draggable={admin} onDragStart={() => setArrastra(p.id)} onDragEnd={() => setArrastra(null)}
          onDragOver={(e) => { if (arrastra !== null) e.preventDefault(); }} onDrop={() => soltarEn(p.id)}>
          <div className="paso-fila" onClick={() => setAbierto(abierto === p.id ? null : p.id)}>
            <span className="paso-n">{i + 2}</span>
            <span className="paso-t">{p.text}</span>
            {meta(p)}
            {admin && <button type="button" className="paso-x" aria-label="Borrar paso" onClick={(e) => { e.stopPropagation(); onAccion("borrar", p.id); }}>×</button>}
          </div>
          {abierto === p.id && <div className="paso-abierto">{texto(p, "h-area")}{editor(p)}</div>}
        </div>
      ))}

      {admin && (
        <label className="paso-nuevo">
          <span aria-hidden>+</span>
          <input value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder={pasos.length ? "Agregar un paso (y Enter)…" : "Primer paso (y Enter)…"}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (nuevo.trim()) { onAccion("agregar", 0, nuevo.trim()); setNuevo(""); } } }} />
        </label>
      )}
      {pasos.length === 0 && !admin && <p className="sec" style={{ margin: 0 }}>Sin pasos cargados.</p>}
    </div>
  );
}

export function PanelLateral({ id, hoy, admin, personas, areas, version, onClose, onMover }: {
  id: number; hoy: string; admin: boolean; personas: MiniPersona[]; areas: MiniArea[]; version: number;
  onClose: () => void; onMover: (p: MiniProyecto, to: string) => void;
}) {
  const router = useRouter();
  const [d, setD] = useState<Detalle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(0);
  const [tipo, setTipo] = useState("avance");
  const [novedad, setNovedad] = useState("");
  const [verTodo, setVerTodo] = useState(false);

  const cargar = useCallback(async () => {
    const r = await detalleAction(id);
    if (r) { setD(r); setError(null); } else setError("No se pudo abrir el proyecto.");
  }, [id]);
  useEffect(() => { cargar(); }, [cargar, version]);

  const listo = async (r: { ok: boolean; mensaje?: string }) => {
    if (!r.ok) { setError(r.mensaje ?? "No se pudo guardar."); return; }
    setError(null); setGuardado(Date.now());
    await cargar();
    router.refresh();
  };
  /** Campos generales */
  const campo = async (k: string, v: string) => {
    if (!d || String((d.p as Record<string, unknown>)[k] ?? "") === v) return;
    const fd = new FormData(); fd.set("id", String(id)); fd.set(k, v);
    await listo(await guardarCampoAction(fd));
  };
  /** Próximo paso y novedades (cuentan como actividad) */
  const actualizar = async (datos: Record<string, string>) => {
    const fd = new FormData(); fd.set("id", String(id));
    for (const [k, v] of Object.entries(datos)) fd.set(k, v);
    await listo(await actualizarAction(fd));
  };
  const paso = async (accion: "agregar" | "editar" | "marcar" | "borrar" | "ordenar", pid: number, v?: unknown) => {
    // Se ve al instante; después se confirma con el servidor
    if (d && accion === "marcar") setD({ ...d, pasos: d.pasos.map((x) => (x.id === pid ? { ...x, done: Boolean(v) } : x)) });
    if (d && accion === "borrar") setD({ ...d, pasos: d.pasos.filter((x) => x.id !== pid) });
    if (d && accion === "ordenar") { const ids = v as number[]; setD({ ...d, pasos: ids.map((i) => d.pasos.find((x) => x.id === i)!).filter(Boolean) }); }
    await listo(await pasoAction(accion, accion === "agregar" || accion === "ordenar" ? id : pid, v));
  };

  const p = d?.p;
  const mini: MiniProyecto | null = p ? {
    id: p.id, title: p.title, status: p.status, owner_id: p.owner_id, due_date: p.due_date, next_step: p.next_step,
    next_step_due: p.next_step_due, next_step_owner: p.next_step_owner, metric: p.metric, review_date: p.review_date, actual_result: p.actual_result,
  } : null;
  const ro = !admin;
  const logs = d ? (verTodo ? d.logs : d.logs.slice(0, 4)) : [];

  return (
    <Hoja onClose={onClose} etiqueta={p?.title ?? "Proyecto"}>
      {(cerrar) => !p || !d ? (
        <div className="hoja-cuerpo"><div className="hoja-cargando">{error ?? <><i /><i /><i /></>}</div></div>
      ) : (
        <>
          <div className="h-cab">
            <Crece key={`t-${p.id}-${p.title}`} className="h-titulo" defaultValue={p.title} readOnly={ro} aria-label="Nombre del proyecto"
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
              onBlur={(e) => { const v = e.target.value.trim(); if (v) campo("title", v); else e.target.value = p.title; }} />
            <button type="button" className="hoja-x" onClick={cerrar} aria-label="Cerrar">×</button>
            <div className="h-sub">
              {p.inactivo ? <span className={p.nivel === "critico" ? "rojo" : "ambar"}>{p.dias_sin_tocar} días sin novedades</span> : <span>Última novedad {p.dias_sin_tocar <= 0 ? "hoy" : p.dias_sin_tocar === 1 ? "ayer" : `hace ${p.dias_sin_tocar} días`}</span>}
              {p.fuera_de_fecha && <span className="rojo">fuera de fecha</span>}
              {p.status === "archivado" && <span>archivado</span>}
              {guardado > 0 && <span className="h-guardado" key={guardado}>✓ Guardado</span>}
            </div>
            <div className="h-estados" role="tablist" aria-label="Estado">
              {ESTADOS_PANEL.map((e) => (
                <button key={e.k} type="button" role="tab" data-col={e.k} aria-selected={p.status === e.k}
                  className={p.status === e.k ? "activo" : ""} disabled={ro || p.status === e.k}
                  onClick={() => mini && onMover(mini, e.k)}><i />{e.t}</button>
              ))}
            </div>
          </div>

          <div className="hoja-cuerpo h-cuerpo">
            {error && <div className="aviso rojo" style={{ margin: 0 }}>{error}</div>}

            <div className="h-campo">
              <div className="h-etq">Área</div>
              <div className="h-chips">
                {areas.filter((a) => a.active || a.id === p.area_id).map((a) => (
                  <button key={a.id} type="button" disabled={ro} className={`h-chip${p.area_id === a.id ? " activo" : ""}`}
                    onClick={() => campo("area_id", p.area_id === a.id ? "" : String(a.id))}>{a.name}</button>
                ))}
              </div>
            </div>

            <div className="h-fila">
              <div className="h-campo">
                <div className="h-etq">Lo lleva</div>
                <SelectPersona valor={p.owner_id} personas={personas} vacio="Nadie todavía" disabled={ro} onChange={(v) => campo("owner_id", v)} />
              </div>
              <div className="h-campo">
                <div className="h-etq">Entrega {p.due_date && <span className={p.fuera_de_fecha ? "rojo" : ""}>· {relativo(diasHasta(p.due_date, hoy))}</span>}</div>
                <Fecha key={`due-${p.id}-${p.due_date}`} name="due_date_v" defaultValue={p.due_date} disabled={ro} onChange={(v) => campo("due_date", v)} />
              </div>
            </div>


            {p.status === "en_curso" && (
              <Esperando quien={p.waiting_on} dias={p.dias_esperando} admin={admin} onCambiar={async (v) => listo(await esperarAction(p.id, v))} />
            )}

            <div className="h-campo">
              <div className="h-etq">Pasos</div>
              <Secuencia pasos={d.pasos} admin={admin} personas={personas} hoy={hoy} onAccion={paso} />
            </div>

            <div className="h-campo">
              <div className="h-etq">Resultado esperado</div>
              <Crece key={`er-${p.id}-${p.expected_result}`} className="h-area" defaultValue={p.expected_result ?? ""} readOnly={ro}
                placeholder="Qué tiene que pasar para decir que salió bien" onBlur={(e) => campo("expected_result", e.target.value.trim())} />
            </div>

            {(p.status === "en_medicion" || p.status === "hecho") && (
              <div className="h-fila">
                <div className="h-campo">
                  <div className="h-etq">Primera lectura</div>
                  <Crece key={`ar-${p.id}-${p.actual_result}`} className="h-area" defaultValue={p.actual_result ?? ""} readOnly={ro}
                    placeholder="¿Cómo anda?" onBlur={(e) => campo("actual_result", e.target.value.trim())} />
                </div>
                <div className="h-campo">
                  <div className="h-etq">Panel de métricas {p.metrics_url && <a href={p.metrics_url} target="_blank" rel="noreferrer" className="enlace">abrir ↗</a>}</div>
                  <input key={`mu-${p.id}-${p.metrics_url}`} className="h-area" defaultValue={p.metrics_url ?? ""} readOnly={ro} placeholder="Link (opcional)"
                    onBlur={(e) => campo("metrics_url", e.target.value.trim())} />
                </div>
              </div>
            )}

            <div className="h-campo">
              <div className="h-etq">Detalle</div>
              <Crece key={`de-${p.id}-${p.description}`} className="h-area" defaultValue={p.description ?? ""} readOnly={ro}
                placeholder="Para qué sirve, de dónde salió…" onBlur={(e) => campo("description", e.target.value.trim())} />
            </div>

            <div className="h-campo">
              <div className="h-etq">Novedades</div>
              {admin && (
                <div className="h-novedad">
                  <div className="h-tipos">
                    {[["avance", "Avance"], ["empuje", "Empuje"], ["nota", "Nota"]].map(([k, l]) => (
                      <button key={k} type="button" className={tipo === k ? "activo" : ""} onClick={() => setTipo(k)}>{l}</button>
                    ))}
                  </div>
                  <div className="h-novedad-in">
                    <Crece value={novedad} onChange={(e) => setNovedad(e.target.value)} placeholder={tipo === "empuje" ? "A quién perseguiste y qué te respondió…" : "Qué pasó…"}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && novedad.trim()) { e.preventDefault(); actualizar({ log_type: tipo, log_body: novedad.trim() }); setNovedad(""); } }} />
                    <button type="button" disabled={!novedad.trim()} onClick={() => { actualizar({ log_type: tipo, log_body: novedad.trim() }); setNovedad(""); }} aria-label="Cargar novedad">↵</button>
                  </div>
                </div>
              )}
              <ul className="hoja-log">
                {logs.map((l) => (
                  <li key={l.id}>
                    <span className={`hoja-log-t ${TIPO_LOG[l.type]?.[1] ?? "gris"}`}>{TIPO_LOG[l.type]?.[0] ?? l.type}{l.type === "empuje" && l.contacted_name ? ` a ${l.contacted_name}` : ""}</span>
                    <span className="hoja-log-b">{l.body}</span>
                    <span className="hoja-log-c">{l.cuando}</span>
                  </li>
                ))}
              </ul>
              {d.logs.length > 4 && <button type="button" className="h-mas" onClick={() => setVerTodo(!verTodo)}>{verTodo ? "Ver menos" : `Ver las ${d.logs.length} novedades`}</button>}
            </div>
          </div>

          <div className="h-pie">
            {admin && p.status !== "archivado" && <button type="button" className="h-pie-btn" onClick={() => mini && onMover(mini, "archivado")}>Archivar</button>}
            {admin && p.status === "archivado" && <button type="button" className="h-pie-btn" onClick={() => mini && onMover(mini, "cola")}>Devolver a la cola</button>}
            <button type="button" className="h-pie-btn" style={{ marginLeft: "auto" }} onClick={() => navigator.clipboard?.writeText(`${location.origin}/proyectos?ver=${p.id}`).then(() => setGuardado(Date.now()))}>Copiar link</button>
          </div>
        </>
      )}
    </Hoja>
  );
}

/** Alta de proyecto en panel lateral */
export function PanelNuevo({ personas, areas, onClose, onCreado }: { personas: MiniPersona[]; areas: MiniArea[]; onClose: () => void; onCreado: (id: number) => void }) {
  const [area, setArea] = useState<number | null>(null);
  const [pasos, setPasos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pend, setPend] = useState(false);
  const enviar = async (fd: FormData) => {
    setPend(true);
    if (area) fd.set("area_id", String(area));
    for (const x of pasos) fd.append("paso", x);
    const r = await crearRapidoAction(fd);
    setPend(false);
    if (!r.ok || !r.id) { setError(r.mensaje ?? "No se pudo crear."); return; }
    onCreado(r.id);
  };
  return (
    <Hoja onClose={onClose} etiqueta="Nuevo proyecto">
      {(cerrar) => (
        <form action={enviar} className="h-form" onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}>
          <div className="h-cab">
            <Crece name="title" className="h-titulo" placeholder="Nombre del proyecto" autoFocus required
              onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
            <button type="button" className="hoja-x" onClick={cerrar} aria-label="Cerrar">×</button>
            <div className="h-sub"><span>Entra en la cola. Solo el nombre es obligatorio.</span></div>
          </div>
          <div className="hoja-cuerpo h-cuerpo">
            {error && <div className="aviso rojo" style={{ margin: 0 }}>{error}</div>}
            <div className="h-campo">
              <div className="h-etq">Área</div>
              <div className="h-chips">
                {areas.filter((a) => a.active).map((a) => (
                  <button key={a.id} type="button" className={`h-chip${area === a.id ? " activo" : ""}`} onClick={() => setArea(area === a.id ? null : a.id)}>{a.name}</button>
                ))}
              </div>
            </div>
            <div className="h-fila">
              <div className="h-campo">
                <div className="h-etq">Lo lleva</div>
<SelectPersona valor={null} personas={personas} vacio="Nadie todavía" name="owner_id" />
              </div>
              <div className="h-campo">
                <div className="h-etq">Entrega</div>
                <Fecha name="due_date" />
              </div>
            </div>
            <div className="h-campo">
              <div className="h-etq">Resultado esperado</div>
              <Crece name="expected_result" className="h-area" placeholder="Qué tiene que pasar para decir que salió bien" />
            </div>
            <div className="h-campo">
              <div className="h-etq">Detalle</div>
              <Crece name="description" className="h-area" placeholder="Para qué sirve, de dónde salió…" />
            </div>
            <div className="h-campo">
              <div className="h-etq">Pasos</div>
              <Pasos pasos={pasos.map((t, i) => ({ id: i, text: t, done: false }))} admin
                onAgregar={(t) => setPasos([...pasos, t])} onMarcar={() => {}} onBorrar={(i) => setPasos(pasos.filter((_, k) => k !== i))} />
            </div>
          </div>
          <div className="h-pie">
            <button type="button" className="h-pie-btn" onClick={cerrar}>Cancelar</button>
            <button className="boton primario" style={{ marginLeft: "auto" }} disabled={pend}>{pend ? "Creando…" : "Crear proyecto"}</button>
          </div>
        </form>
      )}
    </Hoja>
  );
}
