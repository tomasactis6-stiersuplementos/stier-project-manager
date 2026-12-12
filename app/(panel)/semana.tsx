// Piezas del Resumen, pensado para leerse de un vistazo (por ejemplo, Seba entrando un viernes).
import Link from "next/link";
import type { Movimiento as Mov, Proyecto } from "../../lib/proyectos";
import { localParts } from "../../lib/time";
import { fechaCorta, fechaDia, diasHasta, relativo } from "./ui";

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const diaDe = (d: Date | string, tz: string) => DIAS[new Date(localParts(new Date(d), tz).ymd + "T12:00:00Z").getUTCDay()];
export const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;
const inicial = (s: string | null | undefined) => (s ?? "?").charAt(0).toUpperCase();

export type Logro = { id: number; title: string; quien: string | null; area: string | null; texto: string | null; dia: string; pasos: number; tipo: "entrego" | "arranco" | "retomo" | "avanzo" | "archivo" };

/** Lee el texto de un cambio de estado: "En curso → Hecho: nota" */
function leerCambio(body: string) {
  const m = body.match(/^(.+?) → ([^:(]+?)(?:\s*\(.*?\))?(?::\s*(.*))?$/);
  return m ? { desde: m[1].trim(), hasta: m[2].trim(), nota: m[3]?.trim() || null } : null;
}

/** Ordena lo que pasó en la semana: cada proyecto una sola vez, en lo más importante que le pasó */
export function analizarSemana(movs: Mov[], proyectos: Proyecto[], tz: string) {
  const proy = new Map(proyectos.map((p) => [p.id, p]));
  const logros = new Map<number, Logro>();
  const peso: Record<Logro["tipo"], number> = { entrego: 5, arranco: 4, retomo: 3, archivo: 2, avanzo: 1 };
  const porDia = [0, 0, 0, 0, 0];
  const nuevos: string[] = [];
  let pasos = 0, novedades = 0;
  const textoAvance = new Map<number, string>();

  for (const m of movs) { // del más nuevo al más viejo
    const dow = new Date(localParts(new Date(m.created_at), tz).ymd + "T12:00:00Z").getUTCDay();
    const creado = m.type === "decision" && m.body.startsWith("Se creó");
    if (dow >= 1 && dow <= 5 && !creado) porDia[dow - 1]++;
    if (creado) { if (!nuevos.includes(m.project_title)) nuevos.push(m.project_title); continue; }
    let tipo: Logro["tipo"] | null = null, texto: string | null = null;
    const esPaso = m.body.startsWith("Paso hecho: ");
    if (m.type === "decision") {
      const c = leerCambio(m.body);
      if (!c) continue;
      texto = c.nota;
      if (["Hecho", "En medición", "Rodaje"].includes(c.hasta)) tipo = "entrego";
      else if (c.hasta === "En curso") tipo = c.desde === "Sin movimiento" ? "retomo" : "arranco";
      else if (c.hasta === "Archivado") tipo = "archivo";
    } else if (m.type === "avance" || m.type === "empuje") {
      tipo = "avanzo";
      if (esPaso) pasos++;
      else { novedades++; if (m.type === "avance" && !textoAvance.has(m.project_id)) textoAvance.set(m.project_id, m.body); }
    } else if (m.type === "nota") novedades++;
    if (!tipo) continue;
    const p = proy.get(m.project_id);
    const prev = logros.get(m.project_id);
    if (!prev) {
      logros.set(m.project_id, { id: m.project_id, title: m.project_title, quien: p?.owner_name ?? null, area: p?.area_name ?? null, texto, dia: diaDe(m.created_at, tz), pasos: esPaso ? 1 : 0, tipo });
    } else {
      if (esPaso) prev.pasos++;
      if (peso[tipo] > peso[prev.tipo]) { prev.tipo = tipo; prev.texto = texto ?? prev.texto; prev.dia = diaDe(m.created_at, tz); }
    }
  }
  for (const l of logros.values()) {
    if (!l.texto && l.tipo !== "entrego") l.texto = textoAvance.get(l.id) ?? null;
    const p = proy.get(l.id);
    if (!l.texto && (l.tipo === "arranco" || l.tipo === "retomo") && p?.next_step) l.texto = `Paso actual: ${p.next_step}`;
  }
  const lista = [...logros.values()];
  return {
    entregados: lista.filter((l) => l.tipo === "entrego"),
    movimiento: lista.filter((l) => l.tipo !== "entrego").sort((a, b) => peso[b.tipo] - peso[a.tipo]),
    porDia, pasos, novedades, nuevos,
  };
}

const LETRAS = ["L", "M", "M", "J", "V"];
export function TiraDias({ porDia, hoyDow }: { porDia: number[]; hoyDow: number }) {
  const max = Math.max(1, ...porDia);
  return (
    <div className="tira" aria-label="Movimientos por día">
      {porDia.map((n, k) => {
        const futuro = hoyDow >= 1 && hoyDow <= 5 && k + 1 > hoyDow;
        return (
          <div key={k} className={`tira-d${k + 1 === hoyDow ? " hoy" : ""}${futuro ? " futuro" : ""}`} title={futuro ? "" : plural(n, "movimiento", "movimientos")}>
            <div><span style={{ height: futuro ? 0 : `${Math.max(n ? 14 : 6, (n / max) * 100)}%` }} /></div>
            <b>{LETRAS[k]}</b>
          </div>
        );
      })}
    </div>
  );
}

const TIPO_LOGRO: Record<Logro["tipo"], [string, string]> = {
  entrego: ["Entregado", "verde"], arranco: ["Arrancó", "azul"], retomo: ["Se retomó", "ambar"], avanzo: ["Avanzó", "gris"], archivo: ["Archivado", "gris"],
};

/** Entregas de la semana: tarjetas destacadas */
export function Entregas({ items }: { items: Logro[] }) {
  if (!items.length) return null;
  return (
    <div className="entregas">
      {items.map((l) => (
        <Link key={l.id} href={`/proyectos?ver=${l.id}`} className="entrega">
          <span className="entrega-ok"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
          <div className="entrega-c">
            <div className="entrega-t">{l.title}</div>
            <div className="entrega-s">{l.quien && <><i>{inicial(l.quien)}</i>{l.quien} · </>}entregado el {l.dia}</div>
            {l.texto && <div className="entrega-n">{l.texto}</div>}
          </div>
        </Link>
      ))}
    </div>
  );
}

/** Lo que arrancó, avanzó o se retomó: filas simples */
export function EnMovimiento({ items }: { items: Logro[] }) {
  if (!items.length) return null;
  return (
    <div className="mov-lista">
      {items.map((l) => (
        <Link key={l.id} href={`/proyectos?ver=${l.id}`} className="mov-fila">
          <span className={`mov-tag ${TIPO_LOGRO[l.tipo][1]}`}>{TIPO_LOGRO[l.tipo][0]}</span>
          <div className="mov-c">
            <div className="mov-t">{l.title}</div>
            {l.texto && <div className="mov-n">{l.texto}</div>}
          </div>
          {l.pasos > 0 && <span className="mov-pasos">✓ {plural(l.pasos, "paso", "pasos")}</span>}
          <span className="mov-q">{l.quien && <i title={l.quien}>{inicial(l.quien)}</i>}<em>{l.dia}</em></span>
        </Link>
      ))}
    </div>
  );
}

/** Proyectos en curso como tarjetas con su avance */
export function EnCurso({ proyectos, hoy }: { proyectos: Proyecto[]; hoy: string }) {
  return (
    <div className="curso-grid">
      {proyectos.map((p) => {
        const salud = p.inactivo ? ["Sin movimiento", p.nivel === "critico" ? "rojo" : "ambar"] : p.vencido ? ["Paso vencido", "rojo"] : p.fuera_de_fecha ? ["Fuera de fecha", "rojo"] : ["Al día", "verde"];
        const d = p.due_date ? diasHasta(p.due_date, hoy) : null;
        const pct = p.pasos_total ? (p.pasos_hechos / p.pasos_total) * 100 : 0;
        return (
          <Link key={p.id} href={`/proyectos?ver=${p.id}`} className="curso">
            <div className="curso-cab">
              <span className={`curso-salud ${salud[1]}`}><i />{salud[0]}</span>
              {d !== null && <span className={`curso-entrega${d < 0 ? " rojo" : d <= 3 ? " ambar" : ""}`}>{d < 0 ? `${-d} d tarde` : d === 0 ? "entrega hoy" : `entrega ${relativo(d)}`}</span>}
            </div>
            <div className="curso-t">{p.title}</div>
            {p.pasos_total > 0 ? (
              <div className="curso-barra"><div><span style={{ width: `${pct}%` }} /></div><em>{p.pasos_hechos}/{p.pasos_total}</em></div>
            ) : <div className="curso-barra vacia"><div /><em>sin pasos</em></div>}
            <div className="curso-paso">
              {p.next_step ? <><span className="curso-flecha">→</span><span className="curso-paso-t">{p.next_step}</span></> : <span className="tenue">Sin paso actual</span>}
            </div>
            <div className="curso-pie">
              <span className="curso-q"><i>{inicial(p.owner_name)}</i>{p.owner_name ?? "Sin titular"}</span>
              {p.next_step_owner_name && p.next_step_owner_name !== p.owner_name && <span className="curso-hace">lo hace {p.next_step_owner_name}</span>}
            </div>
          </Link>
        );
      })}
    </div>
  );
}

type Evento = { fecha: string; t: string; quien: string | null; p: Proyecto; tipo: "paso" | "entrega" | "medir" };

/** Agenda corta: lo vencido arriba y después día por día */
export function LoQueViene({ eventos, hoy }: { eventos: Evento[]; hoy: string }) {
  const grupos = new Map<string, Evento[]>();
  for (const e of eventos) { const k = e.fecha < hoy ? "vencido" : e.fecha; grupos.set(k, [...(grupos.get(k) ?? []), e]); }
  const titulo = (k: string) => {
    if (k === "vencido") return "Vencido";
    const d = diasHasta(k, hoy);
    return d === 0 ? "Hoy" : d === 1 ? "Mañana" : fechaDia(k).replace(/\/\d{2}$/, "");
  };
  if (!eventos.length) return <p className="r-vacio">Nada con fecha para los próximos 7 días.</p>;
  return (
    <div className="agenda">
      {[...grupos.entries()].map(([k, es]) => (
        <div key={k} className={`agenda-dia${k === "vencido" ? " vencido" : k === hoy ? " hoy" : ""}`}>
          <div className="agenda-t">{titulo(k)}</div>
          {es.map((e, i) => (
            <Link key={i} href={`/proyectos?ver=${e.p.id}`} className={`agenda-item ag-${e.tipo}`}>
              <i />
              <div>
                <div className="agenda-q">{e.tipo === "entrega" ? <>Entrega: {e.p.title}</> : e.t}</div>
                <div className="agenda-s">{[e.quien, e.tipo !== "entrega" ? e.p.title : null, k === "vencido" ? `venció ${fechaCorta(e.fecha).slice(0, 5)}` : null].filter(Boolean).join(" · ")}</div>
              </div>
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}
