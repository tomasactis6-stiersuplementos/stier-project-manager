import Link from "next/link";
import { listarIdeas } from "../../../lib/ideas";
import { listarPersonas } from "../../../lib/personas";
import { getSettings } from "../../../lib/settings";
import { rolActual, quienActual } from "../../../lib/sesion";
import { puede } from "../../../lib/permisos";
import { ESTADOS_IDEA, IDEA_PLURAL } from "../../../lib/etiquetas";
import { Tarjeta, Vacio, Icono, Chip, hace } from "../ui";
import { ChipIdea, Impacto, Celda, Campo, SelectPersona } from "../piezas";
import { proponerAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function Ideas({ searchParams }: { searchParams: Promise<{ f?: string; q?: string; nueva?: string; error?: string }> }) {
  const sp = await searchParams;
  const [s, todas, rol, quien, personas] = await Promise.all([getSettings(), listarIdeas(), rolActual(), quienActual(), listarPersonas(true)]);
  const admin = puede(rol, "triar_idea");
  const f = ESTADOS_IDEA.includes(sp.f as any) ? sp.f : sp.f === "atrasadas" ? "atrasadas" : "";
  const qtxt = sp.q?.trim().toLowerCase();
  let rows = f === "atrasadas" ? todas.filter((i) => i.atrasada) : f ? todas.filter((i) => i.status === f) : todas;
  if (qtxt) rows = rows.filter((i) => [i.title, i.description, i.submitted_name].some((x) => x?.toLowerCase().includes(qtxt)));
  const atrasadas = todas.filter((i) => i.atrasada).length;
  const cuenta = (k: string) => todas.filter((i) => i.status === k).length;
  const qs = (o: Record<string, string | undefined>) => {
    const b: Record<string, string> = {}; if (sp.f) b.f = sp.f; if (sp.q) b.q = sp.q;
    for (const [k, v] of Object.entries(o)) { if (!v) delete b[k]; else b[k] = v; }
    const str = new URLSearchParams(b).toString(); return `/ideas${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <div className="titulo">
        <h1>Ideas</h1>
        <form className="acciones">
          {sp.f && <input type="hidden" name="f" value={sp.f} />}
          <label className="buscador"><Icono n="buscar" /><input name="q" defaultValue={sp.q} placeholder="Buscar ideas" /></label>
          <Link className="boton primario" href={qs({ nueva: "1" })} scroll={false}>Proponer idea</Link>
        </form>
      </div>

      {atrasadas > 0 && admin && <div className="aviso ambar"><b>{atrasadas} idea{atrasadas === 1 ? "" : "s"} sin respuesta hace más de {s.idea_triage_days} días.</b> Aunque sea para descartarla, quien la propuso merece saber qué pasó. <Link href="/ideas?f=atrasadas">Verlas</Link></div>}

      {sp.nueva === "1" && (
        <div style={{ marginBottom: 16, maxWidth: 760 }}>
          <Tarjeta titulo="Proponer idea" sub="Contala como se la contarías a Tomás. Él la evalúa y te responde acá." linea>
            <form action={proponerAction} className="pila">
              {sp.error && <div className="aviso rojo" style={{ margin: 0 }}>{sp.error}</div>}
              <Campo etq="Idea" ancho><input name="title" required autoFocus placeholder="Ej.: combo creatina + shaker para gimnasios" /></Campo>
              <Campo etq="Detalle" ayuda="Opcional: por qué, para quién, qué viste." ancho><textarea name="description" rows={3} /></Campo>
              {admin && <Campo etq="La propuso" ayuda="Si la cargás por otra persona."><SelectPersona name="submitted_by" personas={personas} valor={quien} vacio="Yo" /></Campo>}
              <div className="acciones">
                <button className="boton primario">Proponer</button>
                <Link className="boton" href={qs({ nueva: undefined, error: undefined })}>Cancelar</Link>
              </div>
            </form>
          </Tarjeta>
        </div>
      )}

      <div className="segmentos" style={{ marginBottom: 14, flexWrap: "wrap" }}>
        <Link href={qs({ f: undefined })} className={!f ? "activo" : ""}>Todas</Link>
        {ESTADOS_IDEA.map((k) => <Link key={k} href={qs({ f: k })} className={f === k ? "activo" : ""}>{IDEA_PLURAL[k]}{cuenta(k) ? <span className="cuenta"> {cuenta(k)}</span> : null}</Link>)}
        {atrasadas > 0 && <Link href={qs({ f: "atrasadas" })} className={f === "atrasadas" ? "activo" : ""}>Atrasadas <span className="cuenta">{atrasadas}</span></Link>}
      </div>

      <section className="tarjeta" style={{ padding: 0 }}>
        {rows.length === 0 ? (
          <Vacio icono={qtxt ? "buscar" : "idea"} titulo={qtxt ? "No encontramos nada" : f ? "No hay ideas en este estado" : "Todavía no hay ideas"}>
            {qtxt ? "Probá con otra búsqueda." : "Cuando alguien proponga una idea, acá vas a ver quién la propuso, hace cuánto y qué se decidió."}
          </Vacio>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>Idea</th><th>Propuso</th><th>Hace</th><th>Impacto estimado</th><th>Estado</th></tr></thead>
              <tbody>
                {rows.map((i) => {
                  const h = `/ideas/${i.id}`;
                  return (
                    <tr key={i.id} className="clic">
                      <Celda href={h} className="envuelve">
                        <b>{i.title}</b>
                        {(i.status === "descartada" || i.status === "pausada") && i.decision_note && <div className="sec motivo">{i.decision_note}</div>}
                        {i.project_id && i.status !== "descartada" && <div className="sec">Proyecto: {i.project_title}</div>}
                      </Celda>
                      <Celda href={h}>{i.submitted_name ?? <span className="tenue">—</span>}</Celda>
                      <Celda href={h} className="tenue">{hace(i.dias)}</Celda>
                      <Celda href={h}><Impacto v={i.estimated_money_impact} /></Celda>
                      <Celda href={h}>{i.atrasada ? <Chip t={`Sin respuesta hace ${i.dias} días`} c="ambar" /> : <ChipIdea s={i.status} />}</Celda>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
