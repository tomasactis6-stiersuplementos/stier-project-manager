"use client";
// Ideas en tablero: Idea → En evaluación → Aprobada (pasa a la cola de proyectos) / Archivada.
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { detalleIdeaAction, moverIdeaAction, comentarIdeaAction, aprobarIdeaAction, proponerRapidoAction } from "./actions";
import { Hoja, Crece, Pasos, SelectPersona, type MiniArea } from "../proyectos/panel-lateral";
import type { MiniPersona } from "../proyectos/ventanas";
import { Fecha } from "../fecha";
import { columnaIdea } from "../../../lib/etiquetas";

export type IdeaCard = {
  id: number; title: string; description: string | null; status: string; submitted_name: string | null; dias: number;
  atrasada: boolean; comentarios: number; project_id: number | null; project_title: string | null; project_status: string | null;
  decision_note: string | null; estimated_money_impact: string | null;
};

const COLS: { k: string; t: string; d: string; estado: string }[] = [
  { k: "idea", t: "Ideas", d: "Propuestas, todavía sin mirar", estado: "nueva" },
  { k: "evaluacion", t: "En evaluación", d: "Se están pensando", estado: "evaluada" },
  { k: "aprobada", t: "Aprobadas", d: "Ya son proyectos", estado: "en_cola" },
  { k: "archivada", t: "Archivadas", d: "Por ahora no", estado: "descartada" },
];
const ESTADO_PROY: Record<string, string> = { cola: "En cola", en_curso: "En curso", en_medicion: "Rodaje", hecho: "Hecho", archivado: "Archivado" };
const SUAVE = "cubic-bezier(.23, 1, .32, 1)";
const hace = (d: number) => (d <= 0 ? "hoy" : d === 1 ? "ayer" : `hace ${d} días`);

export function TableroIdeas({ ideas, personas, areas, admin, abrir, proponer, soloPaneles = false }: {
  ideas: IdeaCard[]; personas: MiniPersona[]; areas: MiniArea[]; admin: boolean; abrir?: number | null; proponer?: boolean; soloPaneles?: boolean;
}) {
  const router = useRouter();
  const [montado, setMontado] = useState(false);
  const [panel, setPanel] = useState<number | null>(abrir ?? null);
  const [aprobar, setAprobar] = useState<IdeaCard | null>(null);
  const [archivar, setArchivar] = useState<IdeaCard | null>(null);
  const [nueva, setNueva] = useState(Boolean(proponer));
  const [optimista, setOptimista] = useState<{ id: number; col: string } | null>(null);
  const [volando, setVolando] = useState<number | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [toast, setToast] = useState<{ t: string; d?: string; tono: string; href?: string } | null>(null);
  const tomado = useRef<number | null>(null);
  const primera = useRef(true);
  useEffect(() => { primera.current = false; setMontado(true); }, []);
  useEffect(() => { setOptimista(null); }, [ideas]);
  useEffect(() => { if (proponer) setNueva(true); }, [proponer]);
  useEffect(() => { if (abrir) setPanel(abrir); }, [abrir]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5500); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    const u = new URL(window.location.href);
    if (panel) u.searchParams.set("ver", String(panel)); else u.searchParams.delete("ver");
    if (!nueva) u.searchParams.delete("nueva");
    window.history.replaceState(window.history.state, "", u.toString());
  }, [panel, nueva]);

  const colDe = (i: IdeaCard) => (optimista?.id === i.id ? optimista.col : columnaIdea(i.status));

  // FLIP con offsets (igual que el tablero de proyectos: sin temblores)
  const tablero = useRef<HTMLDivElement>(null);
  const nodos = useRef(new Map<number, HTMLElement>());
  const antes = useRef<Map<number, { x: number; y: number }> | null>(null);
  useLayoutEffect(() => {
    const pos = (el: HTMLElement) => { let x = 0, y = 0, e: HTMLElement | null = el; while (e && e !== tablero.current) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent as HTMLElement | null; } return { x, y }; };
    const ahora = new Map<number, { x: number; y: number }>();
    for (const [id, el] of nodos.current) ahora.set(id, pos(el));
    const prev = antes.current; antes.current = ahora;
    if (!prev || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [id, el] of nodos.current) {
      const a = prev.get(id), b = ahora.get(id)!;
      if (!a) continue;
      const dx = a.x - b.x, dy = a.y - b.y;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(1.03)`, zIndex: 5 }, { transform: "translate(0,0) scale(1)", zIndex: 5 }], { duration: Math.abs(dx) > 40 ? 420 : 300, easing: SUAVE });
    }
  }, [ideas, optimista]);

  /** La tarjeta "vuela" hasta Proyectos en el menú y el ítem del menú late al recibirla */
  const volarAProyectos = (ideaId: number) => {
    const el = nodos.current.get(ideaId);
    const destino = document.querySelector<HTMLElement>('.lateral a[href="/proyectos"]');
    if (!el || !destino || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
    const a = el.getBoundingClientRect(), b = destino.getBoundingClientRect();
    const clon = el.cloneNode(true) as HTMLElement;
    Object.assign(clon.style, { position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, margin: "0", zIndex: "90", pointerEvents: "none" });
    clon.classList.add("volando");
    document.body.appendChild(clon);
    setVolando(ideaId);
    const dx = b.left + 24 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const anim = clon.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1, boxShadow: "0 0 0 rgb(0 0 0 / 0)" },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 40}px) scale(.9) rotate(-2deg)`, opacity: 1, boxShadow: "0 24px 50px rgb(0 0 0 / .6)", offset: 0.35 },
      { transform: `translate(${dx}px, ${dy}px) scale(.12)`, opacity: 0.15 },
    ], { duration: 780, easing: "cubic-bezier(.5, 0, .2, 1)", fill: "forwards" });
    return anim.finished.then(() => {
      clon.remove();
      destino.classList.remove("recibe"); void destino.offsetWidth; destino.classList.add("recibe");
      setTimeout(() => destino.classList.remove("recibe"), 900);
      setVolando(null);
    });
  };

  const mover = async (card: IdeaCard, to: string) => {
    const desde = colDe(card);
    if (desde === to) return;
    if (desde === "aprobada") { setToast({ t: "Ya es un proyecto", d: "Se sigue desde Proyectos.", tono: "ambar", href: card.project_id ? `/proyectos?ver=${card.project_id}` : undefined }); return; }
    if (to === "aprobada") { setAprobar(card); return; }
    if (to === "archivada") { setArchivar(card); return; }
    setOptimista({ id: card.id, col: to });
    const r = await moverIdeaAction(card.id, to === "idea" ? "nueva" : "evaluada");
    if (!r.ok) { setOptimista(null); setToast({ t: "No se pudo mover", d: r.mensaje, tono: "ambar" }); return; }
    setToast({ t: `Pasó a «${COLS.find((c) => c.k === to)?.t}»`, d: card.title, tono: "verde" });
    router.refresh();
  };
  const soltar = (to: string) => {
    const card = ideas.find((i) => i.id === tomado.current);
    tomado.current = null; setSobre(null);
    if (card) mover(card, to);
  };

  let orden = 0;
  return (
    <>
      {!soloPaneles && <div className="tablero cuatro" ref={tablero}>
        {COLS.map((c) => {
          const cards = ideas.filter((i) => colDe(i) === c.k);
          return (
            <section key={c.k} data-col={c.k} className={`columna${sobre === c.k ? " sobre" : ""}`}
              onDragOver={admin ? (e) => { e.preventDefault(); if (sobre !== c.k) setSobre(c.k); } : undefined}
              onDragLeave={admin ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSobre((s) => (s === c.k ? null : s)); } : undefined}
              onDrop={admin ? (e) => { e.preventDefault(); soltar(c.k); } : undefined}>
              <div className="columna-cab">
                <div><span className="col-t"><i />{c.t}</span><div className="col-d">{c.d}</div></div>
                <span className="contador">{cards.length}</span>
              </div>
              <div className="columna-cuerpo">
                {cards.length === 0 && <div className="columna-vacia">{c.k === "aprobada" ? "Arrastrá una idea acá para aprobarla" : admin ? "Arrastrá una idea hasta acá" : "Sin ideas"}</div>}
                {cards.map((i) => (
                  <Link key={i.id} href={`/ideas/${i.id}`} draggable={admin && c.k !== "aprobada"} prefetch={false} data-idea={i.id}
                    ref={(el) => { if (el) nodos.current.set(i.id, el); else nodos.current.delete(i.id); }}
                    onClick={(e) => { if (e.metaKey || e.ctrlKey || e.button !== 0) return; e.preventDefault(); setPanel(i.id); }}
                    onDragStart={(e) => { tomado.current = i.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i.id)); }}
                    style={{ ["--i" as string]: orden++, visibility: volando === i.id ? "hidden" : undefined }}
                    className={`tarjeta t idea${primera.current ? " entra" : ""}${panel === i.id ? " abierta" : ""}`}>
                    <div className="t-titulo">{i.title}</div>
                    {i.description && c.k !== "archivada" && <div className="t-lectura">{i.description}</div>}
                    {c.k === "archivada" && i.decision_note && <div className="t-lectura">“{i.decision_note}”</div>}
                    {c.k === "aprobada" && i.project_status && (
                      <div className="t-proy"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>Proyecto · {ESTADO_PROY[i.project_status] ?? i.project_status}</div>
                    )}
                    <div className="t-pie">
                      <span className="t-quien"><b>{(i.submitted_name ?? "?").charAt(0)}</b>{i.submitted_name ?? "Sin nombre"}</span>
                      <span className="t-meta" style={{ opacity: 1 }}>
                        {i.comentarios > 0 && <span title="Comentarios" className="t-com"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>{i.comentarios}</span>}
                        <span className={i.atrasada ? "ambar" : ""} title={i.atrasada ? "Espera respuesta" : undefined}>{hace(i.dias)}</span>
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>}

      {montado && panel && (
        <PanelIdea id={panel} admin={admin} onClose={() => setPanel(null)}
          onMover={(card, to) => mover(card, to)}
          onAprobar={(card) => setAprobar(card)} />
      )}
      {montado && aprobar && (
        <PanelAprobar idea={aprobar} personas={personas} areas={areas} onClose={() => setAprobar(null)}
          onAprobada={async (pid) => {
            const card = aprobar;
            setAprobar(null); setPanel(null);
            await new Promise((r) => setTimeout(r, 230)); // que cierre el panel antes de volar
            await volarAProyectos(card.id);
            setToast({ t: "Pasó a la cola de proyectos", d: card.title, tono: "verde", href: `/proyectos?ver=${pid}` });
            router.refresh();
          }} />
      )}
      {montado && archivar && (
        <VentanaArchivar idea={archivar} onClose={() => setArchivar(null)} onListo={() => {
          setToast({ t: "Idea archivada", d: archivar.title, tono: "verde" }); setArchivar(null); router.refresh();
        }} />
      )}
      {montado && nueva && (
        <PanelProponer personas={personas} admin={admin} onClose={() => setNueva(false)}
          onCreada={(id) => { setNueva(false); setToast({ t: "Idea cargada", d: "Queda en Ideas para evaluar.", tono: "verde" }); router.refresh(); setTimeout(() => setPanel(id), 300); }} />
      )}
      {toast && (
        <div className={`toast ${toast.tono}`} role="status">
          <span className="toast-i">{toast.tono === "verde" ? "✓" : "!"}</span>
          <div style={{ minWidth: 0 }}><b>{toast.t}</b>{toast.d && <div>{toast.d}</div>}</div>
          {toast.href && <Link href={toast.href} className="toast-btn">Ver proyecto</Link>}
          <button type="button" className="toast-x" aria-label="Cerrar" onClick={() => setToast(null)}>×</button>
        </div>
      )}
    </>
  );
}

/** Botón "Proponer idea" del encabezado: abre el panel lateral */
export function BotonProponer() {
  const router = useRouter();
  return <button type="button" className="boton primario" onClick={() => { const u = new URL(location.href); u.searchParams.set("nueva", "1"); router.push(`${u.pathname}${u.search}`, { scroll: false }); }}>Proponer idea</button>;
}

type DetalleIdea = NonNullable<Awaited<ReturnType<typeof detalleIdeaAction>>>;

function PanelIdea({ id, admin, onClose, onMover, onAprobar }: { id: number; admin: boolean; onClose: () => void; onMover: (i: IdeaCard, to: string) => void; onAprobar: (i: IdeaCard) => void }) {
  const router = useRouter();
  const [d, setD] = useState<DetalleIdea | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [comentario, setComentario] = useState("");
  const cargar = useCallback(async () => { const r = await detalleIdeaAction(id); if (r) setD(r); else setError("No se pudo abrir la idea."); }, [id]);
  useEffect(() => { cargar(); }, [cargar]);
  const i = d?.i;
  const card: IdeaCard | null = i ? { ...i, dias: i.dias } as unknown as IdeaCard : null;
  const col = i ? columnaIdea(i.status) : "";
  const comentar = async () => {
    if (!comentario.trim()) return;
    const r = await comentarIdeaAction(id, comentario.trim());
    if (!r.ok) { setError(r.mensaje ?? "No se pudo comentar."); return; }
    setComentario(""); await cargar(); router.refresh();
  };
  const impacto = async (v: string | null) => {
    if (!i) return;
    const r = await moverIdeaAction(id, i.status, undefined, v);
    if (r.ok) { await cargar(); router.refresh(); } else setError(r.mensaje ?? null);
  };
  return (
    <Hoja onClose={onClose} etiqueta={i?.title ?? "Idea"}>
      {(cerrar) => !i || !card ? <div className="hoja-cuerpo"><div className="hoja-cargando">{error ?? <><i /><i /><i /></>}</div></div> : (
        <>
          <div className="h-cab">
            <div className="h-titulo" style={{ cursor: "default" }}>{i.title}</div>
            <button type="button" className="hoja-x" onClick={cerrar} aria-label="Cerrar">×</button>
            <div className="h-sub"><span>La propuso {i.submitted_name ?? "alguien"} · {hace(i.dias)}</span>{i.atrasada && <span className="ambar">espera respuesta</span>}</div>
            <div className="h-estados ideas" role="tablist">
              {COLS.map((c) => (
                <button key={c.k} type="button" role="tab" data-col={c.k} aria-selected={col === c.k} className={col === c.k ? "activo" : ""}
                  disabled={!admin || col === c.k || col === "aprobada"} onClick={() => onMover(card, c.k)}><i />{c.k === "aprobada" ? "Aprobada" : c.k === "archivada" ? "Archivada" : c.k === "idea" ? "Idea" : c.t}</button>
              ))}
            </div>
          </div>
          <div className="hoja-cuerpo h-cuerpo">
            {error && <div className="aviso rojo" style={{ margin: 0 }}>{error}</div>}
            {col === "aprobada" && i.project_id && (
              <Link href={`/proyectos?ver=${i.project_id}`} className="h-proyecto">
                <span>Ahora es el proyecto</span><b>{i.project_title}</b><em>{ESTADO_PROY[i.project_status ?? ""] ?? ""} →</em>
              </Link>
            )}
            {col === "archivada" && i.decision_note && <div className="h-bloque gris"><div className="h-etq">Motivo</div><div>{i.decision_note}</div></div>}
            <div className="h-campo">
              <div className="h-etq">Detalle</div>
              <p className="hoja-desc">{i.description ?? <span className="tenue">Sin detalle.</span>}</p>
            </div>
            <div className="h-campo">
              <div className="h-etq">Impacto estimado en plata</div>
              <div className="h-chips">
                {[["alto", "Alto"], ["medio", "Medio"], ["bajo", "Bajo"]].map(([k, l]) => (
                  <button key={k} type="button" disabled={!admin} className={`h-chip${i.estimated_money_impact === k ? " activo" : ""}`}
                    onClick={() => impacto(i.estimated_money_impact === k ? null : k)}>{l}</button>
                ))}
              </div>
            </div>
            <div className="h-campo">
              <div className="h-etq">Comentarios {d.comentarios.length > 0 && <span>· {d.comentarios.length}</span>}</div>
              <ul className="h-comentarios">
                {d.comentarios.map((c) => (
                  <li key={c.id}><b className="elegir-av">{(c.person_name ?? "?").charAt(0)}</b><div><div className="h-com-cab"><b>{c.person_name ?? "Alguien"}</b><span>{c.cuando}</span></div><div>{c.body}</div></div></li>
                ))}
              </ul>
              <div className="h-novedad"><div className="h-novedad-in">
                <Crece value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Escribí un comentario…"
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); comentar(); } }} />
                <button type="button" disabled={!comentario.trim()} onClick={comentar} aria-label="Comentar">↵</button>
              </div></div>
            </div>
          </div>
          <div className="h-pie">
            {admin && col !== "aprobada" && col !== "archivada" && <button type="button" className="h-pie-btn" onClick={() => onMover(card, "archivada")}>Archivar</button>}
            {admin && col !== "aprobada" && <button type="button" className="boton primario" style={{ marginLeft: "auto" }} onClick={() => onAprobar(card)}>Aprobar y pasar a proyectos</button>}
          </div>
        </>
      )}
    </Hoja>
  );
}

function PanelAprobar({ idea, personas, areas, onClose, onAprobada }: { idea: IdeaCard; personas: MiniPersona[]; areas: MiniArea[]; onClose: () => void; onAprobada: (pid: number) => void }) {
  const [area, setArea] = useState<number | null>(null);
  const [pasos, setPasos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pend, setPend] = useState(false);
  const enviar = async (fd: FormData) => {
    setPend(true);
    fd.set("idea_id", String(idea.id));
    if (area) fd.set("area_id", String(area));
    for (const x of pasos) fd.append("paso", x);
    const r = await aprobarIdeaAction(fd);
    setPend(false);
    if (!r.ok || !r.id) { setError(r.mensaje ?? "No se pudo aprobar."); return; }
    onAprobada(r.id);
  };
  return (
    <Hoja onClose={onClose} etiqueta="Aprobar idea">
      {(cerrar) => (
        <form action={enviar} className="h-form" onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}>
          <div className="h-cab">
            <div className="h-aprobar-etq">Aprobar idea → nuevo proyecto en la cola</div>
            <Crece name="title" className="h-titulo" defaultValue={idea.title} required onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
            <button type="button" className="hoja-x" onClick={cerrar} aria-label="Cerrar">×</button>
            <div className="h-sub"><span>La propuso {idea.submitted_name ?? "alguien"}. Completá lo que sepas; el resto se carga después.</span></div>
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
              <div className="h-campo"><div className="h-etq">Lo lleva</div><SelectPersona valor={null} personas={personas} vacio="Nadie todavía" name="owner_id" /></div>
              <div className="h-campo"><div className="h-etq">Entrega</div><Fecha name="due_date" /></div>
            </div>
            <div className="h-campo">
              <div className="h-etq">Resultado esperado</div>
              <Crece name="expected_result" className="h-area" placeholder="Qué tiene que pasar para decir que salió bien" />
            </div>
            <div className="h-campo">
              <div className="h-etq">Detalle</div>
              <Crece name="description" className="h-area" defaultValue={idea.description ?? ""} placeholder="Para qué sirve, de dónde salió…" />
            </div>
            <div className="h-campo">
              <div className="h-etq">Pasos</div>
              <Pasos pasos={pasos.map((t, k) => ({ id: k, text: t, done: false }))} admin onAgregar={(t) => setPasos([...pasos, t])} onMarcar={() => {}} onBorrar={(k) => setPasos(pasos.filter((_, j) => j !== k))} />
            </div>
          </div>
          <div className="h-pie">
            <button type="button" className="h-pie-btn" onClick={cerrar}>Cancelar</button>
            <button className="boton primario" style={{ marginLeft: "auto" }} disabled={pend}>{pend ? "Aprobando…" : "Aprobar y mandar a la cola"}</button>
          </div>
        </form>
      )}
    </Hoja>
  );
}

function PanelProponer({ personas, admin, onClose, onCreada }: { personas: MiniPersona[]; admin: boolean; onClose: () => void; onCreada: (id: number) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pend, setPend] = useState(false);
  const enviar = async (fd: FormData) => {
    setPend(true);
    const r = await proponerRapidoAction(fd);
    setPend(false);
    if (!r.ok || !r.id) { setError(r.mensaje ?? "No se pudo guardar."); return; }
    onCreada(r.id);
  };
  return (
    <Hoja onClose={onClose} etiqueta="Proponer idea">
      {(cerrar) => (
        <form action={enviar} className="h-form">
          <div className="h-cab">
            <Crece name="title" className="h-titulo" placeholder="¿Cuál es la idea?" autoFocus required onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
            <button type="button" className="hoja-x" onClick={cerrar} aria-label="Cerrar">×</button>
            <div className="h-sub"><span>Contala como se la contarías a Tomás. Se evalúa y se responde acá.</span></div>
          </div>
          <div className="hoja-cuerpo h-cuerpo">
            {error && <div className="aviso rojo" style={{ margin: 0 }}>{error}</div>}
            <div className="h-campo"><div className="h-etq">Detalle</div><Crece name="description" className="h-area" placeholder="Por qué, para quién, qué viste…" /></div>
            {admin && <div className="h-campo"><div className="h-etq">La propuso</div><SelectPersona valor={null} personas={personas} vacio="Yo" name="submitted_by" /></div>}
          </div>
          <div className="h-pie">
            <button type="button" className="h-pie-btn" onClick={cerrar}>Cancelar</button>
            <button className="boton primario" style={{ marginLeft: "auto" }} disabled={pend}>{pend ? "Guardando…" : "Proponer"}</button>
          </div>
        </form>
      )}
    </Hoja>
  );
}

function VentanaArchivar({ idea, onClose, onListo }: { idea: IdeaCard; onClose: () => void; onListo: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pend, setPend] = useState(false);
  const enviar = async () => {
    setPend(true);
    const r = await moverIdeaAction(idea.id, "descartada", motivo);
    setPend(false);
    if (!r.ok) { setError(r.mensaje ?? "No se pudo archivar."); return; }
    onListo();
  };
  return createPortal(
    <div className="ventana-fondo" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ventana tarjeta" role="dialog" aria-modal="true">
        <div className="tarjeta-cab con-linea">
          <div><h3>Archivar idea</h3><p className="sub" style={{ margin: "4px 0 0" }}><b style={{ color: "var(--texto-2)" }}>{idea.title}</b> · {idea.submitted_name ?? "Quien la propuso"} va a ver el motivo.</p></div>
          <button type="button" className="cerrar" onClick={onClose} aria-label="Cerrar">×</button>
        </div>
        <div className="tarjeta-cuerpo pila">
          {error && <div className="aviso rojo" style={{ margin: 0 }}>{error}</div>}
          <label className="campo ancho">Motivo<textarea rows={3} autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: buena idea, pero primero hay que terminar el local nuevo" /></label>
          <div className="acciones">
            <button type="button" className="boton primario" disabled={pend || !motivo.trim()} onClick={enviar}>{pend ? "Archivando…" : "Archivar"}</button>
            <button type="button" className="boton" onClick={onClose}>Cancelar</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
