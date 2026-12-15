"use client";
// Panel lateral para Lista y Movimientos (en el tablero lo maneja el propio tablero).
import { useEffect, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { PanelLateral, type MiniArea } from "./panel-lateral";
import { VentanaMover, type MiniPersona, type MiniProyecto } from "./ventanas";
import { moverAction } from "./actions";

export function PanelSuelto({ abrir, hoy, admin, personas, areas }: { abrir: number | null; hoy: string; admin: boolean; personas: MiniPersona[]; areas: MiniArea[] }) {
  const router = useRouter();
  const ruta = usePathname();
  const sp = useSearchParams();
  const [montado, setMontado] = useState(false);
  const [version, setVersion] = useState(0);
  const [mover, setMover] = useState<{ p: MiniProyecto; to: string } | null>(null);
  useEffect(() => setMontado(true), []);
  if (!montado || !abrir) return null;
  const cerrar = () => { const q = new URLSearchParams(sp.toString()); q.delete("ver"); router.replace(`${ruta}${q.size ? `?${q}` : ""}`, { scroll: false }); };
  const pedir = async (p: MiniProyecto, to: string) => {
    if (to === "archivado" || (to === "en_curso" && (!p.owner_id || !p.due_date))) { setMover({ p, to }); return; }
    const fd = new FormData(); fd.set("id", String(p.id)); fd.set("to", to);
    const r = await moverAction(fd);
    if (!r.ok) { setMover({ p, to }); return; }
    setVersion((v) => v + 1); router.refresh();
  };
  return (
    <>
      <PanelLateral id={abrir} hoy={hoy} admin={admin} personas={personas} areas={areas} version={version} onClose={cerrar} onMover={pedir} />
      {mover && <VentanaMover p={mover.p} to={mover.to} personas={personas} onClose={() => setMover(null)} onDone={() => { setVersion((v) => v + 1); }} />}
    </>
  );
}
