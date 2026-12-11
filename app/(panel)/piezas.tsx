// Piezas de presentación específicas de proyectos e ideas (sobre los componentes de ui.tsx)
import Link from "next/link";
import type { ReactNode } from "react";
import type { Proyecto } from "../../lib/proyectos";
import type { Persona } from "../../lib/personas";
import { ESTADO_LABEL, IMPACTO_LABEL, IDEA_LABEL, RESULTADO_LABEL, lbl, type Estado, type EstadoIdea } from "../../lib/etiquetas";
import { Chip, fechaCorta } from "./ui";

export function ChipEstado({ s, chico = true }: { s: Estado; chico?: boolean }) {
  const [t, c] = ESTADO_LABEL[s] ?? [s, ""];
  return <Chip t={t} c={c} chico={chico} />;
}

export function ChipIdea({ s }: { s: EstadoIdea }) {
  const [t, c] = IDEA_LABEL[s] ?? [s, ""];
  return <Chip t={t} c={c} />;
}

export function ChipResultado({ r }: { r: string | null }) {
  if (!r) return <span className="tenue">—</span>;
  const [t, c] = RESULTADO_LABEL[r as keyof typeof RESULTADO_LABEL] ?? [r, ""];
  return <Chip t={t} c={c} />;
}

/** El estado "real" de un proyecto en curso: sin movimiento, paso vencido, fuera de fecha o al día */
export function Salud({ p }: { p: Proyecto }) {
  if (p.inactivo) return <Chip t={`Sin movimiento · ${p.dias_sin_tocar} días`} c={p.nivel === "critico" ? "rojo" : "ambar"} />;
  if (p.vencido) return <Chip t="Paso vencido" c="rojo" />;
  if (p.fuera_de_fecha) return <Chip t="Fuera de fecha" c="rojo" />;
  if (p.status === "en_curso") return <Chip t="Al día" c="verde" />;
  return <ChipEstado s={p.status} />;
}

/** Próximo paso con quién lo hace (si no es el titular) */
export function Paso({ p }: { p: Pick<Proyecto, "next_step" | "next_step_owner" | "next_step_owner_name" | "owner_id"> }) {
  if (!p.next_step) return <span className="tenue">Sin próximo paso</span>;
  return <>{p.next_step}{p.next_step_owner_name && p.next_step_owner !== p.owner_id && <span className="quien-paso"> · {p.next_step_owner_name}</span>}</>;
}

export function Impacto({ v }: { v: string | null | undefined }) {
  if (!v) return <span className="tenue">—</span>;
  return <span className={`impacto ${v}`}><i />{lbl(IMPACTO_LABEL, v)}</span>;
}

/** Fecha del próximo paso, en rojo si venció */
export function FechaPaso({ p }: { p: Pick<Proyecto, "next_step_due" | "vencido"> }) {
  if (!p.next_step_due) return <span className="tenue">Sin fecha</span>;
  return <span className={p.vencido ? "vencida" : ""}>{fechaCorta(p.next_step_due)}</span>;
}

/** Fila clicable: toda la fila abre el detalle (como en carritos) */
export function Celda({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return <td className={className}><Link href={href}>{children}</Link></td>;
}

export function SelectPersona({ name, personas, valor, vacio = "Elegí una persona", requerido }: { name: string; personas: Persona[]; valor?: number | null; vacio?: string; requerido?: boolean }) {
  return (
    <select name={name} defaultValue={valor ?? ""} required={requerido}>
      <option value="">{vacio}</option>
      {personas.filter((p) => p.active || p.id === valor).map((p) => <option key={p.id} value={p.id}>{p.name}{p.role_label ? ` · ${p.role_label}` : ""}</option>)}
    </select>
  );
}

export function Campo({ etq, ayuda, children, ancho }: { etq: ReactNode; ayuda?: ReactNode; children: ReactNode; ancho?: boolean }) {
  return <label className={`campo${ancho ? " ancho" : ""}`}>{etq}{children}{ayuda && <span className="ayuda">{ayuda}</span>}</label>;
}
