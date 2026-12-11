import Link from "next/link";
import { listarPersonas } from "../../../../lib/personas";
import { FormProyecto } from "../formularios";

export const dynamic = "force-dynamic";

export default async function Nuevo({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const personas = await listarPersonas(true);
  return (
    <>
      <Link href="/proyectos" className="volver">← Proyectos</Link>
      <div className="titulo"><h1>Nuevo proyecto</h1></div>
      <p className="sub">Entra en la cola. Lo único obligatorio es el nombre; lo demás lo podés completar cuando lo actives.</p>
      <div style={{ maxWidth: 760 }}><FormProyecto personas={personas} error={sp.error} /></div>
    </>
  );
}
