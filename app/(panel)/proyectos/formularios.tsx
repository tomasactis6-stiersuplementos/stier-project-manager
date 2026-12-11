// Formularios de proyecto (server components con server actions: funcionan sin JavaScript)
import Link from "next/link";
import type { Proyecto } from "../../../lib/proyectos";
import type { Persona } from "../../../lib/personas";
import { accionLabel, FASES, FASE_LABEL, IMPACTOS, IMPACTO_LABEL, TIPOS_RESULTADO, TIPO_RESULTADO_LABEL, RESULTADOS, RESULTADO_LABEL, TIPOS_LOG, LOG_LABEL, type Estado } from "../../../lib/etiquetas";
import { Tarjeta } from "../ui";
import { Campo, SelectPersona } from "../piezas";
import { crearAction, editarAction, cambiarEstadoAction, actualizarAction } from "./actions";

function Opciones({ vals, labels, vacio }: { vals: readonly string[]; labels: Record<string, string | [string, string]>; vacio?: string }) {
  return <>{vacio !== undefined && <option value="">{vacio}</option>}{vals.map((v) => { const l = labels[v]; return <option key={v} value={v}>{Array.isArray(l) ? l[0] : l}</option>; })}</>;
}

/** Alta y edición de los datos generales */
export function FormProyecto({ p, personas, error }: { p?: Proyecto; personas: Persona[]; error?: string }) {
  return (
    <form action={p ? editarAction : crearAction} className="pila">
      {p && <input type="hidden" name="id" value={p.id} />}
      {error && <div className="aviso rojo">{error}</div>}
      <Tarjeta titulo="Qué es" linea>
        <div className="pila">
          <Campo etq="Nombre" ancho><input name="title" defaultValue={p?.title} required placeholder="Ej.: Recompra a 10 días del fin del suplemento" /></Campo>
          <Campo etq="Descripción" ayuda="Para qué sirve y qué incluye, en dos o tres líneas." ancho><textarea name="description" defaultValue={p?.description ?? ""} rows={3} /></Campo>
          <Campo etq="Definición de terminado" ayuda="Cuándo se considera entregado. Ej.: el bot manda el mensaje solo y se registra la venta." ancho><textarea name="definition_of_done" defaultValue={p?.definition_of_done ?? ""} rows={2} /></Campo>
          <div className="fila-campos">
            <Campo etq="Titular" ayuda="Uno solo. Hace falta para activarlo."><SelectPersona name="owner_id" personas={personas} valor={p?.owner_id} vacio="Sin titular todavía" /></Campo>
            <Campo etq="Impacto en plata"><select name="money_impact" defaultValue={p?.money_impact ?? "medio"}><Opciones vals={IMPACTOS} labels={IMPACTO_LABEL} /></select></Campo>
          </div>
        </div>
      </Tarjeta>
      <Tarjeta titulo="Resultado esperado" sub="Lo que se va a comparar al cerrar. La línea base conviene cargarla ahora: sin línea base no vas a poder comparar." linea>
        <div className="pila">
          <div className="fila-campos">
            <Campo etq="Tipo"><select name="result_type" defaultValue={p?.result_type ?? ""}><Opciones vals={TIPOS_RESULTADO} labels={TIPO_RESULTADO_LABEL} vacio="Elegí" /></select></Campo>
            <Campo etq="Métrica"><input name="metric" defaultValue={p?.metric ?? ""} placeholder="Ej.: recompras por mes" style={{ width: 260 }} /></Campo>
          </div>
          <div className="fila-campos">
            <Campo etq="Línea base" ayuda="Cómo está hoy"><input name="baseline" defaultValue={p?.baseline ?? ""} style={{ width: 160 }} /></Campo>
            <Campo etq="Objetivo"><input name="target" defaultValue={p?.target ?? ""} style={{ width: 160 }} /></Campo>
            <Campo etq="Fecha de revisión"><input type="date" name="review_date" defaultValue={p?.review_date ?? ""} /></Campo>
          </div>
        </div>
      </Tarjeta>
      {!p && (
        <Tarjeta titulo="Primer paso" sub="Opcional. Una acción concreta, no un objetivo." linea>
          <div className="fila-campos">
            <Campo etq="Próximo paso"><input name="next_step" placeholder="Ej.: pedirle a Valentín el presupuesto" style={{ width: 340 }} /></Campo>
            <Campo etq="Para cuándo"><input type="date" name="next_step_due" /></Campo>
          </div>
        </Tarjeta>
      )}
      <div className="acciones">
        <button className="boton primario">{p ? "Guardar cambios" : "Crear en la cola"}</button>
        <Link className="boton" href={p ? `/proyectos/${p.id}` : "/proyectos"}>Cancelar</Link>
      </div>
    </form>
  );
}

const SUB: Partial<Record<Estado, string>> = {
  activo: "Para activarlo tiene que tener un titular.",
  frenado: "Anotá qué lo traba y con quién, así queda a la vista para destrabarlo.",
  en_medicion: "Se entrega y queda en medición hasta la fecha de revisión. No ocupa lugar en el límite.",
  cerrado: "Registrá qué se logró contra lo que se esperaba.",
  pausado: "Libera un lugar en el límite. Lo podés retomar cuando quieras.",
  descartado: "Queda en el historial con su motivo.",
  cola: "Vuelve a esperar turno.",
};

/** Formulario de un cambio de estado con los datos que exige la regla */
export function FormTransicion({ p, to, personas, enCurso, limite, error }: { p: Proyecto; to: Estado; personas: Persona[]; enCurso: Proyecto[]; limite: number; error?: string }) {
  const sinLugar = to === "activo" && p.status !== "frenado" && enCurso.length >= limite;
  return (
    <Tarjeta titulo={`${accionLabel(p.status, to)} «${p.title}»`} sub={SUB[to]} linea className="transicion">
      <form action={cambiarEstadoAction} className="pila">
        <input type="hidden" name="id" value={p.id} />
        <input type="hidden" name="to" value={to} />
        {error && <div className="aviso rojo" style={{ margin: 0 }}>{error}</div>}

        {to === "activo" && (
          <>
            {sinLugar && (
              <div className="aviso ambar" style={{ margin: 0 }}>
                <b>Ya hay {enCurso.length} de {limite} en curso.</b> ¿Qué proyecto pausás para meter este?
                <div className="opciones">
                  {enCurso.map((e) => (
                    <label key={e.id} className="opcion"><input type="radio" name="pausar_id" value={e.id} required />
                      <span><b>{e.title}</b><span className="sec">{e.owner_name ?? "Sin titular"} · {e.status === "frenado" ? "frenado" : `${e.dias_en_curso ?? 0} días en curso`}</span></span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="fila-campos">
              <Campo etq="Titular"><SelectPersona name="owner_id" personas={personas} valor={p.owner_id} requerido /></Campo>
              <Campo etq="Línea base" ayuda={p.baseline ? "Cómo está hoy" : <span style={{ color: "var(--ambar)" }}>Sin línea base no vas a poder comparar.</span>}><input name="baseline" defaultValue={p.baseline ?? ""} style={{ width: 200 }} /></Campo>
            </div>
          </>
        )}
        {to === "frenado" && (
          <div className="fila-campos">
            <Campo etq="Qué lo frena" ancho><input name="blocker" defaultValue={p.blocker ?? ""} required placeholder="Ej.: falta que Correo habilite la cuenta" /></Campo>
            <Campo etq="Con quién está trabado"><SelectPersona name="blocker_with" personas={personas} valor={p.blocker_with} requerido /></Campo>
          </div>
        )}
        {to === "en_medicion" && (
          <>
            <div className="fila-campos">
              <Campo etq="Tipo"><select name="result_type" defaultValue={p.result_type ?? ""} required><Opciones vals={TIPOS_RESULTADO} labels={TIPO_RESULTADO_LABEL} vacio="Elegí" /></select></Campo>
              <Campo etq="Métrica"><input name="metric" defaultValue={p.metric ?? ""} required style={{ width: 260 }} /></Campo>
            </div>
            <div className="fila-campos">
              <Campo etq="Línea base" ayuda={!p.baseline ? <span style={{ color: "var(--ambar)" }}>Sin línea base no vas a poder comparar.</span> : undefined}><input name="baseline" defaultValue={p.baseline ?? ""} style={{ width: 160 }} /></Campo>
              <Campo etq="Objetivo"><input name="target" defaultValue={p.target ?? ""} required style={{ width: 160 }} /></Campo>
              <Campo etq="Fecha de revisión"><input type="date" name="review_date" defaultValue={p.review_date ?? ""} required /></Campo>
            </div>
          </>
        )}
        {to === "cerrado" && (
          <>
            <div className="sec" style={{ marginTop: 0 }}>Se esperaba: <b style={{ color: "var(--texto-2)" }}>{p.metric ?? "—"}</b> de {p.baseline ?? "sin dato"} a {p.target ?? "—"}.</div>
            <div className="fila-campos">
              <Campo etq="Resultado real"><input name="actual_result" defaultValue={p.actual_result ?? ""} style={{ width: 200 }} /></Campo>
              <Campo etq="¿Cumplió?"><select name="result_outcome" defaultValue={p.result_outcome ?? ""} required><Opciones vals={RESULTADOS} labels={RESULTADO_LABEL} vacio="Elegí" /></select></Campo>
            </div>
            <Campo etq="Nota" ayuda="Obligatoria si no se pudo medir." ancho><textarea name="outcome_note" defaultValue={p.outcome_note ?? ""} rows={2} /></Campo>
          </>
        )}
        {(to === "pausado" || to === "descartado" || to === "cola") && (
          <Campo etq="Motivo" ayuda="Opcional, queda en la bitácora." ancho><input name="nota" placeholder={to === "descartado" ? "Ej.: no lo vamos a necesitar con la web nueva" : ""} /></Campo>
        )}
        <div className="acciones">
          <button className="boton primario">{accionLabel(p.status, to)}</button>
          <Link className="boton" href={`/proyectos/${p.id}`}>Cancelar</Link>
        </div>
      </form>
    </Tarjeta>
  );
}

/** Tarjeta "Actualizar": todo en un solo formulario y un solo guardado */
export function FormActualizar({ p, personas, guardado, error }: { p: Proyecto; personas: Persona[]; guardado?: boolean; error?: string }) {
  const curso = p.status === "activo" || p.status === "frenado";
  return (
    <Tarjeta titulo={<span style={{ fontSize: 20, fontWeight: 700 }} id="actualizar">Actualizar</span>} linea
      extra={guardado ? <span className="chip chico verde">Guardado</span> : undefined}>
      <form action={actualizarAction} className="pila actualizar">
        <input type="hidden" name="id" value={p.id} />
        {error && <div className="aviso rojo" style={{ margin: 0 }}>{error}</div>}
        <Campo etq="Próximo paso" ancho><input name="next_step" defaultValue={p.next_step ?? ""} placeholder="Una acción concreta" /></Campo>
        <div className="fila-campos">
          <Campo etq="Para cuándo"><input type="date" name="next_step_due" defaultValue={p.next_step_due ?? ""} /></Campo>
          {curso && <Campo etq="Fase"><select name="phase" defaultValue={p.phase ?? "definiendo"}><Opciones vals={FASES} labels={FASE_LABEL} /></select></Campo>}
        </div>
        {curso && (
          <div className="freno">
            <Campo etq="Freno" ayuda={p.status === "frenado" ? "Borralo cuando se destrabe y vuelve a activo." : "Si lo completás, pasa a frenado."} ancho>
              <input name="blocker" defaultValue={p.blocker ?? ""} placeholder="Nada lo frena" />
            </Campo>
            <Campo etq="Con quién" ancho><SelectPersona name="blocker_with" personas={personas} valor={p.blocker_with} vacio="—" /></Campo>
          </div>
        )}
        <div className="bitacora">
          <div className="fila-campos">
            <Campo etq="Bitácora"><select name="log_type" defaultValue="avance"><Opciones vals={TIPOS_LOG.filter((t) => t !== "decision")} labels={LOG_LABEL} /></select></Campo>
            <Campo etq="A quién perseguiste"><SelectPersona name="contacted_person_id" personas={personas} vacio="Nadie (no es empuje)" /></Campo>
          </div>
          <textarea name="log_body" rows={2} placeholder="Qué pasó. Si es un empuje: qué te respondió." />
        </div>
        <button className="boton primario" style={{ width: "100%" }}>Guardar</button>
      </form>
    </Tarjeta>
  );
}
