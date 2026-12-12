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

type Item = { id: number; title: string; quien: string | null; texto: string | null; dia: string; pasos?: string[]; avances?: string[]; empujes?: number };

/** Lee el texto de un cambio de estado: "En curso → Hecho: nota" */
function leerCambio(body: string) {
  const m = body.match(/^(.+?) → ([^:(]+?)(?:\s*\(.*?\))?(?::\s*(.*))?$/);
  return m ? { desde: m[1].trim(), hasta: m[2].trim(), nota: m[3]?.trim() || null } : null;
}
const LETRAS = ["L", "M", "M", "J", "V"];

export function HechoSemana({ movs, proyectos, tz, desde, hasta }: { movs: Movimiento[]; proyectos: Proyecto[]; tz: string; desde: string; hasta: string }) {
  const proy = new Map(proyectos.map((p) => [p.id, p]));
  const entregados = new Map<number, Item>(), arrancaron = new Map<number, Item>(), retomados = new Map<number, Item>();
  const archivados = new Map<number, Item>(), nuevos = new Map<number, Item>(), avances = new Map<number, Item>();
  const base = (m: Movimiento): Item => ({ id: m.project_id, title: m.project_title, quien: proy.get(m.project_id)?.owner_name ?? null, texto: null, dia: diaDe(m.created_at, tz) });
  const porDia = [0, 0, 0, 0, 0];
  let pasosHechos = 0, novedades = 0;

  // Los movimientos vienen del más nuevo al más viejo
  for (const m of movs) {
    const dow = new Date(localParts(new Date(m.created_at), tz).ymd + "T12:00:00Z").getUTCDay();
    if (dow >= 1 && dow <= 5 && !(m.type === "decision" && m.body.startsWith("Se creó"))) porDia[dow - 1]++;
    if (m.type === "decision") {
      if (m.body.startsWith("Se creó")) { if (!nuevos.has(m.project_id)) nuevos.set(m.project_id, base(m)); continue; }
      const c = leerCambio(m.body);
      if (!c) continue;
      const it = { ...base(m), texto: c.nota };
      if (c.hasta === "Hecho" || c.hasta === "En medición" || c.hasta === "Rodaje") { if (!entregados.has(m.project_id)) entregados.set(m.project_id, it); }
      else if (c.hasta === "En curso") { const dest = c.desde === "Sin movimiento" ? retomados : arrancaron; if (!dest.has(m.project_id)) dest.set(m.project_id, it); }
      else if (c.hasta === "Archivado") { if (!archivados.has(m.project_id)) archivados.set(m.project_id, it); }
    } else if (m.type === "avance" || m.type === "empuje") {
      const a = avances.get(m.project_id) ?? { ...base(m), pasos: [], avances: [], empujes: 0 };
      if (m.type === "empuje") { a.empujes!++; novedades++; }
      else if (m.body.startsWith("Paso hecho: ")) { a.pasos!.push(m.body.slice(12)); pasosHechos++; }
      else { a.avances!.push(m.body); novedades++; }
      avances.set(m.project_id, a);
    } else if (m.type === "nota") novedades++;
  }
  // Cada proyecto aparece una sola vez, en lo más importante que le pasó (y se lleva sus pasos hechos)
  const sumar = (dest: Map<number, Item>) => { for (const [id, it] of dest) { const a = avances.get(id); if (a) { it.pasos = a.pasos; it.avances = a.avances; avances.delete(id); } } };
  sumar(entregados);
  for (const id of entregados.keys()) { arrancaron.delete(id); retomados.delete(id); nuevos.delete(id); }
  sumar(arrancaron); sumar(retomados);
  for (const id of [...arrancaron.keys(), ...retomados.keys()]) nuevos.delete(id);
  for (const it of [...arrancaron.values(), ...retomados.values()]) {
    const p = proy.get(it.id);
    if (!it.texto && !it.avances?.length && p?.next_step) it.texto = `Paso actual: ${p.next_step}`;
  }

  const nE = entregados.size, nA = arrancaron.size + retomados.size, nV = avances.size;
  const vacio = !nE && !nA && !nV && !archivados.size && !nuevos.size;
  const max = Math.max(1, ...porDia);
  const hoyDow = new Date(localParts(new Date(), tz).ymd + "T12:00:00Z").getUTCDay();
  const frase = [nE && `se ${nE === 1 ? "entregó" : "entregaron"} ${plural(nE, "proyecto", "proyectos")}`,
    nA && `${nA === 1 ? "arrancó" : "arrancaron"} ${nA}`, nV && `${nV === 1 ? "avanzó" : "avanzaron"} ${nV}`].filter(Boolean) as string[];

  return (
    <section className="tarjeta semana">
      <div className="semana-cab">
        <div>
          <h2 className="h-sec">¿Qué se hizo esta semana?</h2>
          <div className="semana-rango">{fechaDia(desde)} a {fechaDia(hasta)}</div>
        </div>
        <Link href="/proyectos?v=movimientos&m=todo&p=7d" className="semana-link">Ver el detalle →</Link>
      </div>

      <div className="semana-top">
        <div className="semana-stats">
          <div className="sstat verde"><span className="sstat-i">✓</span><b>{nE}</b><em>{nE === 1 ? "entregado" : "entregados"}</em></div>
          <div className="sstat azul"><span className="sstat-i">▶</span><b>{nA}</b><em>{nA === 1 ? "arrancó" : "arrancaron"}</em></div>
          <div className="sstat"><span className="sstat-i">☑</span><b>{pasosHechos}</b><em>{pasosHechos === 1 ? "paso hecho" : "pasos hechos"}</em></div>
          <div className="sstat"><span className="sstat-i">↗</span><b>{novedades}</b><em>{novedades === 1 ? "novedad" : "novedades"}</em></div>
        </div>
        <div className="semana-dias" aria-label="Actividad por día">
          {porDia.map((n, k) => (
            <div key={k} className={`sdia${k + 1 === hoyDow ? " hoy" : ""}${k + 1 > hoyDow && hoyDow >= 1 && hoyDow <= 5 ? " futuro" : ""}`} title={`${n} movimientos`}>
              <em>{n || ""}</em><div><span style={{ height: `${Math.max(n ? 12 : 4, (n / max) * 100)}%` }} /></div><b>{LETRAS[k]}</b>
            </div>
          ))}
        </div>
      </div>

      {vacio ? (
        <p className="semana-vacio">Todavía no hay novedades esta semana. Lo que se entregue, arranque o avance desde el lunes aparece acá.</p>
      ) : (
        <div className="semana-cuerpo">
          {frase.length > 0 && <p className="semana-frase">Esta semana {frase.length > 1 ? frase.slice(0, -1).join(", ") + " y " + frase.at(-1) : frase[0]}.</p>}
          <Grupo tono="verde" icono="✓" titulo="Se entregó" items={[...entregados.values()]} />
          <Grupo tono="azul" icono="▶" titulo="Arrancó" items={[...arrancaron.values()]} />
          <Grupo tono="ambar" icono="↻" titulo="Se retomó" items={[...retomados.values()]} />
          <Grupo tono="verde-suave" icono="↗" titulo="Avanzó" items={[...avances.values()]} />
          <Grupo tono="gris" icono="■" titulo="Se archivó" items={[...archivados.values()]} />
          {nuevos.size > 0 && <p className="semana-nuevos"><b>Se sumaron a la cola:</b> {[...nuevos.values()].map((n) => n.title).join(" · ")}</p>}
        </div>
      )}
    </section>
  );
}

function Grupo({ tono, titulo, icono, items }: { tono: string; titulo: string; icono: string; items: Item[] }) {
  if (!items.length) return null;
  return (
    <div className={`sgrupo ${tono}`}>
      <div className="sgrupo-t">{titulo}<span>{items.length}</span></div>
      {items.map((it) => {
        const lineas = [...(it.avances ?? []).slice(0, 2)];
        return (
          <Link key={it.id} href={`/proyectos?ver=${it.id}`} className="slogro">
            <span className="slogro-i">{icono}</span>
            <div className="slogro-c">
              <div className="slogro-cab">
                <b>{it.title}</b>
                <span className="slogro-q">{it.quien && <><i>{inicial(it.quien)}</i>{it.quien} · </>}{it.dia}</span>
              </div>
              {it.texto && <div className="slogro-t">{it.texto}</div>}
              {lineas.map((l, k) => <div key={k} className="slogro-t">{l}</div>)}
              {(it.pasos?.length ?? 0) > 0 && (
                <div className="slogro-pasos">
                  {it.pasos!.slice(0, 3).map((x, k) => <span key={k}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{x}</span>)}
                  {it.pasos!.length > 3 && <span className="mas">+{it.pasos!.length - 3} pasos más</span>}
                </div>
              )}
              {!it.texto && !lineas.length && !it.pasos?.length && (it.empujes ?? 0) > 0 && <div className="slogro-t tenue">Se hizo seguimiento ({plural(it.empujes!, "empuje", "empujes")}).</div>}
            </div>
          </Link>
        );
      })}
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
