import Link from "next/link";
import { notFound } from "next/navigation";
import { obtenerProyecto, logsDe, listarProyectos } from "../../../../lib/proyectos";
import { listarPersonas } from "../../../../lib/personas";
import { getSettings } from "../../../../lib/settings";
import { rolActual } from "../../../../lib/sesion";
import { puede } from "../../../../lib/permisos";
import { TRANSICIONES } from "../../../../lib/reglas";
import { fmtLocal } from "../../../../lib/time";
import { ESTADOS, accionLabel, FASE_LABEL, LOG_LABEL, TIPO_RESULTADO_LABEL, lbl, type Estado } from "../../../../lib/etiquetas";
import { Tarjeta, Resultado, Chip, Vacio, hace, fechaCorta } from "../../ui";
import { ChipEstado, ChipResultado, Impacto, Salud } from "../../piezas";
import { FormTransicion, FormActualizar, FormProyecto } from "../formularios";

export const dynamic = "force-dynamic";

const PUNTO: Record<string, string> = { avance: "verde", empuje: "", freno: "ambar", decision: "gris", nota: "gris" };

export default async function Detalle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ accion?: string; error?: string; aviso?: string; guardado?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^\d+$/.test(id)) notFound();
  const p = await obtenerProyecto(Number(id));
  if (!p) notFound();
  const [s, logs, personas, rol, todos] = await Promise.all([getSettings(), logsDe(p.id), listarPersonas(), rolActual(), listarProyectos()]);
  const tz = s.timezone;
  const admin = puede(rol, "editar_proyecto");
  const enCurso = todos.filter((x) => (x.status === "activo" || x.status === "frenado") && x.id !== p.id);
  const accion = admin && sp.accion && (ESTADOS.includes(sp.accion as Estado) ? TRANSICIONES[p.status].includes(sp.accion as Estado) : sp.accion === "editar") ? sp.accion : null;
  const curso = p.status === "activo" || p.status === "frenado";
  const errorAccion = accion ? sp.error : undefined;

  if (accion === "editar") {
    return (
      <>
        <Link href={`/proyectos/${p.id}`} className="volver">← {p.title}</Link>
        <div className="titulo"><h1>Editar proyecto</h1></div>
        <div style={{ maxWidth: 760 }}><FormProyecto p={p} personas={personas} error={sp.error} /></div>
      </>
    );
  }

  return (
    <>
      <Link href="/proyectos" className="volver">← Proyectos</Link>
      <div className="titulo">
        <h1 style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {p.title}
          <ChipEstado s={p.status} chico={false} />
          {curso && p.phase && <Chip t={lbl(FASE_LABEL, p.phase)} chico={false} />}
        </h1>
        {admin && (
          <div className="acciones">
            {TRANSICIONES[p.status].map((to) => (
              <Link key={to} href={`/proyectos/${p.id}?accion=${to}`} className={`boton${accion === to ? " primario" : ""}`} scroll={false}>{accionLabel(p.status, to)}</Link>
            ))}
            <Link href={`/proyectos/${p.id}?accion=editar`} className="boton">Editar</Link>
          </div>
        )}
      </div>
      {p.description && <p className="sub">{p.description}</p>}

      {sp.aviso && <div className="aviso ambar">{sp.aviso}</div>}
      {!accion && sp.error && <div className="aviso rojo">{sp.error}</div>}
      {p.status === "frenado" && <div className="aviso rojo"><b>Frenado{p.blocker_with_name ? ` con ${p.blocker_with_name}` : ""}:</b> {p.blocker}. Última novedad {hace(p.dias_sin_tocar)}.</div>}
      {curso && p.status !== "frenado" && p.nivel === "critico" && <div className="aviso rojo"><b>Sin tocar {p.dias_sin_tocar} días.</b> Registrá un avance o un empuje para que no se enfríe.</div>}
      {curso && p.vencido && <div className="aviso rojo"><b>El próximo paso venció el {fechaCorta(p.next_step_due)}.</b> Actualizalo con una fecha nueva o registrá por qué se demoró.</div>}
      {curso && !p.baseline && <div className="aviso ambar"><b>Falta la línea base.</b> Sin línea base no vas a poder comparar el resultado. {admin && <Link href={`/proyectos/${p.id}?accion=editar`}>Cargarla</Link>}</div>}

      {accion && <div style={{ marginBottom: 16 }}><FormTransicion p={p} to={accion as Estado} personas={personas} enCurso={enCurso} limite={s.wip_limit} error={errorAccion} /></div>}

      <div className="dos-col">
        <div className="pila">
          <Tarjeta titulo="Historial" sub={`${logs.filter((l) => l.type === "empuje").length} empujes registrados`} linea>
            {logs.length === 0 ? <Vacio icono="proyecto" titulo="Sin movimientos">Cada actualización, empuje o cambio de estado va a quedar acá.</Vacio> : (
              <ul className="tiempo">
                {logs.map((l) => (
                  <li key={l.id}>
                    <span className={`p chico ${PUNTO[l.type] ?? "gris"}`} />
                    <div>
                      <div className="t" style={{ fontWeight: 500 }}>
                        {lbl(LOG_LABEL, l.type)}{l.contacted_name ? ` a ${l.contacted_name}` : ""}
                        <span style={{ color: "var(--texto-4)", fontWeight: 400, marginLeft: 8 }}>{fmtLocal(l.created_at, tz)}</span>
                      </div>
                      <div className="d">{l.body}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
          <Tarjeta titulo="Resultado" sub={p.metric ? `${lbl(TIPO_RESULTADO_LABEL, p.result_type, "Sin tipo")} · ${p.metric}${p.review_date ? ` · se revisa el ${fechaCorta(p.review_date)}` : ""}` : "Todavía no se definió qué se va a medir."} linea>
            <Resultado base={p.baseline} objetivo={p.target} real={p.actual_result} chip={p.result_outcome ? <ChipResultado r={p.result_outcome} /> : undefined} />
            {p.outcome_note && <p className="sec" style={{ marginBottom: 0 }}>{p.outcome_note}</p>}
          </Tarjeta>
        </div>

        <div className="pila">
          {admin && p.status !== "cerrado" && p.status !== "descartado" && (
            <FormActualizar p={p} personas={personas} guardado={sp.guardado === "1"} />
          )}
          <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }}>Datos</span>} linea>
            <dl className="datos">
              <dt>Titular</dt><dd>{p.owner_name ?? <span style={{ color: "var(--ambar)" }}>Sin titular</span>}</dd>
              {curso && <><dt>Estado</dt><dd><Salud p={p} /></dd></>}
              <dt>Próximo paso</dt><dd>{p.next_step ?? "—"}{p.next_step_due && <div className={`sec${p.vencido ? " vencida" : ""}`}>para el {fechaCorta(p.next_step_due)}</div>}</dd>
              <dt>Impacto</dt><dd><Impacto v={p.money_impact} /></dd>
              <dt>Terminado es</dt><dd>{p.definition_of_done ?? "—"}</dd>
              {p.idea_id && <><dt>Idea de origen</dt><dd><Link href={`/ideas/${p.idea_id}`} style={{ textDecoration: "underline", textUnderlineOffset: 2 }}>{p.idea_title}</Link></dd></>}
              <dt>Creado</dt><dd>{fmtLocal(p.created_at, tz)}</dd>
              {p.started_at && <><dt>Arrancó</dt><dd>{fmtLocal(p.started_at, tz)}{p.dias_en_curso !== null && <span className="tenue"> · {p.dias_en_curso} días {p.delivered_at ? "hasta entregar" : "en curso"}</span>}</dd></>}
              {p.delivered_at && <><dt>Entregado</dt><dd>{fmtLocal(p.delivered_at, tz)}</dd></>}
              {p.closed_at && <><dt>Cerrado</dt><dd>{fmtLocal(p.closed_at, tz)}</dd></>}
              <dt>Última novedad</dt><dd>{hace(p.dias_sin_tocar)}</dd>
            </dl>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
