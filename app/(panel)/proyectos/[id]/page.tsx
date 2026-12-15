import { redirect } from "next/navigation";

/** El detalle de un proyecto vive en el panel lateral del tablero */
export default async function Proyecto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/proyectos?ver=${encodeURIComponent(id)}`);
}
