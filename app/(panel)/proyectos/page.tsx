import Link from "next/link";
import { listarProyectos, listarMovimientos, type Proyecto, type Movimiento } from "../../../lib/proyectos";
import { listarPersonas } from "../../../lib/personas";
import { listarAreas } from "../../../lib/areas";
import { getSettings } from "../../../lib/settings";
import { rolActual } from "../../../lib/sesion";
import { puede } from "../../../lib/permisos";
import { resolvePeriodo } from "../../../lib/periodos";
import { ordenGravedad, ordenEmpujar, pasoHoyOVencido, hoyYmd } from "../../../lib/reglas";
import { fmtLocal } from "../../../lib/time";
import { LOG_LABEL, lbl } from "../../../lib/etiquetas";
import { Vacio, Icono, hace, fechaCorta } from "../ui";
import { Salud, Impacto, FechaPaso, Celda, ChipEstado, ChipResultado, Paso } from "../piezas";
import { SelectorPeriodo } from "../selector";
import { Tablero } from "./tablero";
import { BotonActualizar } from "./ventanas";
import { FiltroArea } from "./filtro-area";
import { mini, miniPersonas } from "./mini";

export const dynamic = "force-dynamic";

type Filtro = { k: string; t: string; f: (p: Proyecto, tz: string) => boolean };
const curso = (p: Proyecto) => p.status === "en_curso";
/** Filtros de la lista (en el tablero no hacen falta: las columnas ya separan por estado) */
const FILTROS: Filtro[] = [
  { k: "", t: "Todos", f: (p) => p.status !== "archivado" },
  { k: "curso", t: "En curso", f: curso },
  { k: "quietos", t: "Sin movimiento", f: (p) => p.inactivo },
  { k: "vencidos", t: "Vencidos", f: (p) => p.vencido || p.fuera_de_fecha },
  { k: "medicion", t: "En medición", f: (p) => p.status === "en_medicion" },
  { k: "cola", t: "Cola", f: (p) => p.status === "cola" },
  { k: "hechos", t: "Hechos", f: (p) => p.status === "hecho" },
  { k: "archivados", t: "Archivados", f: (p) => p.status === "archivado" },
];
const EMPUJAR: Filtro = { k: "empujar", t: "Para empujar hoy", f: (p, tz) => curso(p) && (p.inactivo || pasoHoyOVencido(p.next_step_due, tz)) };

const VACIOS: Record<string, [string, string]> = {
  "": ["Todavía no hay proyectos", "Cuando cargues un proyecto, acá vas a ver en qué estado está, quién lo lleva y cuál es el próximo paso."],
  curso: ["Nada en curso", "Pasá un proyecto de la cola a en curso para empezar a seguirlo."],
  quietos: ["Todo se está moviendo", "Acá caen solos los proyectos en curso que llevan varios días sin novedades y no tienen un paso con fecha por delante."],
  vencidos: ["Nada vencido", "Todos los pasos y fechas de proyecto están al día."],
  medicion: ["Nada en medición", "Lo que está hecho pero querés observar un tiempo queda acá."],
  cola: ["La cola está vacía", "Las ideas que conviertas y los proyectos nuevos esperan acá."],
  hechos: ["Todavía no se terminó ninguno", "Al marcar un proyecto como hecho podés anotar qué se logró, o dejarlo como entregado sin medir."],
  archivados: ["Nada archivado", "Lo que se pause o descarte queda acá con su motivo."],
  empujar: ["Nada para empujar hoy", "No hay pasos vencidos ni para hoy, y todo se está moviendo."],
};

const PUNTO: Record<string, string> = { avance: "verde", empuje: "", freno: "ambar", decision: "gris", nota: "gris" };

/** Agrupa los movimientos por proyecto, con el proyecto de actividad más reciente primero */
function porProyecto(movs: Movimiento[]) {
  const grupos = new Map<number, { id: number; title: string; status: string; items: Movimiento[] }>();
  for (const m of movs) {
    if (!grupos.has(m.project_id)) grupos.set(m.project_id, { id: m.project_id, title: m.project_title, status: m.project_status, items: [] });
    grupos.get(m.project_id)!.items.push(m);
  }
  return [...grupos.values()];
}

export default async function Proyectos({ searchParams }: { searchParams: Promise<{ ver?: string; f?: string; q?: string; v?: string; m?: string; a?: string; p?: string; desde?: string; hasta?: string }> }) {
  const sp = await searchParams;
  const [s, todos, rol, personas, areas] = await Promise.all([getSettings(), listarProyectos(), rolActual(), listarPersonas(), listarAreas()]);
  const admin = puede(rol, "editar_proyecto");
  // El tablero es la vista de entrada
  const vista = sp.v === "lista" ? "lista" : sp.v === "movimientos" ? "movimientos" : "tablero";
  const filtro = sp.f === "empujar" ? EMPUJAR : vista === "lista" ? FILTROS.find((x) => x.k === (sp.f || "")) ?? FILTROS[0] : null;
  const qtxt = sp.q?.trim().toLowerCase();

  let rows = filtro ? todos.filter((p) => filtro.f(p, s.timezone)) : todos;
  if (sp.a === "sin") rows = rows.filter((p) => !p.area_id);
  else if (sp.a) rows = rows.filter((p) => String(p.area_id) === sp.a);
  if (qtxt) rows = rows.filter((p) => [p.title, p.owner_name, p.next_step, p.next_step_owner_name, p.description].some((x) => x?.toLowerCase().includes(qtxt)));
  rows = filtro?.k === "empujar" ? rows.sort(ordenEmpujar) : rows.sort((a, b) => (curso(a) && curso(b) ? ordenGravedad(a, b) : curso(a) ? -1 : curso(b) ? 1 : 0));
  const cuentaEmpujar = todos.filter((p) => EMPUJAR.f(p, s.timezone)).length;
  const enCurso = todos.filter(curso).length;
  const mp = miniPersonas(personas);

  const per = resolvePeriodo({ p: sp.p || "30d", desde: sp.desde, hasta: sp.hasta }, s.timezone);
  let grupos: ReturnType<typeof porProyecto> = [];
  if (vista === "movimientos") {
    const idsArea = sp.a ? new Set(rows.map((p) => p.id)) : null;
    const movs = (await listarMovimientos(per.from, per.to, sp.m === "todo")).filter((m) => !idsArea || idsArea.has(m.project_id));
    grupos = porProyecto(movs);
  }

  const qs = (o: Record<string, string | undefined>) => {
    const base: Record<string, string> = {};
    for (const k of ["f", "q", "v", "m", "a", "p", "desde", "hasta"] as const) if (sp[k]) base[k] = sp[k]!;
    for (const [a, b] of Object.entries(o)) { if (!b) delete base[a]; else base[a] = b; }
    const str = new URLSearchParams(base).toString();
    return `/proyectos${str ? `?${str}` : ""}`;
  };
  const extraPeriodo: Record<string, string> = { v: "movimientos", ...(sp.m ? { m: sp.m } : {}), ...(sp.a ? { a: sp.a } : {}) };
  const [vt, vd] = VACIOS[filtro?.k ?? ""] ?? VACIOS[""];

  return (
    <>
      <div className="titulo">
        <h1>Proyectos</h1>
        <form className="acciones">
          {sp.f && <input type="hidden" name="f" value={sp.f} />}
          {sp.v && <input type="hidden" name="v" value={sp.v} />}
          {sp.a && <input type="hidden" name="a" value={sp.a} />}
          <FiltroArea areas={areas.filter((x) => x.active || todos.some((p) => p.area_id === x.id))} />
          {vista !== "movimientos" && <label className="buscador"><Icono n="buscar" /><input name="q" defaultValue={sp.q} placeholder="Buscar por proyecto, persona o paso" /></label>}
          {admin && <Link className="boton primario" href="/proyectos/nuevo">Nuevo proyecto</Link>}
        </form>
      </div>

      <div className="filtros">
        <div className="segmentos">
          <Link href={qs({ v: undefined, m: undefined, p: undefined, desde: undefined, hasta: undefined, f: sp.f === "empujar" ? "empujar" : undefined })} className={vista === "tablero" ? "activo" : ""}>Tablero</Link>
          <Link href={qs({ v: "lista", m: undefined, p: undefined, desde: undefined, hasta: undefined })} className={vista === "lista" ? "activo" : ""}>Lista</Link>
          <Link href={qs({ v: "movimientos", f: undefined, q: undefined })} className={vista === "movimientos" ? "activo" : ""}>Movimientos</Link>
        </div>
        {vista !== "movimientos" && (
          <Link href={qs({ f: filtro?.k === "empujar" ? undefined : "empujar" })} className={`empujar${filtro?.k === "empujar" ? " activo" : ""}`}>
            <Icono n="mano" />Para empujar hoy{cuentaEmpujar > 0 && <span className="insignia">{cuentaEmpujar}</span>}
          </Link>
        )}
      </div>

      {vista === "lista" && (
        <div className="segmentos" style={{ flexWrap: "wrap", marginBottom: 14 }}>
          {FILTROS.map((x) => <Link key={x.k} href={qs({ f: x.k })} className={x.k === (filtro?.k ?? "") ? "activo" : ""}>{x.t}</Link>)}
        </div>
      )}

      {filtro?.k === "empujar" && rows.length > 0 && <p className="sub" style={{ marginTop: 0 }}>Pasos vencidos o de hoy y todo lo que está sin movimiento, ordenado por impacto en plata. Registrá cada empuje con Actualizar: es la prueba del seguimiento.</p>}

      {vista === "movimientos" ? (
        <>
          <div className="linea-info" style={{ alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div className="segmentos">
              <Link href={qs({ m: undefined })} className={sp.m !== "todo" ? "activo" : ""}>Cambios de estado</Link>
              <Link href={qs({ m: "todo" })} className={sp.m === "todo" ? "activo" : ""}>Todo</Link>
            </div>
            <SelectorPeriodo per={per} base="/proyectos" extra={extraPeriodo} sinGran />
          </div>
          {grupos.length === 0 ? (
            <section className="tarjeta"><Vacio icono="proyecto" titulo="Sin movimientos en este período">Cuando muevas un proyecto de estado, acá queda quién, cuándo y por qué. Probá con un período más largo.</Vacio></section>
          ) : (
            <div className="movimientos">
              {grupos.map((g) => (
                <section key={g.id} className="tarjeta">
                  <Link href={`/proyectos/${g.id}`} className="tarjeta-cab con-linea mov-cab">
                    <h3>{g.title}</h3>
                    <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
                      <span className="sec">{g.items.length} {g.items.length === 1 ? "movimiento" : "movimientos"}</span>
                      <ChipEstado s={g.status as Proyecto["status"]} />
                    </span>
                  </Link>
                  <div className="tarjeta-cuerpo">
                    <ul className="tiempo">
                      {g.items.map((m) => {
                        const cambio = m.type === "decision";
                        const i = m.body.indexOf(":");
                        return (
                          <li key={m.id}>
                            <span className={`p chico ${PUNTO[m.type] ?? "gris"}`} />
                            <div>
                              <div className="t" style={{ fontWeight: 500 }}>
                                {cambio ? (i > 0 ? m.body.slice(0, i) : m.body) : <>{lbl(LOG_LABEL, m.type)}{m.contacted_name && m.type === "empuje" ? ` a ${m.contacted_name}` : ""}</>}
                                <span style={{ color: "var(--texto-4)", fontWeight: 400, marginLeft: 8 }}>{fmtLocal(m.created_at, s.timezone)}</span>
                              </div>
                              {(!cambio || i > 0) && <div className="d">{cambio ? m.body.slice(i + 1).trim() : m.body}</div>}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      ) : vista === "tablero" ? (
        <Tablero abrir={sp.ver && /^\d+$/.test(sp.ver) ? Number(sp.ver) : null} hoy={hoyYmd(s.timezone)} admin={admin} limite={s.wip_limit} enCurso={enCurso} personas={mp} diasAviso={s.aging_warning_days}
          proyectos={rows.map((p) => ({
            ...mini(p), owner: p.owner_name, pasoDe: p.next_step_owner && p.next_step_owner !== p.owner_id ? p.next_step_owner_name : null,
            impacto: p.money_impact, nivel: p.nivel, inactivo: p.inactivo, vencido: p.vencido, fueraDeFecha: p.fuera_de_fecha,
            dias: p.dias_sin_tocar, resultado: p.result_outcome, area: p.area_name, areaId: p.area_id,
          }))} />
      ) : (
        <section className="tarjeta" style={{ padding: 0 }}>
          {rows.length === 0 ? <Vacio icono={qtxt ? "buscar" : "proyecto"} titulo={qtxt ? "No encontramos nada" : vt}>{qtxt ? "Probá con otra búsqueda o sacá el filtro." : vd}</Vacio> : (
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead><tr><th>Proyecto</th><th>Área</th><th>Titular</th><th>Estado</th><th>Próximo paso</th><th>Fecha del<br />próximo paso</th><th>Entrega</th><th className="num">Última novedad</th>{admin && <th />}</tr></thead>
                <tbody>
                  {rows.map((p) => {
                    const h = `/proyectos/${p.id}`;
                    return (
                      <tr key={p.id} className="clic">
                        <Celda href={h} className="envuelve"><b>{p.title}</b><div className="sec"><Impacto v={p.money_impact} /></div></Celda>
                        <Celda href={h}>{p.area_name ? <span className="chip chico area">{p.area_name}</span> : <span className="tenue">—</span>}</Celda>
                        <Celda href={h}>{p.owner_name ?? <span className="tenue">Sin titular</span>}</Celda>
                        <Celda href={h}>{curso(p) ? <Salud p={p} /> : p.status === "hecho" ? <span style={{ display: "inline-flex", gap: 6 }}><ChipEstado s={p.status} /><ChipResultado r={p.result_outcome} /></span> : <ChipEstado s={p.status} />}</Celda>
                        <Celda href={h} className="envuelve paso">{curso(p) || p.status === "cola" ? <Paso p={p} /> : <span className="tenue">—</span>}</Celda>
                        <Celda href={h}>{curso(p) ? <FechaPaso p={p} /> : <span className="tenue">—</span>}</Celda>
                        <Celda href={h} className={p.fuera_de_fecha ? "vencida" : ""}>{p.due_date ? fechaCorta(p.due_date) : <span className="tenue">—</span>}</Celda>
                        <Celda href={h} className={`num${p.nivel === "critico" ? " vencida" : " tenue"}`}>{hace(p.dias_sin_tocar)}</Celda>
                        {admin && <td className="num">{p.status !== "archivado" && p.status !== "hecho" && <BotonActualizar p={mini(p)} personas={mp} />}</td>}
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
