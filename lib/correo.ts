// Envío de mails con Resend (solo fetch, sin dependencias). Si falta RESEND_API_KEY, no envía y lo informa.
import type { datosSemana } from "./semana";

type Datos = Awaited<ReturnType<typeof datosSemana>>;

export const correoConfigurado = () => Boolean(process.env.RESEND_API_KEY);
export const listaMails = (s: string) => s.split(/[,;\s]+/).map((x) => x.trim()).filter((x) => /.+@.+\..+/.test(x));

export async function enviarMail(para: string[], asunto: string, html: string): Promise<{ ok: boolean; motivo?: string }> {
  if (!para.length) return { ok: false, motivo: "No hay destinatarios cargados en Configuración." };
  if (!process.env.RESEND_API_KEY) return { ok: false, motivo: "Falta la variable RESEND_API_KEY en Vercel." };
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.RESEND_FROM || "STIER Proyectos <onboarding@resend.dev>", to: para, subject: asunto, html }),
  });
  if (!r.ok) return { ok: false, motivo: `Resend respondió ${r.status}: ${(await r.text()).slice(0, 200)}` };
  return { ok: true };
}

const esc = (s: string | null | undefined) => (s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fila = (izq: string, der = "") => `<tr><td style="padding:10px 0;border-top:1px solid #eee;font-size:14px;color:#111">${izq}</td><td style="padding:10px 0;border-top:1px solid #eee;font-size:12px;color:#888;text-align:right;white-space:nowrap">${der}</td></tr>`;
const seccion = (titulo: string, filas: string) => filas ? `<h3 style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#888;margin:26px 0 4px">${titulo}</h3><table width="100%" cellspacing="0" cellpadding="0">${filas}</table>` : "";
const marco = (cuerpo: string) => `<div style="background:#f4f4f2;padding:24px 12px;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;padding:26px 26px 20px">${cuerpo}<p style="font-size:11px;color:#aaa;margin:26px 0 0">STIER · Proyectos</p></div></div>`;

/** Mail del viernes: el titular, los números y lo que se hizo */
export function htmlResumen(d: Datos, link: string) {
  const { sem } = d;
  const numeros = [
    [sem.entregados.length, sem.entregados.length === 1 ? "entregado" : "entregados"], [sem.pasos, sem.pasos === 1 ? "paso hecho" : "pasos hechos"],
    [`${d.enCurso.length}/${d.s.wip_limit}`, "en curso"], [d.nuevas.length, d.nuevas.length === 1 ? "idea esperando" : "ideas esperando"],
  ].map(([n, t]) => `<td style="padding:12px 8px;text-align:center;background:#f7f7f5;border-radius:10px"><div style="font-size:24px;font-weight:700;color:#111">${n}</div><div style="font-size:12px;color:#777">${t}</div></td>`).join('<td style="width:8px"></td>');
  const etq: Record<string, string> = { arranco: "Arrancó", retomo: "Se retomó", avanzo: "Avanzó", archivo: "Archivado" };
  return marco(`
    <div style="font-size:12px;color:#999">Semana del ${esc(d.rangoSemana)}</div>
    <h1 style="font-size:22px;line-height:1.25;color:#111;margin:6px 0 10px">${esc(d.titular)}</h1>
    <div style="display:inline-block;font-size:12px;font-weight:600;padding:4px 10px;border-radius:12px;${d.mirar.length ? "background:#fff4e0;color:#a26a00" : "background:#e6f7ee;color:#1d8a4e"}">${esc(d.estadoGeneral)}</div>
    <table width="100%" cellspacing="0" cellpadding="0" style="margin-top:18px"><tr>${numeros}</tr></table>
    ${seccion("Se entregó", sem.entregados.map((l) => fila(`<b>✓ ${esc(l.title)}</b>${l.texto ? `<div style="font-size:13px;color:#777;margin-top:2px">${esc(l.texto)}</div>` : ""}`, `${esc(l.quien)} · ${l.dia}`)).join(""))}
    ${seccion("En movimiento", sem.movimiento.map((l) => fila(`<span style="font-size:12px;color:#3a7bd5;font-weight:600">${etq[l.tipo]}</span> &nbsp;<b>${esc(l.title)}</b>${l.texto ? `<div style="font-size:13px;color:#777;margin-top:2px">${esc(l.texto)}</div>` : ""}`, `${esc(l.quien)} · ${l.dia}`)).join(""))}
    ${seccion("Para mirar", d.mirar.map((m) => fila(`<b>${esc(m.t)}</b><div style="font-size:13px;color:${m.c === "rojo" ? "#c0392b" : "#a26a00"};margin-top:2px">${esc(m.d)}</div>`)).join(""))}
    <p style="margin:26px 0 0"><a href="${link}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:11px 18px;border-radius:10px;font-size:14px;font-weight:600">Ver el resumen completo</a></p>`);
}

/** Aviso de la mañana: pasos vencidos o de hoy, y proyectos quietos */
export function htmlAvisos(d: Datos, link: string) {
  const hoyYVencidos = d.agenda.filter((e) => e.fecha <= d.hoy);
  if (!hoyYVencidos.length && !d.mirar.length) return null;
  return marco(`
    <h1 style="font-size:20px;color:#111;margin:0 0 6px">Para hoy</h1>
    <div style="font-size:13px;color:#888">Lo vencido o que vence hoy, y lo que está trabado.</div>
    ${seccion("Vence hoy o ya venció", hoyYVencidos.map((e) => fila(`<b>${esc(e.tipo === "entrega" ? `Entrega: ${e.p.title}` : e.t)}</b><div style="font-size:13px;color:#777;margin-top:2px">${esc(e.p.title)}${e.quien ? ` · ${esc(e.quien)}` : ""}</div>`, e.fecha < d.hoy ? '<span style="color:#c0392b">vencido</span>' : "hoy")).join(""))}
    ${seccion("Para mirar", d.mirar.map((m) => fila(`<b>${esc(m.t)}</b><div style="font-size:13px;color:${m.c === "rojo" ? "#c0392b" : "#a26a00"};margin-top:2px">${esc(m.d)}</div>`)).join(""))}
    <p style="margin:24px 0 0"><a href="${link}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:10px 16px;border-radius:10px;font-size:14px;font-weight:600">Abrir el tablero</a></p>`);
}
