import { getSettings } from "../../../lib/settings";
import { listarPersonas } from "../../../lib/personas";
import { listarAreas } from "../../../lib/areas";
import { query } from "../../../lib/db";
import { correoConfigurado } from "../../../lib/correo";
import { linkResumen, ultimoEnvio } from "../../../lib/envios";
import { fmtLocal } from "../../../lib/time";
import { saveSettingsAction, savePersonaAction, saveAreaAction, saveEnviosAction } from "./actions";
import { CopiarLink, Probar } from "./envios";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

export default async function Config({ searchParams }: { searchParams: Promise<{ error?: string; guardado?: string }> }) {
  const sp = await searchParams;
  const h = await headers();
  const [s, personas, areas, usoArea, uso, envR, envA] = await Promise.all([
    getSettings(), listarPersonas(), listarAreas(),
    query<{ area_id: number; n: number }>(`SELECT area_id, count(*)::int AS n FROM projects WHERE area_id IS NOT NULL AND status <> 'archivado' GROUP BY area_id`),
    query<{ id: number; proyectos: number; ideas: number }>(
      `SELECT p.id, (SELECT count(*) FROM projects x WHERE x.owner_id = p.id AND x.status IN ('cola','en_curso','en_medicion'))::int AS proyectos,
         (SELECT count(*) FROM ideas i WHERE i.submitted_by = p.id)::int AS ideas FROM people p`),
    ultimoEnvio("resumen"), ultimoEnvio("avisos"),
  ]);
  const link = await linkResumen(`${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`);
  const u = (id: number) => uso.find((x) => x.id === id);
  const conMail = correoConfigurado();
  const ultimo = (e: typeof envR) => e ? <span className={e.ok ? "" : "rojo"}>Último: {fmtLocal(new Date(e.cuando), s.timezone)} · {e.ok ? (e.motivo ?? "enviado") : e.motivo}</span> : <span>Todavía no se mandó ninguno.</span>;

  return (
    <div className="config">
      <header className="c-cab">
        <h1>Configuración</h1>
        <p>Los cambios se aplican al instante en todas las pantallas.</p>
      </header>
      {sp.error && <div className="aviso rojo">{sp.error}</div>}

      <section className="r-sec c-sec" id="envios">
        <div className="r-sec-cab"><h2>Resumen para Seba</h2>{sp.guardado === "envios" && <span className="chip chico verde">Guardado</span>}</div>
        <p className="c-texto">Link de solo lectura con el resumen de la semana. Se puede abrir sin contraseña: mandalo por WhatsApp o dejalo guardado.</p>
        <CopiarLink link={link} />

        <form action={saveEnviosAction} className="c-envios">
          <div className="c-envio">
            <div className="c-envio-cab"><b>Mail del viernes</b><span>Viernes 18:00 · el titular de la semana, los números y lo que se hizo</span></div>
            <input name="resumen_para" defaultValue={s.resumen_para} placeholder="mail@ejemplo.com, otro@ejemplo.com" aria-label="Destinatarios del resumen" />
            <div className="c-envio-pie">{ultimo(envR)}<Probar tipo="resumen" texto="Mandar ahora" /></div>
          </div>
          <div className="c-envio">
            <div className="c-envio-cab"><b>Avisos de la mañana</b><span>Lunes a viernes 9:00 · lo vencido o que vence hoy y lo trabado (si no hay nada, no se manda)</span></div>
            <input name="avisos_para" defaultValue={s.avisos_para} placeholder="tu mail" aria-label="Destinatarios de los avisos" />
            <div className="c-envio-pie">{ultimo(envA)}<Probar tipo="avisos" texto="Mandar ahora" /></div>
          </div>
          <div><button className="boton primario">Guardar destinatarios</button></div>
        </form>
        {!conMail && (
          <div className="aviso ambar" style={{ margin: "14px 0 0" }}>
            <b>Falta conectar el envío de mails.</b> Hace falta una clave de Resend (gratis hasta 3.000 mails por mes) cargada en Vercel como <code>RESEND_API_KEY</code>. Mientras tanto, el link de arriba funciona igual.
          </div>
        )}
      </section>

      <form action={saveSettingsAction} className="r-sec c-sec">
        <div className="r-sec-cab"><h2>Reglas</h2>{sp.guardado === "1" && <span className="chip chico verde">Guardado</span>}</div>
        <div className="c-reglas">
          <label className="c-regla"><b>Máximo en curso</b><span>Proyectos a la vez. Rodaje no cuenta.</span><input type="number" name="wip_limit" min={1} max={30} defaultValue={s.wip_limit} /></label>
          <label className="c-regla"><b>Sin movimiento desde</b><span>Días sin progreso real (pasos, avances, cambios de estado).</span><input type="number" name="aging_warning_days" min={1} defaultValue={s.aging_warning_days} /></label>
          <label className="c-regla"><b>En rojo desde</b><span>Días sin progreso para marcarlo crítico.</span><input type="number" name="aging_critical_days" min={2} defaultValue={s.aging_critical_days} /></label>
          <label className="c-regla"><b>Ideas sin respuesta</b><span>Días que puede esperar una idea nueva.</span><input type="number" name="idea_triage_days" min={1} defaultValue={s.idea_triage_days} /></label>
        </div>
        <div className="c-pie"><button className="boton primario">Guardar reglas</button><span className="sec">Zona horaria: Argentina.</span></div>
      </form>

      <div className="c-dos">
        <section className="r-sec c-sec" id="personas">
          <div className="r-sec-cab"><h2>Personas</h2></div>
          <p className="c-texto">Titulares, responsables de pasos y autores de ideas. No hace falta que usen el sistema.</p>
          <div className="c-lista">
            {personas.map((p) => (
              <form key={p.id} action={savePersonaAction} className="c-item">
                <input type="hidden" name="id" value={p.id} />
                <b className="elegir-av">{p.name.charAt(0)}</b>
                <input name="name" defaultValue={p.name} required aria-label="Nombre" className="c-nombre" />
                <input name="role_label" defaultValue={p.role_label ?? ""} placeholder="Rol" aria-label="Rol" className="c-rol" />
                <label className="interruptor" title="Activa"><input type="checkbox" name="active" defaultChecked={p.active} /></label>
                <button className="c-guardar">Guardar</button>
                {(u(p.id)?.proyectos || u(p.id)?.ideas) ? <span className="c-uso">{[u(p.id)!.proyectos && `${u(p.id)!.proyectos} ${u(p.id)!.proyectos === 1 ? "proyecto" : "proyectos"}`, u(p.id)!.ideas && `${u(p.id)!.ideas} ${u(p.id)!.ideas === 1 ? "idea" : "ideas"}`].filter(Boolean).join(" · ")}</span> : null}
              </form>
            ))}
            <form action={savePersonaAction} className="c-item nuevo">
              <b className="elegir-av vacio">+</b>
              <input name="name" required placeholder="Nombre" aria-label="Nombre" className="c-nombre" />
              <input name="role_label" placeholder="Rol" aria-label="Rol" className="c-rol" />
              <input type="hidden" name="active" value="on" />
              <button className="c-guardar visible">Agregar</button>
            </form>
          </div>
        </section>

        <section className="r-sec c-sec" id="areas">
          <div className="r-sec-cab"><h2>Áreas</h2></div>
          <p className="c-texto">Para agrupar proyectos. Las inactivas no se ofrecen, pero los proyectos la conservan.</p>
          <div className="c-lista">
            {areas.map((a) => {
              const n = usoArea.find((x) => x.area_id === a.id)?.n ?? 0;
              return (
                <form key={a.id} action={saveAreaAction} className="c-item">
                  <input type="hidden" name="id" value={a.id} />
                  <input name="name" defaultValue={a.name} required aria-label="Nombre del área" className="c-nombre" />
                  <label className="interruptor" title="Activa"><input type="checkbox" name="active" defaultChecked={a.active} /></label>
                  <button className="c-guardar">Guardar</button>
                  {n > 0 && <span className="c-uso">{n} proyecto{n === 1 ? "" : "s"}</span>}
                </form>
              );
            })}
            <form action={saveAreaAction} className="c-item nuevo">
              <input name="name" required placeholder="Nueva área" aria-label="Nueva área" className="c-nombre" />
              <input type="hidden" name="active" value="on" />
              <button className="c-guardar visible">Agregar</button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
