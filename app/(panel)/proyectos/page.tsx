import Link from "next/link";
import { listarProyectos, type Proyecto } from "../../../lib/proyectos";
import { getSettings } from "../../../lib/settings";
import { rolActual } from "../../../lib/sesion";
import { puede } from "../../../lib/permisos";
import { ordenGravedad, ordenEmpujar, pasoHoyOVencido } from "../../../lib/reglas";
import { Vacio, Icono, hace } from "../ui";
import { Salud, Impacto, Fase, FechaPaso, Celda, ChipEstado, ChipResultado } from "../piezas";
import { Tablero } from "./tablero";

export const dynamic = "force-dynamic";

type Filtro = { k: string; t: string; f: (p: Proyecto, tz: string) => boolean };
const curso = (p: Proyecto) => p.status === "activo" || p.status === "frenado";
const FILTROS: Filtro[] = [
  { k: "", t: "Todos", f: () => true },
  { k: "curso", t: "En curso", f: curso },
  { k: "frenados", t: "Frenados", f: (p) => p.status === "frenado" },
  { k: "estancados", t: "Estancados", f: (p) => curso(p) && p.nivel !== "normal" },
  { k: "vencidos", t: "Vencidos", f: (p) => p.vencido },
  { k: "medicion", t: "En medición", f: (p) => p.status === "en_medicion" },
  { k: "cola", t: "Cola", f: (p) => p.status === "cola" },
  { k: "cerrados", t: "Cerrados", f: (p) => p.status === "cerrado" },
  { k: "pausados", t: "Pausados y descartados", f: (p) => p.status === "pausado" || p.status === "descartado" },
];
const EMPUJAR: Filtro = { k: "empujar", t: "Para empujar hoy", f: (p, tz) => curso(p) && (p.status === "frenado" || pasoHoyOVencido(p.next_step_due, tz)) };

const VACIOS: Record<string, [string, string]> = {
  "": ["Todavía no hay proyectos", "Cuando cargues un proyecto, acá vas a ver en qué estado está, quién lo lleva y cuál es el próximo paso."],
  curso: ["Nada en curso", "Activá un proyecto de la cola para empezar a seguirlo."],
  frenados: ["Nada frenado", "Cuando algo se trabe, marcalo frenado y anotá con quién: así queda a la vista para destrabarlo."],
  estancados: ["Nada estancado", "Todos los proyectos en curso se tocaron hace poco."],
  vencidos: ["No hay pasos vencidos", "Todos los próximos pasos están al día."],
  medicion: ["Nada en medición", "Cuando entregues un proyecto, queda acá hasta que midas el resultado."],
  cola: ["La cola está vacía", "Las ideas que conviertas y los proyectos nuevos esperan acá hasta que se activen."],
  cerrados: ["Todavía no se cerró ninguno", "Al cerrar un proyecto se registra qué resultado se esperaba y cuál se obtuvo."],
  pausados: ["Nada pausado ni descartado", "Lo que se pause o descarte queda acá con su historial."],
  empujar: ["Nada para empujar hoy", "No hay pasos vencidos ni para hoy, y nada está frenado."],
};

export default async function Proyectos({ searchParams }: { searchParams: Promise<{ f?: string; q?: string; v?: string }> }) {
  const sp = await searchParams;
  const [s, todos, rol] = await Promise.all([getSettings(), listarProyectos(), rolActual()]);
  const admin = puede(rol, "editar_proyecto");
  const filtro = sp.f === "empujar" ? EMPUJAR : FILTROS.find((x) => x.k === (sp.f || "")) ?? FILTROS[0];
  const tablero = sp.v === "tablero";
  const qtxt = sp.q?.trim().toLowerCase();
  let rows = todos.filter((p) => filtro.f(p, s.timezone));
  if (qtxt) rows = rows.filter((p) => [p.title, p.owner_name, p.next_step, p.description].some((x) => x?.toLowerCase().includes(qtxt)));
  rows = filtro.k === "empujar" ? rows.sort(ordenEmpujar) : rows.sort((a, b) => (curso(a) && curso(b) ? ordenGravedad(a, b) : 0));
  const cuentaEmpujar = todos.filter((p) => EMPUJAR.f(p, s.timezone)).length;

  const qs = (o: Record<string, string | undefined>) => {
    const base: Record<string, string> = {};
    if (sp.f) base.f = sp.f; if (sp.q) base.q = sp.q; if (sp.v) base.v = sp.v;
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
          <label className="buscador"><Icono n="buscar" /><input name="q" defaultValue={sp.q} placeholder="Buscar por proyecto, titular o paso" /></label>
          {admin && <Link className="boton primario" href="/proyectos/nuevo">Nuevo proyecto</Link>}
        </form>
      </div>

      <div className="filtros">
        <Link href={qs({ f: filtro.k === "empujar" ? undefined : "empujar" })} className={`empujar${filtro.k === "empujar" ? " activo" : ""}`}>
          <Icono n="mano" />Para empujar hoy{cuentaEmpujar > 0 && <span className="insignia">{cuentaEmpujar}</span>}
        </Link>
        <div className="segmentos" style={{ flexWrap: "wrap" }}>
          {FILTROS.map((x) => <Link key={x.k} href={qs({ f: x.k })} className={x.k === filtro.k ? "activo" : ""}>{x.t}</Link>)}
        </div>
      </div>
      <div className="segmentos" style={{ marginBottom: 14 }}>
        <Link href={qs({ v: undefined })} className={!tablero ? "activo" : ""}>Lista</Link>
        <Link href={qs({ v: "tablero" })} className={tablero ? "activo" : ""}>Tablero</Link>
      </div>

      {filtro.k === "empujar" && rows.length > 0 && <p className="sub" style={{ marginTop: 0 }}>Pasos vencidos o de hoy y todo lo frenado, ordenado por impacto en plata. Registrá cada empuje en la bitácora: es la prueba del seguimiento.</p>}

      {tablero ? (
        <Tablero admin={admin} limite={s.wip_limit} enCurso={todos.filter(curso).length}
          proyectos={rows.map((p) => ({ id: p.id, title: p.title, status: p.status, owner: p.owner_name, impacto: p.money_impact, nivel: p.nivel, vencido: p.vencido, dias: p.dias_sin_tocar, due: p.next_step_due, blocker: p.blocker, resultado: p.result_outcome }))} />
      ) : (
        <section className="tarjeta" style={{ padding: 0 }}>
          {rows.length === 0 ? <Vacio icono={qtxt ? "buscar" : "proyecto"} titulo={qtxt ? "No encontramos nada" : vt}>{qtxt ? "Probá con otra búsqueda o sacá el filtro." : vd}</Vacio> : (
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead><tr><th>Proyecto</th><th>Titular</th><th>Estado</th><th>Fase</th><th>Próximo paso</th><th>Fecha</th><th>Impacto</th><th className="num">Última actualización</th></tr></thead>
                <tbody>
                  {rows.map((p) => {
                    const h = `/proyectos/${p.id}`;
                    return (
                      <tr key={p.id} className="clic">
                        <Celda href={h} className="envuelve"><b>{p.title}</b>{p.status === "frenado" && <div className="sec">Trabado con {p.blocker_with_name}: {p.blocker}</div>}</Celda>
                        <Celda href={h}>{p.owner_name ?? <span className="tenue">Sin titular</span>}</Celda>
                        <Celda href={h}>{curso(p) ? <Salud p={p} /> : p.status === "cerrado" ? <span style={{ display: "inline-flex", gap: 6 }}><ChipEstado s={p.status} /><ChipResultado r={p.result_outcome} /></span> : <ChipEstado s={p.status} />}</Celda>
                        <Celda href={h}><Fase v={p.phase} /></Celda>
                        <Celda href={h} className="envuelve paso">{p.next_step ?? <span className="tenue">—</span>}</Celda>
                        <Celda href={h}>{curso(p) ? <FechaPaso p={p} /> : <span className="tenue">—</span>}</Celda>
                        <Celda href={h}><Impacto v={p.money_impact} /></Celda>
                        <Celda href={h} className={`num${p.nivel === "critico" ? " vencida" : " tenue"}`}>{hace(p.dias_sin_tocar)}</Celda>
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
