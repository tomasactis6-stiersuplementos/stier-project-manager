// Datos mínimos de un proyecto para los pop-ups (se pasan del servidor al navegador)
import type { Proyecto } from "../../../lib/proyectos";
import type { Persona } from "../../../lib/personas";
import type { MiniProyecto, MiniPersona } from "./ventanas";

export function mini(p: Proyecto): MiniProyecto {
  const { id, title, status, owner_id, due_date, next_step, next_step_due, next_step_owner, metric, review_date, actual_result } = p;
  return { id, title, status, owner_id, due_date, next_step, next_step_due, next_step_owner, metric, review_date, actual_result };
}

export const miniPersonas = (ps: Persona[]): MiniPersona[] => ps.map(({ id, name, role_label, active }) => ({ id, name, role_label, active }));
