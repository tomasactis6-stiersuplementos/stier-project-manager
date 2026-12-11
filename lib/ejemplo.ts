// Datos de ejemplo para ver cómo quedan los gráficos de Resultados antes de que haya proyectos cerrados
import type { Resultados } from "./resultados";
import { buckets, type Gran } from "./periodos";

function rnd(seed: number) { let x = seed; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; }

export function resultadosEjemplo(from: Date, to: Date, tz: string, gran: Gran = "semana"): Resultados {
  const r = rnd(Math.floor(from.getTime() / 86400_000) || 7);
  const dias = Math.max(1, (to.getTime() - from.getTime()) / 86400_000);
  const porDia = 0.18;
  const serie = buckets(from, to, gran, tz).map((b) => {
    const largo = gran === "dia" ? 1 : gran === "semana" ? 7 : 30;
    const cerrados = Math.round(largo * porDia * (0.4 + r() * 1.3));
    return { ...b, cerrados, entregados: cerrados + Math.round(r() * 1.4) };
  });
  const cerrados = serie.reduce((a, b) => a + b.cerrados, 0);
  const entregados = serie.reduce((a, b) => a + b.entregados, 0);
  const cumplio = Math.round(cerrados * 0.55), parcial = Math.round(cerrados * 0.22), sin = Math.round(cerrados * 0.08);
  const no = Math.max(0, cerrados - cumplio - parcial - sin);
  const medidos = cumplio + parcial + no;
  return {
    cerrados, entregados, dias_entrega: 16 + r() * 9, medidos, cumplieron: cumplio,
    pct_cumplio: medidos ? cumplio / medidos : null, empujes: Math.round(dias * 0.9),
    serie, outcomes: { cumplio, parcial, no_cumplio: no, sin_medicion: sin },
    porImpacto: [
      { impacto: "alto", total: 14, cerrados: Math.round(cerrados * 0.4) },
      { impacto: "medio", total: 17, cerrados: Math.round(cerrados * 0.4) },
      { impacto: "bajo", total: 8, cerrados: Math.round(cerrados * 0.2) },
    ],
  };
}

/** Filas de ejemplo para la tabla de esperado contra real */
export const TABLA_EJEMPLO = [
  { id: 0, title: "Recontacto de carritos por bot", status: "en_medicion", metric: "Facturación recuperada por mes", baseline: "$0", target: "$1.500.000", actual_result: null, result_outcome: null, review_date: "2027-01-15" },
  { id: 0, title: "Landing Modo Noche", status: "cerrado", metric: "Conversión de la landing", baseline: "1,1%", target: "2%", actual_result: "2,4%", result_outcome: "cumplio", review_date: "2026-11-10" },
  { id: 0, title: "Rótulos automáticos de Correo", status: "cerrado", metric: "Minutos por despacho", baseline: "6 min", target: "2 min", actual_result: "3 min", result_outcome: "parcial", review_date: "2026-11-28" },
  { id: 0, title: "Grupo VIP de WhatsApp", status: "cerrado", metric: "Miembros nuevos por semana", baseline: "40", target: "150", actual_result: "60", result_outcome: "no_cumplio", review_date: "2026-10-30" },
];
