import { getSettings } from "../../../lib/settings";
import { listarPersonas } from "../../../lib/personas";
import { listarAreas } from "../../../lib/areas";
import { query } from "../../../lib/db";
import { Tarjeta } from "../ui";
import { Campo } from "../piezas";
import { saveSettingsAction, savePersonaAction, saveAreaAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function Config({ searchParams }: { searchParams: Promise<{ error?: string; guardado?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const personas = await listarPersonas();
  const areas = await listarAreas();
  const usoArea = await query<{ area_id: number; n: number }>(`SELECT area_id, count(*)::int AS n FROM projects WHERE area_id IS NOT NULL AND status <> 'archivado' GROUP BY area_id`);
  const uso = await query<{ id: number; proyectos: number; ideas: number }>(
    `SELECT p.id, (SELECT count(*) FROM projects x WHERE x.owner_id = p.id AND x.status IN ('activo','frenado','cola','en_medicion'))::int AS proyectos,
       (SELECT count(*) FROM ideas i WHERE i.submitted_by = p.id)::int AS ideas FROM people p`);
  const u = (id: number) => uso.find((x) => x.id === id);

  return (
    <>
      <div className="titulo"><h1>Configuración</h1></div>
      <p className="sub">Los cambios aplican al instante en todas las vistas.</p>
      {sp.error && <div className="aviso rojo">{sp.error}</div>}

      <div className="dos-col">
        <form action={saveSettingsAction} className="pila">
          <Tarjeta titulo="Límite de trabajo en curso" sub="Cuántos proyectos pueden estar activos o frenados a la vez. Los que están en medición no cuentan. Si se llega al límite, para activar uno hay que pausar otro." linea
            extra={sp.guardado ? <span className="chip chico verde">Guardado</span> : undefined}>
            <Campo etq="Máximo en curso"><input type="number" name="wip_limit" min={1} max={30} defaultValue={s.wip_limit} style={{ width: 120 }} /></Campo>
          </Tarjeta>
          <Tarjeta titulo="Estancamiento" sub="Días sin ninguna actualización (cambio, paso nuevo o entrada de bitácora) para marcar un proyecto en curso." linea>
            <ul className="tiempo" style={{ marginTop: 4 }}>
              <li><span className="p verde" /><div><div className="t">Normal</div><div className="d">Se tocó hace menos de {s.aging_warning_days} días.</div></div></li>
              <li><span className="p ambar" /><div className="fila-campos" style={{ marginTop: -6 }}><Campo etq="Advertencia desde" ayuda="días sin tocar"><input type="number" name="aging_warning_days" min={1} defaultValue={s.aging_warning_days} style={{ width: 120 }} /></Campo></div></li>
              <li><span className="p" /><div className="fila-campos" style={{ marginTop: -6 }}><Campo etq="Crítico desde" ayuda="días sin tocar"><input type="number" name="aging_critical_days" min={2} defaultValue={s.aging_critical_days} style={{ width: 120 }} /></Campo></div></li>
            </ul>
          </Tarjeta>
          <Tarjeta titulo="Ideas" sub="Una idea nueva sin respuesta por más de estos días se marca atrasada." linea>
            <Campo etq="Días para responder"><input type="number" name="idea_triage_days" min={1} defaultValue={s.idea_triage_days} style={{ width: 120 }} /></Campo>
          </Tarjeta>
          <div><button className="boton primario">Guardar configuración</button></div>
          <p className="sec">Zona horaria: {s.timezone}. Las fechas y los días se cuentan en esa hora.</p>
        </form>

        <div className="pila" id="personas">
          <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }}>Personas</span>} sub="Titulares, gente con la que se traba un proyecto y autores de ideas. No hace falta que usen el sistema." linea cuerpo={false}>
            {personas.map((p) => (
              <form key={p.id} action={savePersonaAction} className="persona">
                <input type="hidden" name="id" value={p.id} />
                <input name="name" defaultValue={p.name} required aria-label="Nombre" />
                <input name="role_label" defaultValue={p.role_label ?? ""} placeholder="Rol" aria-label="Rol" />
                <label className="interruptor" title="Activa"><input type="checkbox" name="active" defaultChecked={p.active} /></label>
                <button className="boton chico">Guardar</button>
                {(u(p.id)?.proyectos || u(p.id)?.ideas) ? <span className="sec persona-uso">{[u(p.id)!.proyectos && `${u(p.id)!.proyectos} proyectos abiertos`, u(p.id)!.ideas && `${u(p.id)!.ideas} ideas`].filter(Boolean).join(" · ")}</span> : null}
              </form>
            ))}
            <form action={savePersonaAction} className="persona nueva">
              <input name="name" required placeholder="Nombre" aria-label="Nombre" />
              <input name="role_label" placeholder="Rol" aria-label="Rol" />
              <input type="hidden" name="active" value="on" />
              <button className="boton chico primario">Agregar</button>
            </form>
            <p className="sec" style={{ padding: "0 18px 16px", margin: 0 }}>Las personas inactivas no aparecen para elegir, pero se mantienen en el historial.</p>
          </Tarjeta>

          <div id="areas" />
          <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }}>Áreas</span>} sub="Para agrupar proyectos. Es opcional en cada proyecto y se puede filtrar por área en Proyectos." linea cuerpo={false}>
            {areas.map((a) => {
              const n = usoArea.find((x) => x.area_id === a.id)?.n ?? 0;
              return (
                <form key={a.id} action={saveAreaAction} className="persona">
                  <input type="hidden" name="id" value={a.id} />
                  <input name="name" defaultValue={a.name} required aria-label="Nombre del área" />
                  <label className="interruptor" title="Activa"><input type="checkbox" name="active" defaultChecked={a.active} /></label>
                  <button className="boton chico">Guardar</button>
                  {n > 0 && <span className="sec persona-uso">{n} proyecto{n === 1 ? "" : "s"}</span>}
                </form>
              );
            })}
            <form action={saveAreaAction} className="persona nueva">
              <input name="name" required placeholder="Nueva área" aria-label="Nueva área" />
              <input type="hidden" name="active" value="on" />
              <button className="boton chico primario">Agregar</button>
            </form>
            <p className="sec" style={{ padding: "0 18px 16px", margin: 0 }}>Las áreas inactivas no aparecen para elegir, pero los proyectos que ya la tienen la conservan.</p>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
