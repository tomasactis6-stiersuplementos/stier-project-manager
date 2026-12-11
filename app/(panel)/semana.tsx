// Bloques del Resumen pensados para leerse de un vistazo (por ejemplo, Seba):
// "¿Qué se hizo esta semana?" y "Lo que viene".
import Link from "next/link";
import type { Movimiento, Proyecto } from "../../lib/proyectos";
import { localParts } from "../../lib/time";
import { fechaCorta, fechaDia, diasHasta } from "./ui";

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const diaDe = (d: Date | string, tz: string) => DIAS[new Date(localParts(new Date(d), tz).ymd + "T12:00:00Z").getUTCDay()];
const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;
const inicial = (s: string | null | undefined) => (s ?? "?").charAt(0).toUpperCase();

type Item = { id: number; title: string; quien: string | null; texto: string | null; dia: string };

/** Lee el texto de un cambio de estado: "En curso → Hecho: nota" */
function leerCambio(body: string) {
  const m = body.match(/^(.+?) → ([^:(]+?)(?:\s*\(.*?\))?(?::\s*(.*))?$/);
  return m ? { desde: m[1].trim(), hasta: m[2].trim(), nota: m[3]?.trim() || null } : null;
}

export function HechoSemana({ movs, proyectos, tz, desde, hasta }: { movs: Movimiento[]; proyectos: Proyecto[]; tz: string; desde: string; hasta: string }) {
  const proy = new Map(proyectos.map((p) => [p.id, p]));
  const entregados = new Map<number, Item>(), arrancaron = new Map<number, Item>(), retomados = new Map<number, Item>();
  const archivados = new Map<number, Item>(), nuevos = new Map<number, Item>();
  const avances = new Map<number, Item & { textos: string[]; empujes: number }>();
  const base = (m: Movimiento): Item => ({ id: m.project_id, title: m.project_title, quien: proy.get(m.project_id)?.owner_name ?? null, texto: null, dia: diaDe(m.created_at, tz) });

  // Los movimientos vienen del más nuevo al más viejo
  for (const m of movs) {
    if (m.type === "decision") {
      if (m.body.startsWith("Se creó")) { if (!nuevos.has(m.project_id)) nuevos.set(m.project_id, base(m)); continue; }
      const c = leerCambio(m.body);
      if (!c) continue;
      const it = { ...base(m), texto: c.nota };
      if (c.hasta === "Hecho" || c.hasta === "En medición" || c.hasta === "Rodaje") { if (!entregados.has(m.project_id)) entregados.set(m.project_id, it); }
      else if (c.hasta === "En curso") { const dest = c.desde === "Sin movimiento" ? retomados : arrancaron; if (!dest.has(m.project_id)) dest.set(m.project_id, it); }
      else if (c.hasta === "Archivado") { if (!archivados.has(m.project_id)) archivados.set(m.project_id, it); }
    } else if (m.type === "avance" || m.type === "empuje") {
      const a = avances.get(m.project_id) ?? { ...base(m), textos: [], empujes: 0 };
      if (m.type === "avance") a.textos.push(m.body); else a.empujes++;
      avances.set(m.project_id, a);
    }
  }
  // Cada proyecto aparece una sola vez, en lo más importante que le pasó
  for (const id of entregados.keys()) { avances.delete(id); arrancaron.delete(id); retomados.delete(id); nuevos.delete(id); }
  for (const id of [...arrancaron.keys(), ...retomados.keys()]) nuevos.delete(id);
  for (const [id, a] of avances) { if (arrancaron.has(id)) { arrancaron.get(id)!.texto = a.textos[0] ?? null; avances.delete(id); } }

  for (const it of [...arrancaron.values(), ...retomados.values()]) {
    const p = proy.get(it.id);
    if (!it.texto && p?.next_step) it.texto = `Próximo paso: ${p.next_step}${p.next_step_owner_name && p.next_step_owner_name !== p.owner_name ? ` (${p.next_step_owner_name})` : ""}`;
  }
  const nE = entregados.size, nA = arrancaron.size, nR = retomados.size, nV = avances.size;
  const frase = [nE && `se ${nE === 1 ? "entregó" : "entregaron"} ${plural(nE, "proyecto", "proyectos")}`,
    nA && `${nA === 1 ? "arrancó" : "arrancaron"} ${nA}`, nR && `se ${nR === 1 ? "retomó" : "retomaron"} ${nR}`, nV && `${nV === 1 ? "avanzó" : "avanzaron"} ${nV}`].filter(Boolean) as string[];
  const vacio = !nE && !nA && !nR && !nV && !archivados.size && !nuevos.size;

  return (
    <section className="tarjeta">
      <div className="tarjeta-cab" style={{ paddingBottom: 6, display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
        <h2 className="h-sec">¿Qué se hizo esta semana? <span style={{ fontSize: 15, fontWeight: 400, color: "var(--texto-2)" }}>{fechaDia(desde)} a {fechaDia(hasta)}</span></h2>
        <Link href="/proyectos?v=movimientos&m=todo&p=7d" style={{ color: "var(--rojo-vivo)", fontSize: 14.5, fontWeight: 500 }}>Ver el detalle</Link>
      </div>
      <div style={{ padding: "0 18px 18px" }}>
        {vacio ? (
          <p className="sec" style={{ margin: "8px 0 0" }}>Todavía no hay novedades esta semana. Lo que se entregue, arranque o avance desde el lunes aparece acá.</p>
        ) : (
          <>
            {frase.length > 0 && <p className="semana-frase">Esta semana {frase.length > 1 ? frase.slice(0, -1).join(", ") + " y " + frase.at(-1) : frase[0]}.</p>}
            <div className="semana-grupos">
              <Grupo tono="verde" titulo="Se entregó" icono="✓" items={[...entregados.values()]} />
              <Grupo tono="azul" titulo="Arrancó" icono="▶" items={[...arrancaron.values()]} />
              <Grupo tono="ambar" titulo="Se retomó" icono="↻" items={[...retomados.values()]} />
              {avances.size > 0 && (
                <div className="grupo verde-suave">
                  <div className="grupo-t"><span className="grupo-i">↗</span>Avanzó</div>
                  {[...avances.values()].map((a) => (
                    <Link key={a.id} href={`/proyectos/${a.id}`} className="logro">
                      <div className="logro-cab"><b>{a.title}</b><Quien n={a.quien} /></div>
                      {a.textos.slice(0, 2).map((t, i) => <div key={i} className="logro-t">{t}</div>)}
                      {a.textos.length === 0 && <div className="logro-t tenue">Se hizo seguimiento ({plural(a.empujes, "empuje", "empujes")}).</div>}
                    </Link>
                  ))}
                </div>
              )}
              <Grupo tono="gris" titulo="Se archivó" icono="■" items={[...archivados.values()]} />
            </div>
            {nuevos.size > 0 && <p className="sec" style={{ margin: "12px 0 0" }}>Se sumaron a la cola: {[...nuevos.values()].map((n) => n.title).join(", ")}.</p>}
          </>
        )}
      </div>
    </section>
  );
}

function Quien({ n }: { n: string | null }) {
  return n ? <span className="logro-q"><i>{inicial(n)}</i>{n}</span> : null;
}

function Grupo({ tono, titulo, icono, items }: { tono: string; titulo: string; icono: string; items: Item[] }) {
  if (!items.length) return null;
  return (
    <div className={`grupo ${tono}`}>
      <div className="grupo-t"><span className="grupo-i">{icono}</span>{titulo}</div>
      {items.map((it) => (
        <Link key={it.id} href={`/proyectos/${it.id}`} className="logro">
          <div className="logro-cab"><b>{it.title}</b><Quien n={it.quien} /></div>
          {it.texto && <div className="logro-t">{it.texto}</div>}
        </Link>
      ))}
    </div>
  );
}

type Evento = { fecha: string; t: string; quien: string | null; p: Proyecto; tipo: "paso" | "entrega" | "medir" };
const TIPO: Record<Evento["tipo"], [string, string]> = { paso: ["Paso", "paso"], entrega: ["Entrega", "entrega"], medir: ["Revisión", "medir"] };

export function LoQueViene({ eventos, hoy }: { eventos: Evento[]; hoy: string }) {
  // Agrupa por día; todo lo vencido va junto arriba
  const grupos = new Map<string, Evento[]>();
  for (const e of eventos) {
    const k = e.fecha < hoy ? "vencido" : e.fecha;
    grupos.set(k, [...(grupos.get(k) ?? []), e]);
  }
  const titulo = (k: string) => {
    if (k === "vencido") return "Vencido";
    const d = diasHasta(k, hoy);
    const dia = fechaDia(k);
    return d === 0 ? `Hoy · ${dia}` : d === 1 ? `Mañana · ${dia}` : dia.charAt(0).toUpperCase() + dia.slice(1);
  };
  return (
    <section className="tarjeta">
      <div className="tarjeta-cab con-linea"><h3 style={{ fontSize: 20, fontWeight: 700 }}>Lo que viene</h3><span className="sec">próximos 7 días</span></div>
      <div className="tarjeta-cuerpo viene">
        {eventos.length === 0 ? <p className="sec" style={{ margin: 0 }}>No hay pasos ni entregas con fecha para los próximos 7 días.</p> : [...grupos.entries()].map(([k, es]) => (
          <div key={k} className={`viene-dia${k === "vencido" ? " vencido" : k === hoy ? " hoy" : ""}`}>
            <div className="viene-t">{titulo(k)}</div>
            {es.map((e, i) => (
              <Link key={i} href={`/proyectos/${e.p.id}`} className={`viene-item ${TIPO[e.tipo][1]}`}>
                <span className="viene-tipo">{TIPO[e.tipo][0]}</span>
                <div className="viene-c">
                  <div className="viene-q">{e.tipo === "entrega" ? e.p.title : e.t}</div>
                  <div className="viene-s">
                    {e.quien && <span className="logro-q"><i>{inicial(e.quien)}</i>{e.quien}</span>}
                    {e.tipo !== "entrega" && <span className="viene-p">{e.p.title}</span>}
                    {k === "vencido" && <span className="vencida">venció el {fechaCorta(e.fecha)}</span>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
