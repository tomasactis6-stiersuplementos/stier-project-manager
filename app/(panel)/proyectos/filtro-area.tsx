"use client";
import { useRouter, useSearchParams } from "next/navigation";

/** Selector de área: cambia el filtro sin tener que apretar ningún botón */
export function FiltroArea({ areas }: { areas: { id: number; name: string }[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  if (areas.length === 0) return null;
  return (
    <select className="filtro-area" value={sp.get("a") ?? ""} aria-label="Filtrar por área"
      onChange={(e) => {
        const q = new URLSearchParams(sp.toString());
        if (e.target.value) q.set("a", e.target.value); else q.delete("a");
        router.push(`/proyectos${q.toString() ? `?${q}` : ""}`);
      }}>
      <option value="">Todas las áreas</option>
      {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      <option value="sin">Sin área</option>
    </select>
  );
}
