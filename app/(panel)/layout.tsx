import type { ReactNode } from "react";
import { Nav } from "./nav";
import { Interacciones } from "./interacciones";
import { listarProyectos } from "../../lib/proyectos";
import { listarIdeas } from "../../lib/ideas";
import { getSettings } from "../../lib/settings";
import { rolActual, quienActual } from "../../lib/sesion";
import { one } from "../../lib/db";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const [s, ps, ideas, rol, quienId] = await Promise.all([getSettings(), listarProyectos(), listarIdeas(), rolActual(), quienActual()]);
  const enCurso = ps.filter((p) => p.status === "en_curso");
  const criticos = enCurso.filter((p) => p.nivel === "critico").length;
  const lleno = enCurso.length >= s.wip_limit;
  const estado = {
    t: `${enCurso.length} de ${s.wip_limit} en curso`,
    c: criticos ? "rojo" : lleno ? "ambar" : "verde",
    title: criticos ? `${criticos} proyecto${criticos === 1 ? "" : "s"} sin tocar hace ${s.aging_critical_days} días o más` : lleno ? "Se llegó al límite sugerido de proyectos en curso" : "Hay lugar para arrancar otro proyecto",
  };
  const quien = quienId ? (await one<{ name: string }>("SELECT name FROM people WHERE id=$1", [quienId]))?.name : null;
  return (
    <div className="marco">
      <Nav estado={estado} rol={rol ?? "viewer"} quien={quien}
        insignias={{ proyectos: enCurso.filter((p) => p.vencido || p.inactivo || p.fuera_de_fecha).length, ideas: ideas.filter((i) => i.status === "nueva").length }} />
      <main className="pagina">{children}</main>
      <Interacciones />
    </div>
  );
}
