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
    puntualidad: { a_tiempo: Math.round(entregados * 0.68), tarde: Math.round(entregados * 0.22), sin_fecha: Math.max(0, entregados - Math.round(entregados * 0.68) - Math.round(entregados * 0.22)) },
    porImpacto: [
      { impacto: "alto", total: 14, cerrados: Math.round(cerrados * 0.4) },
      { impacto: "medio", total: 17, cerrados: Math.round(cerrados * 0.4) },
      { impacto: "bajo", total: 8, cerrados: Math.round(cerrados * 0.2) },
    ],
  };
}

/** Filas de ejemplo para la tabla de resultado esperado y primera lectura */
export const TABLA_EJEMPLO = [
  { id: 0, title: "Recontacto de carritos por bot", status: "en_medicion", expected_result: "Que los carritos abandonados se recontacten solos todos los días", actual_result: null, metrics_url: null, owner_name: "Valentín" },
  { id: 0, title: "Landing Modo Noche", status: "hecho", expected_result: "Una landing propia que venda el pack sin pasar por WhatsApp", actual_result: "Funciona y vende sola; la conversión se sigue en el panel de Meta", metrics_url: "https://business.facebook.com", owner_name: "Nico" },
  { id: 0, title: "Rótulos automáticos de Correo", status: "hecho", expected_result: "Despachar sin cargar rótulos a mano", actual_result: "Funciona; Luciano lo usa todos los días", metrics_url: null, owner_name: "Luciano" },
];
