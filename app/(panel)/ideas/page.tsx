import Link from "next/link";
import { listarIdeas } from "../../../lib/ideas";
import { listarPersonas } from "../../../lib/personas";
import { getSettings } from "../../../lib/settings";
import { rolActual } from "../../../lib/sesion";
import { puede } from "../../../lib/permisos";
import { Vacio, Icono, hace } from "../ui";
import { TableroIdeas, BotonProponer } from "./tablero-ideas";
import { columnaIdea } from "../../../lib/etiquetas";
import { listarAreas } from "../../../lib/areas";
import { miniPersonas } from "../proyectos/mini";

export const dynamic = "force-dynamic";

export default async function Ideas({ searchParams }: { searchParams: Promise<{ f?: string; q?: string; nueva?: string; error?: string; v?: string; ver?: string }> }) {
  const sp = await searchParams;
  const [s, todas, rol, personas, areas] = await Promise.all([getSettings(), listarIdeas(), rolActual(), listarPersonas(true), listarAreas()]);
  const vista = sp.v === "lista" ? "lista" : "tablero";
  const admin = puede(rol, "triar_idea");
  const f = ["idea", "evaluacion", "aprobada", "archivada"].includes(sp.f ?? "") ? sp.f! : sp.f === "atrasadas" ? "atrasadas" : "";
  const qtxt = sp.q?.trim().toLowerCase();
  let rows = f === "atrasadas" ? todas.filter((i) => i.atrasada) : f ? todas.filter((i) => columnaIdea(i.status) === f) : todas;
  if (qtxt) rows = rows.filter((i) => [i.title, i.description, i.submitted_name].some((x) => x?.toLowerCase().includes(qtxt)));
  const atrasadas = todas.filter((i) => i.atrasada).length;
  const cuenta = (k: string) => todas.filter((i) => columnaIdea(i.status) === k).length;
  const qs = (o: Record<string, string | undefined>) => {
    const b: Record<string, string> = {}; if (sp.f) b.f = sp.f; if (sp.q) b.q = sp.q; if (sp.v) b.v = sp.v;
    for (const [k, v] of Object.entries(o)) { if (!v) delete b[k]; else b[k] = v; }
    const str = new URLSearchParams(b).toString(); return `/ideas${str ? `?${str}` : ""}`;
  };

  const ESTADO_L: Record<string, [string, string]> = { idea: ["Idea", "ambar"], evaluacion: ["En evaluación", "violeta"], aprobada: ["Aprobada", "verde"], archivada: ["Archivada", "gris"] };
  const tarjetas = (lista: typeof todas) => lista.map((i) => ({ id: i.id, title: i.title, description: i.description, status: i.status, submitted_name: i.submitted_name, dias: i.dias, atrasada: i.atrasada,
    comentarios: i.comentarios, project_id: i.project_id, project_title: i.project_title, project_status: i.project_status, decision_note: i.decision_note, estimated_money_impact: i.estimated_money_impact }));

  return (
    <>
      <div className="titulo">
        <h1>Ideas</h1>
        <form className="acciones">
          {sp.f && <input type="hidden" name="f" value={sp.f} />}
          {sp.v && <input type="hidden" name="v" value={sp.v} />}
          <label className="buscador"><Icono n="buscar" /><input name="q" defaultValue={sp.q} placeholder="Buscar ideas" /></label>
          <BotonProponer />
        </form>
      </div>

      {atrasadas > 0 && admin && (
        <Link href={vista === "lista" ? qs({ f: "atrasadas" }) : "/ideas?v=lista&f=atrasadas"} className="atencion ambar">
          <span className="atencion-i">!</span>
          <span>{atrasadas === 1 ? "1 idea espera" : `${atrasadas} ideas esperan`} respuesta hace más de {s.idea_triage_days} días. Aunque sea para archivarla, quien la propuso merece saber qué pasó.</span>
          <span className="atencion-v">Verlas →</span>
        </Link>
      )}

      <div className="filtros">
        <div className="segmentos">
          <Link href="/ideas" className={vista === "tablero" ? "activo" : ""}>Tablero</Link>
          <Link href="/ideas?v=lista" className={vista === "lista" ? "activo" : ""}>Lista</Link>
        </div>
        {vista === "lista" && (
          <div className="segmentos" style={{ flexWrap: "wrap" }}>
            <Link href={qs({ f: undefined })} className={!f ? "activo" : ""}>Todas</Link>
            {([["idea", "Ideas"], ["evaluacion", "En evaluación"], ["aprobada", "Aprobadas"], ["archivada", "Archivadas"]] as const).map(([k, t]) => <Link key={k} href={qs({ f: k })} className={f === k ? "activo" : ""}>{t}{cuenta(k) ? <span className="cuenta"> {cuenta(k)}</span> : null}</Link>)}
            {atrasadas > 0 && <Link href={qs({ f: "atrasadas" })} className={f === "atrasadas" ? "activo" : ""}>Atrasadas <span className="cuenta">{atrasadas}</span></Link>}
          </div>
        )}
      </div>

      {vista === "lista" && (
        <section className="r-sec lista">
          {rows.length === 0 ? <Vacio icono={qtxt ? "buscar" : "idea"} titulo={qtxt ? "No encontramos nada" : "No hay ideas acá"}>{qtxt ? "Probá con otra búsqueda." : "Cuando alguien proponga una idea, aparece acá."}</Vacio> : (
            <>
              <div className="l-fila l-ideas l-cab"><span>Idea</span><span>Propuso</span><span>Estado</span><span>Hace</span></div>
              {rows.map((i) => {
                const [et, c] = ESTADO_L[columnaIdea(i.status)];
                return (
                  <Link key={i.id} href={qs({ ver: String(i.id) })} scroll={false} className="l-fila l-ideas">
                    <span className="l-proy"><b>{i.title}</b>{(i.status === "descartada" || i.status === "pausada") && i.decision_note ? <em>“{i.decision_note}”</em> : i.project_title ? <em>Proyecto: {i.project_title}</em> : i.description ? <em>{i.description}</em> : null}</span>
                    <span className="l-quien">{i.submitted_name ? <><b className="elegir-av">{i.submitted_name.charAt(0)}</b>{i.submitted_name}</> : "—"}</span>
                    <span>{i.atrasada ? <span className="l-estado ambar"><i />Sin respuesta</span> : <span className={`l-estado ${c}`}><i />{et}</span>}</span>
                    <span className="tenue">{hace(i.dias)}</span>
                  </Link>
                );
              })}
            </>
          )}
        </section>
      )}

      <TableroIdeas soloPaneles={vista === "lista"} admin={admin} personas={miniPersonas(personas)} areas={areas.map(({ id, name, active }) => ({ id, name, active }))}
        abrir={sp.ver && /^\d+$/.test(sp.ver) ? Number(sp.ver) : null} proponer={sp.nueva === "1"} ideas={tarjetas(vista === "lista" ? todas : rows)} />
    </>
  );
}
