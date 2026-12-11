import { query } from "./db";
import { exigir, type Rol } from "./permisos";

export type Persona = { id: number; name: string; role_label: string | null; active: boolean };

export async function listarPersonas(soloActivas = false): Promise<Persona[]> {
  return query<Persona>(`SELECT id, name, role_label, active FROM people ${soloActivas ? "WHERE active" : ""} ORDER BY active DESC, name`);
}

export async function guardarPersona(rol: Rol, d: { id?: number | null; name: string; role_label?: string | null; active?: boolean }) {
  exigir(rol, "configurar");
  const name = d.name.trim();
  if (!name) throw new Error("Falta el nombre.");
  if (d.id) await query(`UPDATE people SET name=$1, role_label=$2, active=$3 WHERE id=$4`, [name, d.role_label?.trim() || null, d.active ?? true, d.id]);
  else await query(`INSERT INTO people(name, role_label, active) VALUES ($1,$2,true)`, [name, d.role_label?.trim() || null]);
}
