import { redirect } from "next/navigation";

/** El alta se hace en el panel lateral */
export default function Nuevo() {
  redirect("/proyectos?nuevo=1");
}
