import Link from "next/link";
import { listarProyectos, listarMovimientos, type Proyecto } from "../../../lib/proyectos";
import { listarPersonas } from "../../../lib/personas";
import { listarAreas } from "../../../lib/areas";
import { FiltroArea } from "./filtro-area";
import { getSettings } from "../../../lib/settings";
import { rolActual } from "../../../lib/sesion";
import { puede } from "../../../lib/permisos";
import { ordenGravedad, ordenEmpujar, pasoHoyOVencido } from "../../../lib/reglas";
import { fmtLocal } from "../../../lib/time";
import { LOG_LABEL, lbl } from "../../../lib/etiquetas";
import { Vacio, Icono, hace } from "../ui";
import { Salud, Impacto, FechaPaso, Celda, ChipEstado, ChipResultado } from "../piezas";
import { Tablero } from "./tablero";
import { BotonActualizar } from "./ventanas";
import { mini, miniPersonas } from "./mini";

export const dynamic = "force-dynamic";

type Filtro = { k: string; t: string; f: (p: Proyecto, tz: string) => boolean };
const curso = (p: Proyecto) => p.status === "en_curso";
const FILTROS: Filtro[] = [
  { k: "", t: "Todos", f: (p) => p.status !== "archivado" },
  { k: "curso", t: "En curso", f: curso },
  { k: "trabados", t: "Trabados", f: (p) => p.trabado },
  { k: "estancados", t: "Estancados", f: (p) => curso(p) && p.nivel !== "normal" },
  { k: "vencidos", t: "Vencidos", f: (p) => p.vencido },
  { k: "medicion", t: "En medición", f: (p) => p.status === "en_medicion" },
  { k: "cola", t: "Cola", f: (p) => p.status === "cola" },
  { k: "hechos", t: "Hechos", f: (p) => p.status === "hecho" },
  { k: "archivados", t: "Archivados", f: (p) => p.status === "archivado" },
];
const EMPUJAR: Filtro = { k: "empujar", t: "Para empujar hoy", f: (p, tz) => curso(p) && (p.trabado || pasoHoyOVencido(p.next_step_due, tz)) };

const VACIOS: Record<string, [string, string]> = {
  "": ["Todavía no hay proyectos", "Cuando cargues un proyecto, acá vas a ver en qué estado está, quién lo lleva y cuál es el próximo paso."],
  curso: ["Nada en curso", "Pasá un proyecto de la cola a en curso para empezar a seguirlo."],
  trabados: ["Nada trabado", "Cuando algo se trabe, marcalo en Actualizar y anotá con quién: así queda a la vista para destrabarlo."],
  estancados: ["Nada estancado", "Todos los proyectos en curso se tocaron hace poco."],
  vencidos: ["No hay pasos vencidos", "Todos los próximos pasos están al día."],
  medicion: ["Nada en medición", "Lo que está hecho pero querés observar un tiempo queda acá."],
  cola: ["La cola está vacía", "Las ideas que conviertas y los proyectos nuevos esperan acá."],
  hechos: ["Todavía no se terminó ninguno", "Al marcar un proyecto como hecho podés anotar qué se logró, o dejarlo como entregado sin medir."],
  archivados: ["Nada archivado", "Lo que se pause o descarte queda acá con su motivo."],
  empujar: ["Nada para empujar hoy", "No hay pasos vencidos ni para hoy, y nada está trabado."],
};

const PUNTO: Record<string, string> = { avance: "verde", empuje: "", freno: "ambar", decision: "gris", nota: "gris" };

export default async function Proyectos({ searchParams }: { searchParams: Promise<{ f?: string; q?: string; v?: string; m?: string; a?: string }> }) {
  const sp = await searchParams;
  const [s, todos, rol, personas, areas] = await Promise.all([getSettings(), listarProyectos(), rolActual(), listarPersonas(), listarAreas()]);
  const admin = puede(rol, "editar_proyecto");
  const vista = sp.v === "tablero" ? "tablero" : sp.v === "movimientos" ? "movimientos" : "lista";
  const filtro = sp.f === "empujar" ? EMPUJAR : FILTROS.find((x) => x.k === (sp.f || "")) ?? FILTROS[0];
  const qtxt = sp.q?.trim().toLowerCase();
  // En el tablero se ven todas las columnas: el filtro "Todos" incluye archivados
  let rows = todos.filter((p) => (vista === "tablero" && filtro.k === "" ? true : filtro.f(p, s.timezone)));
  if (sp.a === "sin") rows = rows.filter((p) => !p.area_id);
  else if (sp.a) rows = rows.filter((p) => String(p.area_id) === sp.a);
  if (qtxt) rows = rows.filter((p) => [p.title, p.owner_name, p.next_step, p.description].some((x) => x?.toLowerCase().includes(qtxt)));
  rows = filtro.k === "empujar" ? rows.sort(ordenEmpujar) : rows.sort((a, b) => (curso(a) && curso(b) ? ordenGravedad(a, b) : curso(a) ? -1 : curso(b) ? 1 : 0));
  const cuentaEmpujar = todos.filter((p) => EMPUJAR.f(p, s.timezone)).length;
  const enCurso = todos.filter(curso).length;
  const mp = miniPersonas(personas);
  const movimientos = vista === "movimientos" ? await listarMovimientos(sp.m === "todo") : [];

  const qs = (o: Record<string, string | undefined>) => {
    const base: Record<string, string> = {};
    if (sp.f) base.f = sp.f; if (sp.q) base.q = sp.q; if (sp.v) base.v = sp.v; if (sp.m) base.m = sp.m; if (sp.a) base.a = sp.a;
    for (const [a, b] of Object.entries(o)) { if (!b) delete base[a]; else base[a] = b; }
    const str = new URLSearchParams(base).toString();
    return `/proyectos${str ? `?${str}` : ""}`;
  };
  const [vt, vd] = VACIOS[filtro.k] ?? VACIOS[""];

  return (
    <>
      <div className="titulo">
        <h1>Proyectos</h1>
        <form className="acciones">
          {sp.f && <input type="hidden" name="f" value={sp.f} />}
          {sp.v && <input type="hidden" name="v" value={sp.v} />}
          {sp.a && <input type="hidden" name="a" value={sp.a} />}
          {vista !== "movimientos" && <FiltroArea areas={areas.filter((x) => x.active || todos.some((p) => p.area_id === x.id))} />}
          {vista !== "movimientos" && <label className="buscador"><Icono n="buscar" /><input name="q" defaultValue={sp.q} placeholder="Buscar por proyecto, titular o paso" /></label>}
          {admin && <Link className="boton primario" href="/proyectos/nuevo">Nuevo proyecto</Link>}
        </form>
      </div>

      <div className="segmentos" style={{ marginBottom: 12 }}>
        <Link href={qs({ v: undefined, m: undefined })} className={vista === "lista" ? "activo" : ""}>Lista</Link>
        <Link href={qs({ v: "tablero", m: undefined })} className={vista === "tablero" ? "activo" : ""}>Tablero</Link>
        <Link href={qs({ v: "movimientos", f: undefined, q: undefined })} className={vista === "movimientos" ? "activo" : ""}>Movimientos</Link>
      </div>

      {vista !== "movimientos" && (
        <div className="filtros">
          <Link href={qs({ f: filtro.k === "empujar" ? undefined : "empujar" })} className={`empujar${filtro.k === "empujar" ? " activo" : ""}`}>
            <Icono n="mano" />Para empujar hoy{cuentaEmpujar > 0 && <span className="insignia">{cuentaEmpujar}</span>}
          </Link>
          <div className="segmentos" style={{ flexWrap: "wrap" }}>
            {FILTROS.map((x) => <Link key={x.k} href={qs({ f: x.k })} className={x.k === filtro.k ? "activo" : ""}>{x.t}</Link>)}
          </div>
        </div>
      )}

      {filtro.k === "empujar" && rows.length > 0 && vista === "lista" && <p className="sub" style={{ marginTop: 0 }}>Pasos vencidos o de hoy y todo lo trabado, ordenado por impacto en plata. Registrá cada empuje con Actualizar: es la prueba del seguimiento.</p>}

      {vista === "movimientos" ? (
        <section className="tarjeta">
          <div className="tarjeta-cab con-linea" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div><h3>Movimientos</h3><p className="sub" style={{ margin: "4px 0 0" }}>Cada cambio de estado y cada traba, con el motivo que se anotó.</p></div>
            <div className="segmentos">
              <Link href={qs({ m: undefined })} className={sp.m !== "todo" ? "activo" : ""}>Estados y trabas</Link>
              <Link href={qs({ m: "todo" })} className={sp.m === "todo" ? "activo" : ""}>Todo</Link>
            </div>
          </div>
          <div className="tarjeta-cuerpo">
            {movimientos.length === 0 ? <Vacio icono="proyecto" titulo="Todavía no hay movimientos">Cuando muevas un proyecto de estado, acá queda quién, cuándo y por qué.</Vacio> : (
              <ul className="tiempo">
                {movimientos.map((m) => (
                  <li key={m.id}>
                    <span className={`p chico ${PUNTO[m.type] ?? "gris"}`} />
                    <Link href={`/proyectos/${m.project_id}`}>
                      <div className="t" style={{ fontWeight: 500 }}>{m.project_title}
                        <span style={{ color: "var(--texto-4)", fontWeight: 400, marginLeft: 8 }}>{fmtLocal(m.created_at, s.timezone)}</span></div>
                      <div className="d">{m.type !== "decision" && m.type !== "freno" && <b style={{ color: "var(--texto-2)", fontWeight: 500 }}>{lbl(LOG_LABEL, m.type)}{m.contacted_name ? ` a ${m.contacted_name}` : ""}: </b>}{m.body}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : vista === "tablero" ? (
        <Tablero admin={admin} limite={s.wip_limit} enCurso={enCurso} personas={mp}
          proyectos={rows.map((p) => ({ ...mini(p), owner: p.owner_name, impacto: p.money_impact, nivel: p.nivel, vencido: p.vencido, dias: p.dias_sin_tocar, trabado: p.trabado, blockerWithName: p.blocker_with_name, resultado: p.result_outcome, area: p.area_name }))} />
      ) : (
        <section className="tarjeta" style={{ padding: 0 }}>
          {rows.length === 0 ? <Vacio icono={qtxt ? "buscar" : "proyecto"} titulo={qtxt ? "No encontramos nada" : vt}>{qtxt ? "Probá con otra búsqueda o sacá el filtro." : vd}</Vacio> : (
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead><tr><th>Proyecto</th><th>Área</th><th>Titular</th><th>Estado</th><th>Próximo paso</th><th>Fecha</th><th>Impacto</th><th className="num">Última novedad</th>{admin && <th />}</tr></thead>
                <tbody>
                  {rows.map((p) => {
                    const h = `/proyectos/${p.id}`;
                    return (
                      <tr key={p.id} className="clic">
                        <Celda href={h} className="envuelve"><b>{p.title}</b>{p.trabado && <div className="sec">Trabado con {p.blocker_with_name}: {p.blocker}</div>}</Celda>
                        <Celda href={h}>{p.area_name ? <span className="chip chico area">{p.area_name}</span> : <span className="tenue">—</span>}</Celda>
                        <Celda href={h}>{p.owner_name ?? <span className="tenue">Sin titular</span>}</Celda>
                        <Celda href={h}>{curso(p) ? <Salud p={p} /> : p.status === "hecho" ? <span style={{ display: "inline-flex", gap: 6 }}><ChipEstado s={p.status} /><ChipResultado r={p.result_outcome} /></span> : <ChipEstado s={p.status} />}</Celda>
                        <Celda href={h} className="envuelve paso">{p.next_step ?? <span className="tenue">—</span>}</Celda>
                        <Celda href={h}>{curso(p) ? <FechaPaso p={p} /> : <span className="tenue">—</span>}</Celda>
                        <Celda href={h}><Impacto v={p.money_impact} /></Celda>
                        <Celda href={h} className={`num${p.nivel === "critico" ? " vencida" : " tenue"}`}>{hace(p.dias_sin_tocar)}</Celda>
                        {admin && <td className="num">{p.status !== "archivado" && <BotonActualizar p={mini(p)} personas={mp} />}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
