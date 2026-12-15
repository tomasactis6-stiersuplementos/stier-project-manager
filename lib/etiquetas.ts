// Textos y colores de estados, fases, tipos. Un solo lugar para que todas las vistas hablen igual.
export const ESTADOS = ["cola", "en_curso", "en_medicion", "hecho", "archivado"] as const;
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
  en_curso: ["En curso", "verde"],
  en_medicion: ["Rodaje", "azul"],
  hecho: ["Hecho", ""],
  archivado: ["Archivado", ""],
};
export const FASE_LABEL: Record<Fase, string> = { definiendo: "Definiendo", ejecutando: "Ejecutando", probando: "Probando" };
export const IMPACTO_LABEL: Record<Impacto, string> = { alto: "Alto", medio: "Medio", bajo: "Bajo" };
export const TIPO_RESULTADO_LABEL: Record<string, string> = { plata: "Plata", tiempo: "Tiempo", calidad: "Calidad" };
export const RESULTADO_LABEL: Record<ResultadoFinal, [string, string]> = {
  cumplio: ["Cumplió", "verde"],
  parcial: ["Parcial", "ambar"],
  no_cumplio: ["No cumplió", "rojo"],
  sin_medicion: ["Entregado sin medir", ""],
};
export const LOG_LABEL: Record<TipoLog, [string, string]> = {
  avance: ["Avance", "verde"],
  empuje: ["Empuje", ""],
  freno: ["Freno", "rojo-p"],
  decision: ["Movimiento", "gris"],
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

/** Texto del botón para mover a cada estado */
export const ACCION_LABEL: Record<Estado, string> = {
  cola: "Mandar a la cola",
  en_curso: "Pasar a en curso",
  en_medicion: "Pasar a rodaje",
  hecho: "Marcar hecho",
  archivado: "Archivar",
};

/** Plural para los filtros de ideas */
export const IDEA_PLURAL: Record<EstadoIdea, string> = { nueva: "Nuevas", evaluada: "Evaluadas", en_cola: "En cola", en_desarrollo: "En desarrollo", pausada: "Pausadas", descartada: "Descartadas" };

export const lbl = <T extends string>(m: Record<T, string | [string, string]>, k: string | null | undefined, def = "—") => {
  if (!k) return def;
  const v = (m as Record<string, string | [string, string]>)[k];
  return v === undefined ? k : Array.isArray(v) ? v[0] : v;
};

/** Columna del tablero de ideas: Idea / En evaluación / Aprobada (ya es proyecto) / Archivada */
export const columnaIdea = (s: string) => (s === "nueva" ? "idea" : s === "evaluada" ? "evaluacion" : s === "en_cola" || s === "en_desarrollo" ? "aprobada" : "archivada");
