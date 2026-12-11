import fs from "fs";
import path from "path";

type Row = Record<string, any>;
type QueryFn = (sql: string, params?: unknown[]) => Promise<{ rows: Row[] }>;

let client: { query: QueryFn } | null = null;
let ready: Promise<void> | null = null;
const g = globalThis as any;

async function makeClient(): Promise<{ query: QueryFn }> {
  if (g.__stierDb) return g.__stierDb;
  let c: { query: QueryFn };
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
    c = { query: (sql, params) => pool.query(sql, params as any[]) };
    g.__stierClose = () => pool.end();
  } else {
    // Base embebida para desarrollo y pruebas
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.PGLITE_DIR || (process.env.NODE_ENV === "test" ? undefined : "./.pglite");
    const pg = dir ? new PGlite(dir) : new PGlite();
    c = { query: (sql, params) => pg.query(sql, params as any[]) as any };
    g.__stierClose = () => pg.close();
  }
  g.__stierDb = c;
  return c;
}

function loadSchema(): string {
  const p = path.join(process.cwd(), "db", "schema.sql");
  return fs.readFileSync(p, "utf8");
}

async function init() {
  client = await makeClient();
  if (!g.__stierSchemaReady) {
    const stmts = loadSchema().split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
    for (const s of stmts) await client.query(s);
    g.__stierSchemaReady = true;
  }
}

export async function query<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (!ready) ready = init();
  await ready;
  const r = await client!.query(sql, params);
  return r.rows as T[];
}

export async function one<T = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

/** Solo para tests: reinicia la conexión con una base nueva en memoria */
export function __resetForTests() {
  g.__stierDb = undefined;
  g.__stierSchemaReady = false;
  client = null;
  ready = null;
}

/** Cierra la conexión (para scripts de línea de comandos) */
export async function closeDb() {
  if (g.__stierClose) await g.__stierClose();
  __resetForTests();
}
