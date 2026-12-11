// Roles y permisos. Sin dependencias de Node: se usa también en el middleware (edge).
export type Rol = "admin" | "viewer";

export type Accion =
  | "editar_proyecto"   // crear, editar, mover, actualizar y cerrar proyectos
  | "triar_idea"        // cambiar estado de ideas y convertirlas en proyecto
  | "configurar"        // configuración y personas
  | "proponer_idea"
  | "comentar_idea";

const PERMISOS: Record<Rol, Accion[]> = {
  admin: ["editar_proyecto", "triar_idea", "configurar", "proponer_idea", "comentar_idea"],
  viewer: ["proponer_idea", "comentar_idea"],
};

export function puede(rol: Rol | null | undefined, accion: Accion): boolean {
  return Boolean(rol && PERMISOS[rol]?.includes(accion));
}

export class SinPermiso extends Error {
  constructor() { super("No tenés permiso para hacer esto."); }
}

export function exigir(rol: Rol | null | undefined, accion: Accion) {
  if (!puede(rol, accion)) throw new SinPermiso();
}

/** Rutas de páginas que solo ve el admin */
export function rutaPermitida(rol: Rol, path: string): boolean {
  if (rol === "admin") return true;
  return !(path.startsWith("/configuracion") || path === "/proyectos/nuevo");
}
