import Link from "next/link";
import { notFound } from "next/navigation";
import { obtenerIdea, comentariosDe } from "../../../../lib/ideas";
import { listarPersonas } from "../../../../lib/personas";
import { getSettings } from "../../../../lib/settings";
import { rolActual, quienActual } from "../../../../lib/sesion";
import { puede } from "../../../../lib/permisos";
import { fmtLocal } from "../../../../lib/time";
import { ESTADOS_IDEA, IDEA_LABEL, IMPACTOS, IMPACTO_LABEL } from "../../../../lib/etiquetas";
import { Tarjeta, Chip, hace } from "../../ui";
import { ChipIdea, ChipEstado, Impacto, Campo, SelectPersona } from "../../piezas";
import { comentarAction, triarAction, convertirAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function DetalleIdea({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; guardado?: string; creada?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^\d+$/.test(id)) notFound();
  const i = await obtenerIdea(Number(id));
  if (!i) notFound();
  const [s, comentarios, personas, rol, quien] = await Promise.all([getSettings(), comentariosDe(i.id), listarPersonas(true), rolActual(), quienActual()]);
  const admin = puede(rol, "triar_idea");
  const tz = s.timezone;
  // Estados que se eligen a mano en el triaje: en cola y en desarrollo los pone el proyecto
  const manuales = ESTADOS_IDEA.filter((k) => !["en_cola", "en_desarrollo"].includes(k) || k === i.status);

  return (
    <>
      <Link href="/ideas" className="volver">← Ideas</Link>
      <div className="titulo">
        <h1 style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {i.title}
          {i.atrasada ? <Chip t={`Sin respuesta hace ${i.dias} días`} c="ambar" chico={false} /> : <span className={`chip ${IDEA_LABEL[i.status][1]}`}>{IDEA_LABEL[i.status][0]}</span>}
        </h1>
        {i.project_id && <Link className="boton" href={`/proyectos/${i.project_id}`}>Ver el proyecto</Link>}
      </div>

      {sp.creada && <div className="aviso ambar"><b>¡Listo, quedó cargada!</b> Tomás la va a evaluar y la respuesta aparece acá.</div>}
      {sp.error && <div className="aviso rojo">{sp.error}</div>}
      {(i.status === "descartada" || i.status === "pausada") && i.decision_note && (
        <div className="aviso ambar"><b>{i.status === "descartada" ? "Se descartó" : "Quedó pausada"}:</b> {i.decision_note}</div>
      )}

      <div className="dos-col">
        <div className="pila">
          <Tarjeta titulo="La idea" linea>
            <p style={{ margin: 0, color: i.description ? "var(--texto-2)" : "var(--texto-4)", whiteSpace: "pre-wrap" }}>{i.description || "Sin detalle."}</p>
          </Tarjeta>
          <Tarjeta titulo="Comentarios" sub={comentarios.length ? undefined : "Sumá contexto, datos o dudas. Lo ve todo el equipo."} linea>
            {comentarios.length > 0 && (
              <ul className="tiempo" style={{ marginBottom: 8 }}>
                {comentarios.map((c) => (
                  <li key={c.id}>
                    <span className="p chico gris" />
                    <div>
                      <div className="t" style={{ fontWeight: 500 }}>{c.person_name ?? "Alguien"}<span style={{ color: "var(--texto-4)", fontWeight: 400, marginLeft: 8 }}>{fmtLocal(c.created_at, tz)}</span></div>
                      <div className="d" style={{ whiteSpace: "pre-wrap" }}>{c.body}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <form action={comentarAction} className="pila" id="comentar">
              <input type="hidden" name="idea_id" value={i.id} />
              <textarea name="body" rows={2} required placeholder="Escribí un comentario" style={{ width: "100%" }} />
              <div className="acciones">
                {admin && <SelectPersona name="person_id" personas={personas} valor={quien} vacio="Como yo" />}
                <button className="boton">Comentar</button>
              </div>
            </form>
          </Tarjeta>
        </div>

        <div className="pila">
          {admin && (
            <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }}>Triaje</span>} linea extra={sp.guardado ? <span className="chip chico verde">Guardado</span> : undefined}>
              <form action={triarAction} className="pila">
                <input type="hidden" name="id" value={i.id} />
                <div className="fila-campos">
                  <Campo etq="Estado"><select name="status" defaultValue={i.status}>{manuales.map((k) => <option key={k} value={k}>{IDEA_LABEL[k][0]}</option>)}</select></Campo>
                  <Campo etq="Impacto estimado"><select name="estimated_money_impact" defaultValue={i.estimated_money_impact ?? ""}><option value="">Sin estimar</option>{IMPACTOS.map((k) => <option key={k} value={k}>{IMPACTO_LABEL[k]}</option>)}</select></Campo>
                </div>
                <Campo etq="Nota de decisión" ayuda="Obligatoria si la descartás o la pausás. La ve quien la propuso." ancho><textarea name="decision_note" defaultValue={i.decision_note ?? ""} rows={2} /></Campo>
                <button className="boton primario" style={{ width: "100%" }}>Guardar decisión</button>
              </form>
              {!i.project_id && (
                <form action={convertirAction} className="convertir">
                  <input type="hidden" name="id" value={i.id} />
                  <div style={{ fontWeight: 600 }}>Convertir en proyecto</div>
                  <div className="sec" style={{ marginBottom: 10 }}>Se crea en la cola, vinculado a esta idea.</div>
                  <div className="acciones">
                    <SelectPersona name="owner_id" personas={personas} vacio="Titular (opcional)" />
                    <button className="boton">Convertir</button>
                  </div>
                </form>
              )}
            </Tarjeta>
          )}
          <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }}>Datos</span>} linea>
            <dl className="datos">
              <dt>La propuso</dt><dd>{i.submitted_name ?? "—"}</dd>
              <dt>Cuándo</dt><dd>{fmtLocal(i.created_at, tz)} <span className="tenue">· {hace(i.dias)}</span></dd>
              <dt>Estado</dt><dd><ChipIdea s={i.status} /></dd>
              <dt>Impacto</dt><dd><Impacto v={i.estimated_money_impact} /></dd>
              {i.triaged_at && <><dt>Se decidió</dt><dd>{fmtLocal(i.triaged_at, tz)}</dd></>}
              {i.project_id && <><dt>Proyecto</dt><dd><Link href={`/proyectos/${i.project_id}`} style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>{i.project_title} {i.project_status && <ChipEstado s={i.project_status as any} />}</Link></dd></>}
            </dl>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
