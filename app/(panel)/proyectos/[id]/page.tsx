import Link from "next/link";
import { notFound } from "next/navigation";
import { obtenerProyecto, logsDe } from "../../../../lib/proyectos";
import { listarPersonas } from "../../../../lib/personas";
import { listarAreas } from "../../../../lib/areas";
import { getSettings } from "../../../../lib/settings";
import { rolActual } from "../../../../lib/sesion";
import { puede } from "../../../../lib/permisos";
import { fmtLocal } from "../../../../lib/time";
import { ESTADOS, LOG_LABEL, lbl } from "../../../../lib/etiquetas";
import { Tarjeta, Chip, Vacio, hace, fechaCorta } from "../../ui";
import { ChipEstado, Impacto, Salud } from "../../piezas";
import { FormProyecto } from "../formularios";
import { BotonMover, FormActualizar } from "../ventanas";
import { mini, miniPersonas } from "../mini";

export const dynamic = "force-dynamic";

const PUNTO: Record<string, string> = { avance: "verde", empuje: "", freno: "ambar", decision: "gris", nota: "gris" };
/** El paso "natural" siguiente se muestra como botón principal */
const SIGUIENTE: Record<string, string> = { cola: "en_curso", en_curso: "hecho", en_medicion: "hecho", hecho: "", archivado: "cola" };

export default async function Detalle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ accion?: string; error?: string; aviso?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^\d+$/.test(id)) notFound();
  const p = await obtenerProyecto(Number(id));
  if (!p) notFound();
  const [s, logs, personas, rol, areas] = await Promise.all([getSettings(), logsDe(p.id), listarPersonas(), rolActual(), listarAreas()]);
  const tz = s.timezone;
  const admin = puede(rol, "editar_proyecto");
  const curso = p.status === "en_curso";
  const mp = miniPersonas(personas);
  const m = mini(p);

  if (admin && sp.accion === "editar") {
    return (
      <>
        <Link href={`/proyectos/${p.id}`} className="volver">← {p.title}</Link>
        <div className="titulo"><h1>Editar proyecto</h1></div>
        <div style={{ maxWidth: 760 }}><FormProyecto p={p} personas={personas} areas={areas} error={sp.error} /></div>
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
          {p.area_name && <Chip t={p.area_name} c="area" chico={false} />}
          {p.inactivo && <Chip t={`Sin movimiento · ${p.dias_sin_tocar} días`} c={p.nivel === "critico" ? "rojo" : "ambar"} chico={false} />}
        </h1>
        {admin && (
          <div className="acciones">
            {ESTADOS.filter((e) => e !== p.status).sort((a, b) => (a === SIGUIENTE[p.status] ? -1 : b === SIGUIENTE[p.status] ? 1 : 0)).map((to) => (
              <BotonMover key={to} p={m} to={to} personas={mp} primario={to === SIGUIENTE[p.status]} />
            ))}
            <Link href={`/proyectos/${p.id}?accion=editar`} className="boton">Editar</Link>
          </div>
        )}
      </div>
      {p.description && <p className="sub">{p.description}</p>}

      {sp.aviso && <div className="aviso ambar">{sp.aviso}</div>}
      {sp.error && <div className="aviso rojo">{sp.error}</div>}
      {p.inactivo && <div className={`aviso ${p.nivel === "critico" ? "rojo" : "ambar"}`}><b>{p.dias_sin_tocar} días sin movimiento.</b> Revisalo: registrá qué pasó en Actualizar o poné una fecha al próximo paso y vuelve a en curso.</div>}
      {p.fuera_de_fecha && <div className="aviso rojo"><b>Se pasó la fecha del proyecto ({fechaCorta(p.due_date)}).</b> Si cambió el plazo, actualizala en Editar.</div>}
      {curso && p.vencido && <div className="aviso rojo"><b>El próximo paso venció el {fechaCorta(p.next_step_due)}.</b> Poné una fecha nueva o anotá por qué se demoró.</div>}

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
                        {l.type === "freno" ? "Traba" : lbl(LOG_LABEL, l.type)}{l.type === "empuje" && l.contacted_name ? ` a ${l.contacted_name}` : ""}
                        <span style={{ color: "var(--texto-4)", fontWeight: 400, marginLeft: 8 }}>{fmtLocal(l.created_at, tz)}</span>
                      </div>
                      <div className="d">{l.body}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
          <Tarjeta titulo="Resultado" sub="Lo que se espera y cómo anda. Los números de cada proyecto se siguen en su propio panel." linea>
            <dl className="datos">
              <dt>Resultado esperado</dt><dd>{p.expected_result ?? <span className="tenue">Sin definir. Se carga en Editar.</span>}</dd>
              {(p.status === "en_medicion" || p.status === "hecho") && <><dt>Primera lectura</dt><dd>{p.actual_result ?? <span className="tenue">{p.status === "en_medicion" ? `En rodaje${p.review_date ? ` hasta el ${fechaCorta(p.review_date)}` : ""}` : "Sin cargar"}</span>}</dd></>}
              {p.metrics_url && <><dt>Panel de métricas</dt><dd><a href={p.metrics_url} target="_blank" rel="noreferrer" className="enlace">Abrir ↗</a></dd></>}
            </dl>
          </Tarjeta>
        </div>

        <div className="pila">
          {admin && p.status !== "archivado" && (
            <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }} id="actualizar">Actualizar</span>} linea>
              <FormActualizar p={m} personas={mp} />
            </Tarjeta>
          )}
          <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }}>Datos</span>} linea>
            <dl className="datos">
              <dt>Titular</dt><dd>{p.owner_name ?? <span style={{ color: "var(--ambar)" }}>Sin titular</span>}</dd>
              {curso && <><dt>Estado</dt><dd><Salud p={p} /></dd></>}
              <dt>Fecha del proyecto</dt><dd className={p.fuera_de_fecha ? "vencida" : ""}>{p.due_date ? fechaCorta(p.due_date) : <span className="tenue">Sin fecha</span>}</dd>
              <dt>Próximo paso</dt><dd>{p.next_step ?? "—"}{(p.next_step_owner_name || p.next_step_due) && <div className={`sec${p.vencido ? " vencida" : ""}`}>{[p.next_step_owner_name && `lo hace ${p.next_step_owner_name}`, p.next_step_due && `para el ${fechaCorta(p.next_step_due)}`].filter(Boolean).join(" · ")}</div>}</dd>
              <dt>Área</dt><dd>{p.area_name ?? <span className="tenue">Sin área</span>}</dd>
              <dt>Impacto</dt><dd><Impacto v={p.money_impact} /></dd>
              {p.idea_id && <><dt>Idea de origen</dt><dd><Link href={`/ideas/${p.idea_id}`} style={{ textDecoration: "underline", textUnderlineOffset: 2 }}>{p.idea_title}</Link></dd></>}
              <dt>Creado</dt><dd>{fmtLocal(p.created_at, tz)}</dd>
              {p.started_at && <><dt>Arrancó</dt><dd>{fmtLocal(p.started_at, tz)}{p.dias_en_curso !== null && <span className="tenue"> · {p.dias_en_curso} días {p.delivered_at ? "hasta entregar" : "en curso"}</span>}</dd></>}
              {p.closed_at && p.status === "hecho" && <><dt>Terminado</dt><dd>{fmtLocal(p.closed_at, tz)}</dd></>}
              <dt>Última novedad</dt><dd>{hace(p.dias_sin_tocar)}</dd>
            </dl>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
