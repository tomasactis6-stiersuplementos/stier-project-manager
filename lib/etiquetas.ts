// Textos y colores de estados, fases, tipos. Un solo lugar para que todas las vistas hablen igual.
export const ESTADOS = ["cola", "activo", "frenado", "en_medicion", "cerrado", "pausado", "descartado"] as const;
export type Estado = (typeof ESTADOS)[number];
export const FASES = ["definiendo", "ejecutando", "probando"] as const;
export type Fase = (typeof FASES)[number];
export const IMPACTOS = ["alto", "medio", "bajo"] as const;
export type Impacto = (typeof IMPACTOS)[number];
export const TIPOS_RESULTADO = ["plata", "tiempo", "calidad"] as const;
export const RESULTADOS = ["cumplio", "parcial", "no_cumplio", "sin_medicion"] as const;
export type ResultadoFinal = (typeof RESULTADOS)[number];
export const TIPOS_LOG = ["avance", "empuje", "freno", "decision", "nota"] as const;
export type TipoLog = (typeof TIPOS_LOG)[number];
export const ESTADOS_IDEA = ["nueva", "evaluada", "en_cola", "en_desarrollo", "pausada", "descartada"] as const;
export type EstadoIdea = (typeof ESTADOS_IDEA)[number];

/** [texto, color del chip] */
export const ESTADO_LABEL: Record<Estado, [string, string]> = {
  cola: ["En cola", ""],
  activo: ["Activo", "verde"],
  frenado: ["Frenado", "rojo"],
  en_medicion: ["En medición", "azul"],
  cerrado: ["Cerrado", ""],
  pausado: ["Pausado", "ambar"],
  descartado: ["Descartado", ""],
};
export const FASE_LABEL: Record<Fase, string> = { definiendo: "Definiendo", ejecutando: "Ejecutando", probando: "Probando" };
export const IMPACTO_LABEL: Record<Impacto, string> = { alto: "Alto", medio: "Medio", bajo: "Bajo" };
export const TIPO_RESULTADO_LABEL: Record<string, string> = { plata: "Plata", tiempo: "Tiempo", calidad: "Calidad" };
export const RESULTADO_LABEL: Record<ResultadoFinal, [string, string]> = {
  cumplio: ["Cumplió", "verde"],
  parcial: ["Parcial", "ambar"],
  no_cumplio: ["No cumplió", "rojo"],
  sin_medicion: ["Sin medición", ""],
};
export const LOG_LABEL: Record<TipoLog, [string, string]> = {
  avance: ["Avance", "verde"],
  empuje: ["Empuje", ""],
  freno: ["Freno", "rojo-p"],
  decision: ["Decisión", "gris"],
  nota: ["Nota", "gris"],
};
export const IDEA_LABEL: Record<EstadoIdea, [string, string]> = {
  nueva: ["Nueva", "rojo"],
  evaluada: ["Evaluada", ""],
  en_cola: ["En cola", "azul"],
  en_desarrollo: ["En desarrollo", "verde"],
  pausada: ["Pausada", "ambar"],
  descartada: ["Descartada", ""],
};

/** Texto del botón para cada transición */
export const ACCION_LABEL: Record<Estado, string> = {
  cola: "Volver a la cola",
  activo: "Activar",
  frenado: "Marcar frenado",
  en_medicion: "Entregar y medir",
  cerrado: "Cerrar",
  pausado: "Pausar",
  descartado: "Descartar",
};

/** Texto del botón teniendo en cuenta desde dónde se sale */
export function accionLabel(from: Estado, to: Estado) {
  if (to === "activo" && from === "frenado") return "Destrabar";
  if (to === "activo" && from === "en_medicion") return "Volver a activo";
  if (to === "activo" && from === "pausado") return "Retomar";
  if (to === "cola" && from === "descartado") return "Recuperar";
  return ACCION_LABEL[to];
}

/** Plural para los filtros de ideas */
export const IDEA_PLURAL: Record<EstadoIdea, string> = { nueva: "Nuevas", evaluada: "Evaluadas", en_cola: "En cola", en_desarrollo: "En desarrollo", pausada: "Pausadas", descartada: "Descartadas" };

export const lbl = <T extends string>(m: Record<T, string | [string, string]>, k: string | null | undefined, def = "—") => {
  if (!k) return def;
  const v = (m as Record<string, string | [string, string]>)[k];
  return v === undefined ? k : Array.isArray(v) ? v[0] : v;
};
