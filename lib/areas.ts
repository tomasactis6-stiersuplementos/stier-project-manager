// Áreas: repertorio configurable para clasificar proyectos (opcional)
import { query } from "./db";
import { exigir, type Rol } from "./permisos";

export type Area = { id: number; name: string; active: boolean };

export async function listarAreas(soloActivas = false): Promise<Area[]> {
  return query<Area>(`SELECT id, name, active FROM areas ${soloActivas ? "WHERE active" : ""} ORDER BY active DESC, name`);
}

export async function guardarArea(rol: Rol, d: { id?: number | null; name: string; active?: boolean }) {
  exigir(rol, "configurar");
  const name = d.name.trim();
  if (!name) throw new Error("Falta el nombre del área.");
  if (d.id) await query(`UPDATE areas SET name=$1, active=$2 WHERE id=$3`, [name, d.active ?? true, d.id]);
  else await query(`INSERT INTO areas(name) VALUES ($1)`, [name]);
}
