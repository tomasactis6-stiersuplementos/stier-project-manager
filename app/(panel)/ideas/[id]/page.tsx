import { redirect } from "next/navigation";

/** El detalle de una idea vive en el panel lateral del tablero de ideas */
export default async function Idea({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/ideas?ver=${encodeURIComponent(id)}`);
}
