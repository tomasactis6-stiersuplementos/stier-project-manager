"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PanelNuevo, type MiniArea } from "./panel-lateral";
import type { MiniPersona } from "./ventanas";

/** "Nuevo proyecto" abre un panel lateral; al crear, se abre el proyecto en el tablero */
export function BotonNuevo({ personas, areas, inicial = false }: { personas: MiniPersona[]; areas: MiniArea[]; inicial?: boolean }) {
  const [abierto, setAbierto] = useState(inicial);
  const [montado, setMontado] = useState(false);
  const router = useRouter();
  useEffect(() => setMontado(true), []);
  return (
    <>
      <button type="button" className="boton primario" onClick={() => setAbierto(true)}>Nuevo proyecto</button>
      {abierto && montado && (
        <PanelNuevo personas={personas} areas={areas} onClose={() => { setAbierto(false); if (inicial) router.replace("/proyectos", { scroll: false }); }}
          onCreado={(id) => { setAbierto(false); router.push(`/proyectos?ver=${id}`); router.refresh(); }} />
      )}
    </>
  );
}
