import { query, one } from "./db";

export type Settings = {
  wip_limit: number;           // máximo de proyectos activos + frenados
  aging_warning_days: number;  // días sin actualizar para marcar advertencia (ámbar)
  aging_critical_days: number; // días sin actualizar para marcar crítico (rojo)
  idea_triage_days: number;    // días que puede esperar una idea sin respuesta
  timezone: string;
};

export const DEFAULT_SETTINGS: Settings = {
  wip_limit: 5,
  aging_warning_days: 4,
  aging_critical_days: 7,
  idea_triage_days: 7,
  timezone: "America/Argentina/Buenos_Aires",
};

export async function getSettings(): Promise<Settings> {
  const row = await one<{ value: Partial<Settings> }>("SELECT value FROM kv WHERE key = 'settings'");
  return { ...DEFAULT_SETTINGS, ...(row?.value ?? {}) };
}

export async function saveSettings(s: Partial<Settings>): Promise<Settings> {
  const merged = { ...(await getSettings()), ...s };
  await query(
    `INSERT INTO kv(key, value, updated_at) VALUES ('settings', $1, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify(merged)]
  );
  return merged;
}
