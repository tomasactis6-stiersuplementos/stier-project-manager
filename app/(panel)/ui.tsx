import type { ReactNode } from "react";

/* ---------- Piezas básicas ---------- */

export function Tarjeta({ titulo, sub, extra, ejemplo, children, cuerpo = true, linea, className = "" }: {
  titulo?: ReactNode; sub?: ReactNode; extra?: ReactNode; ejemplo?: boolean; children?: ReactNode;
  cuerpo?: boolean; linea?: boolean; className?: string;
}) {
  return (
    <section className={`tarjeta${ejemplo ? " ejemplo" : ""} ${className}`}>
      {titulo && (
        <div className={`tarjeta-cab${linea ? " con-linea" : ""}`}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <h3>{titulo}{ejemplo && <span className="etiqueta-ej">Ejemplo</span>}</h3>
            {extra}
          </div>
          {sub && <p>{sub}</p>}
        </div>
      )}
      {cuerpo ? <div className="tarjeta-cuerpo">{children}</div> : children}
    </section>
  );
}

export type Delta = { v: number | null; tipo?: "pct" | "puntos"; mejorBaja?: boolean; vs?: string };

export function Kpis({ items, ejemplo }: { items: { etq: string; val: ReactNode; extra?: ReactNode; delta?: Delta }[]; ejemplo?: boolean }) {
  return (
    <div className={`tarjeta kpis${ejemplo ? " ejemplo" : ""}`} style={{ ["--n" as any]: items.length }}>
      {items.map((k) => (
        <div className="kpi" key={k.etq}>
          <div className="etq">{k.etq}</div>
          <div className="val">{k.val}{k.extra && <small>{k.extra}</small>}</div>
          {k.delta && <DeltaTxt d={k.delta} />}
        </div>
      ))}
    </div>
  );
}

function DeltaTxt({ d }: { d: Delta }) {
  if (d.v === null || !isFinite(d.v)) return <div className="delta">— <span>sin datos para comparar{d.vs ? ` (${d.vs})` : ""}</span></div>;
  const sube = d.v > 0.0005, baja = d.v < -0.0005;
  const bueno = d.mejorBaja ? baja : sube;
  const malo = d.mejorBaja ? sube : baja;
  const txt = d.tipo === "puntos" ? `${Math.abs(d.v * 100).toFixed(1)} pts` : `${Math.abs(d.v * 100).toFixed(0)}%`;
  return <div className={`delta${bueno ? " bien" : malo ? " mal" : ""}`}>{sube ? "▲" : baja ? "▼" : "="} {sube || baja ? txt : "igual"} <span>vs {d.vs ?? "período anterior"}</span></div>;
}

export const cambio = (a: number, b: number) => (b > 0 ? a / b - 1 : a > 0 ? null : 0);
export const cambioPts = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b);

export function Vacio({ icono = "check", titulo, children }: { icono?: "check" | "persona" | "proyecto" | "idea" | "grafico" | "buscar"; titulo: string; children?: ReactNode }) {
  return (
    <div className="vacio">
      <Icono n={icono} />
      <h3>{titulo}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Icono({ n }: { n: string }) {
  const p: Record<string, ReactNode> = {
    check: <><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" /><path d="M9 12l2 2 4-4" /></>,
    persona: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
    carrito: <><path d="M3 4h2l2.4 11h10.2L20 8H6.2" /><circle cx="9" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" /></>,
    grafico: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
    buscar: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
    proyecto: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M8 9h8M8 12.5h8M8 16h5" /></>,
    idea: <><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 00-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0012 3z" /></>,
    mano: <><path d="M8 13V5.5a1.5 1.5 0 013 0V12M11 11V4.5a1.5 1.5 0 013 0V12M14 11.5V6a1.5 1.5 0 013 0v8c0 4-2.5 7-6.5 7-3 0-4.5-1.5-6-4l-2-3.5a1.5 1.5 0 012.5-1.6L8 14" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{p[n]}</svg>
  );
}

export function Numeros({ cols, filas }: { cols: string[]; filas: (string | number)[][] }) {
  return (
    <details className="numeros">
      <summary>Ver los números</summary>
      <table>
        <thead><tr>{cols.map((c, i) => <th key={c} className={i ? "num" : ""}>{c}</th>)}</tr></thead>
        <tbody>{filas.map((f, i) => <tr key={i}>{f.map((v, j) => <td key={j} className={j ? "num" : ""}>{v}</td>)}</tr>)}</tbody>
      </table>
    </details>
  );
}

/* ---------- Gráficos (SVG en el servidor; el tooltip lo maneja Interacciones) ---------- */

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
/** Arma el contenido del tooltip: título y filas [etiqueta, valor, color?] */
export function tip(titulo: string, filas: [string, string | number, string?][]) {
  return `<b>${esc(titulo)}</b>` + filas.map(([l, v, c]) => `<div class="tip-f">${c ? `<i style="background:${c}"></i>` : ""}<span>${esc(l)}</span><b>${esc(v)}</b></div>`).join("");
}

/** Máximo "redondo" divisible en 3 tramos de valor redondo (0, 10, 20, 30…) */
function niceMax(v: number) {
  if (v <= 0) return 3;
  const raw = v / 3;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const r = raw / p;
  const step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * p;
  return step * 3;
}
const fmtCorto = (v: number) => (v >= 1_000_000 ? `${+(v / 1_000_000).toFixed(1)} M` : v >= 1000 ? `${Math.round(v / 1000)} mil` : String(v >= 10 || Number.isInteger(v) ? Math.round(v) : Math.round(v * 10) / 10));

/** Barras verticales con grilla; opcionalmente una línea de % debajo */
export function Barras({ datos, alto = 150, ancho = 760, color = "var(--serie-1)", etiquetaCada, mostrarValor, formato = fmtCorto, tips }: {
  datos: { x: string; y: number }[]; alto?: number; ancho?: number; color?: string; etiquetaCada?: number; mostrarValor?: boolean; formato?: (v: number) => string; tips?: string[];
}) {
  const W = ancho, L = 44, R = 6, T = 14, B = 22;
  const max = niceMax(Math.max(...datos.map((d) => d.y), 0));
  const iw = W - L - R, ih = alto - T - B;
  const bw = iw / Math.max(datos.length, 1);
  const cada = etiquetaCada ?? Math.max(1, Math.ceil(datos.length / 8));
  // Con números chicos (conteos) las marcas van de a 1 para no repetir etiquetas redondeadas
  const ticks = max <= 3 && Number.isInteger(max) ? Array.from({ length: max + 1 }, (_, i) => i) : [0, 1, 2, 3].map((i) => (max * i) / 3);
  return (
    <svg className="graf" viewBox={`0 0 ${W} ${alto}`} role="img">
      {ticks.map((t) => {
        const y = T + ih - (t / max) * ih;
        return <g key={t}><line x1={L} x2={W - R} y1={y} y2={y} stroke="var(--grilla)" /><text x={L - 8} y={y + 4} textAnchor="end">{formato(t)}</text></g>;
      })}
      {datos.map((d, i) => {
        const h = (d.y / max) * ih;
        const x = L + i * bw + bw * 0.12;
        return (
          <g key={i} className="col">
            {tips && <rect className="hit" x={L + i * bw} y={T} width={bw} height={ih} data-tip={tips[i]} />}
            {d.y > 0 && <rect className="barra" x={x} y={T + ih - h} width={bw * 0.76} height={h} rx={2} fill={color} pointerEvents="none" />}
            {mostrarValor && d.y > 0 && <text className="valor" x={x + bw * 0.38} y={T + ih - h - 5} textAnchor="middle">{formato(d.y)}</text>}
            {i % cada === 0 && <text x={L + i * bw + bw / 2} y={alto - 5} textAnchor="middle">{d.x}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** Línea de porcentajes (0–100 %) con puntos; null corta la línea */
export function LineaPct({ datos, alto = 110, color = "var(--serie-1)", tips }: { datos: { x: string; y: number | null }[]; alto?: number; color?: string; tips?: string[] }) {
  const W = 760, L = 44, R = 6, T = 8, B = 8;
  const iw = W - L - R, ih = alto - T - B;
  const bw = iw / Math.max(datos.length, 1);
  const px = (i: number) => L + i * bw + bw / 2;
  const py = (v: number) => T + ih - (v / 100) * ih;
  const tramos: string[] = [];
  let cur = "";
  datos.forEach((d, i) => {
    if (d.y === null) { if (cur) tramos.push(cur); cur = ""; return; }
    cur += `${cur ? "L" : "M"}${px(i)},${py(d.y)}`;
  });
  if (cur) tramos.push(cur);
  return (
    <svg className="graf" viewBox={`0 0 ${W} ${alto}`} role="img">
      {[0, 50, 100].map((t) => <g key={t}><line x1={L} x2={W - R} y1={py(t)} y2={py(t)} stroke="var(--grilla)" /><text x={L - 8} y={py(t) + 4} textAnchor="end">{t}%</text></g>)}
      {tramos.map((d, i) => <path key={i} d={d} fill="none" stroke={color} strokeWidth="1.6" />)}
      {datos.map((d, i) => d.y !== null && <circle key={i} cx={px(i)} cy={py(d.y)} r="3.2" fill={color} pointerEvents="none" />)}
      {tips && datos.map((_, i) => <rect key={`h${i}`} className="hit" x={L + i * bw} y={T} width={bw} height={ih} data-tip={tips[i]} />)}
    </svg>
  );
}

export function BarrasH({ filas, color }: { filas: { etq: string; v: number; total: number; extra?: string; color?: string }[]; color?: string }) {
  return (
    <div className="barras-h">
      {filas.map((f) => (
        <FilaH key={f.etq} f={f} color={color} />
      ))}
    </div>
  );
}
function FilaH({ f, color }: { f: { etq: string; v: number; total: number; extra?: string; color?: string }; color?: string }) {
  const pct = f.total > 0 ? (f.v / f.total) * 100 : 0;
  return (
    <>
      <span>{f.etq}</span>
      <div className="pista"><div className="relleno" style={{ width: `${Math.max(pct, f.v > 0 ? 1.5 : 0)}%`, background: f.color ?? color }} /></div>
      <span className="cant">{f.v}{f.extra && <small> · {f.extra}</small>}</span>
    </>
  );
}

/* ---------- Formatos ---------- */

export const pct = (v: number | null | undefined, dec = 0) => (v === null || v === undefined || !isFinite(v) ? "—" : `${(v * 100).toFixed(dec)}%`);
export const n = (v: number) => new Intl.NumberFormat("es-AR").format(v);
export const pesos = (v: number | string | null | undefined) =>
  "$" + new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(Number(v ?? 0));

/* ---------- Piezas de proyectos ---------- */

/** Ícono de la marca (cuadrado rojo): tablero de proyectos */
export function MarcaIcono() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 4v16M12 4v10M19 4v6" /></svg>;
}

export function Chip({ t, c = "", chico = true }: { t: ReactNode; c?: string; chico?: boolean }) {
  return <span className={`chip${c ? ` ${c}` : ""}${chico ? " chico" : ""}`}>{t}</span>;
}

/** Cuánto hace, en días: "hoy", "ayer", "hace 5 días" */
export const hace = (dias: number | null | undefined) => (dias === null || dias === undefined ? "—" : dias <= 0 ? "hoy" : dias === 1 ? "ayer" : `hace ${dias} días`);

/** Fecha corta "12/12" desde YYYY-MM-DD */
/** Fechas siempre en DD/MM/AA */
export const fechaCorta = (ymd: string | null | undefined) => {
  if (!ymd) return "—";
  const [y, m, d] = ymd.slice(0, 10).split("-");
  return `${d}/${m}/${y.slice(2)}`;
};
const DIAS_SEM = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
/** "jue 18/12/26" */
export const fechaDia = (ymd: string) => `${DIAS_SEM[new Date(ymd.slice(0, 10) + "T12:00:00Z").getUTCDay()]} ${fechaCorta(ymd)}`;
/** Días de hoy a la fecha (negativo si ya pasó) */
export const diasHasta = (ymd: string, hoy: string) => Math.round((Date.parse(ymd.slice(0, 10) + "T12:00:00Z") - Date.parse(hoy + "T12:00:00Z")) / 86400_000);
/** "hoy", "mañana", "en 5 días", "hace 2 días" */
export const relativo = (dias: number) => dias === 0 ? "hoy" : dias === 1 ? "mañana" : dias === -1 ? "ayer" : dias > 0 ? `en ${dias} días` : `hace ${-dias} días`;

/** Línea base → objetivo → real */
export function Resultado({ base, objetivo, real, chip }: { base?: string | null; objetivo?: string | null; real?: string | null; chip?: ReactNode }) {
  return (
    <div className="resultado">
      <div><span>Línea base</span><b className={base ? "" : "falta"}>{base || "Sin dato"}</b></div>
      <i>→</i>
      <div><span>Objetivo</span><b>{objetivo || "—"}</b></div>
      <i>→</i>
      <div><span>Real</span><b>{real || "—"}</b></div>
      {chip && <div className="resultado-chip">{chip}</div>}
    </div>
  );
}
