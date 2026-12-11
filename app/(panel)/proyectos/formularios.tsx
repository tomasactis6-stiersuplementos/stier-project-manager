// Alta y edición de proyecto (server component con server action: funciona sin JavaScript)
import Link from "next/link";
import type { Proyecto } from "../../../lib/proyectos";
import type { Persona } from "../../../lib/personas";
import type { Area } from "../../../lib/areas";
import { IMPACTOS, IMPACTO_LABEL } from "../../../lib/etiquetas";
import { Tarjeta } from "../ui";
import { Campo, SelectPersona } from "../piezas";
import { crearAction, editarAction } from "./actions";

export function FormProyecto({ p, personas, areas, error }: { p?: Proyecto; personas: Persona[]; areas: Area[]; error?: string }) {
  return (
    <form action={p ? editarAction : crearAction} className="pila">
      {p && <input type="hidden" name="id" value={p.id} />}
      {error && <div className="aviso rojo">{error}</div>}
      <Tarjeta titulo="Qué es" linea>
        <div className="pila">
          <Campo etq="Nombre" ancho><input name="title" defaultValue={p?.title} required placeholder="Ej.: Recompra a 10 días del fin del suplemento" /></Campo>
          <Campo etq="Descripción" ayuda="Opcional. Para qué sirve, en dos o tres líneas." ancho><textarea name="description" defaultValue={p?.description ?? ""} rows={3} /></Campo>
          <div className="fila-campos">
            <Campo etq="Titular" ayuda="Uno solo. Hace falta para pasarlo a en curso."><SelectPersona name="owner_id" personas={personas} valor={p?.owner_id} vacio="Sin titular todavía" /></Campo>
            <Campo etq="Área" ayuda="Opcional.">
              <select name="area_id" defaultValue={p?.area_id ?? ""}>
                <option value="">Sin área</option>
                {areas.filter((a) => a.active || a.id === p?.area_id).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Campo>
            <Campo etq="Impacto en plata"><select name="money_impact" defaultValue={p?.money_impact ?? "medio"}>{IMPACTOS.map((k) => <option key={k} value={k}>{IMPACTO_LABEL[k]}</option>)}</select></Campo>
          </div>
          <Campo etq="Fecha del proyecto" ayuda="Cuándo tiene que estar terminado. Hace falta para pasarlo a en curso."><input type="date" name="due_date" defaultValue={p?.due_date ?? ""} /></Campo>
          <div className="fila-campos">
            <Campo etq="Próximo paso" ancho><input name="next_step" defaultValue={p?.next_step ?? ""} placeholder="Una acción concreta" /></Campo>
            <Campo etq="Lo hace"><SelectPersona name="next_step_owner" personas={personas} valor={p?.next_step_owner ?? p?.owner_id} vacio="El titular" /></Campo>
            <Campo etq="Para cuándo" ayuda="Opcional."><input type="date" name="next_step_due" defaultValue={p?.next_step_due ?? ""} /></Campo>
          </div>
        </div>
      </Tarjeta>
      <details className="tarjeta opcional" open={Boolean(p?.metric || p?.baseline || p?.target)}>
        <summary>Si se puede medir <span className="sec">(opcional)</span></summary>
        <div className="pila" style={{ padding: "0 18px 18px" }}>
          <p className="sec" style={{ margin: 0 }}>Completalo solo si hay algo para comparar. Si hoy el dato no existe (por ejemplo, recontactos cuando todavía no se recontacta), poné "0" como punto de partida o dejalo vacío.</p>
          <Campo etq="Qué vas a mirar" ancho><input name="metric" defaultValue={p?.metric ?? ""} placeholder="Ej.: recontactos por semana" /></Campo>
          <div className="fila-campos">
            <Campo etq="Cómo está hoy"><input name="baseline" defaultValue={p?.baseline ?? ""} style={{ width: 160 }} /></Campo>
            <Campo etq="A dónde querés llegar"><input name="target" defaultValue={p?.target ?? ""} style={{ width: 160 }} /></Campo>
            <Campo etq="Revisar el"><input type="date" name="review_date" defaultValue={p?.review_date ?? ""} /></Campo>
          </div>
        </div>
      </details>
      <div className="acciones">
        <button className="boton primario">{p ? "Guardar cambios" : "Crear en la cola"}</button>
        <Link className="boton" href={p ? `/proyectos/${p.id}` : "/proyectos"}>Cancelar</Link>
      </div>
    </form>
  );
}
