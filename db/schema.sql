-- Esquema del sistema de gestión de proyectos de STIER (Postgres). Idempotente: se aplica al iniciar.
CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Responsables posibles. No todos usan el sistema.
CREATE TABLE IF NOT EXISTS people (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  role_label TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Áreas de la empresa (repertorio configurable). Opcional en cada proyecto.
CREATE TABLE IF NOT EXISTS areas (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ideas (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  submitted_by INT REFERENCES people(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'nueva',             -- nueva | evaluada | en_cola | en_desarrollo | pausada | descartada
  estimated_money_impact TEXT,                      -- alto | medio | bajo
  decision_note TEXT,                               -- obligatoria si está descartada o pausada
  triaged_at TIMESTAMPTZ,
  project_id INT
);

CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  owner_id INT REFERENCES people(id),               -- titular único, obligatorio para pasar a activo
  status TEXT NOT NULL DEFAULT 'cola',              -- cola | activo | frenado | en_medicion | cerrado | pausado | descartado
  phase TEXT,                                       -- solo activo o frenado: definiendo | ejecutando | probando
  next_step TEXT,
  next_step_due DATE,
  definition_of_done TEXT,
  money_impact TEXT NOT NULL DEFAULT 'medio',       -- alto | medio | bajo
  blocker TEXT,
  blocker_with INT REFERENCES people(id),
  result_type TEXT,                                 -- plata | tiempo | calidad
  metric TEXT,
  baseline TEXT,
  target TEXT,
  actual_result TEXT,
  review_date DATE,
  result_outcome TEXT,                              -- cumplio | parcial | no_cumplio | sin_medicion
  outcome_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  last_update_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  idea_id INT REFERENCES ideas(id)
);
CREATE INDEX IF NOT EXISTS projects_status_idx ON projects(status);

-- Bitácora. Los empujes son la evidencia del seguimiento; los cambios de estado se guardan solos como "decision".
CREATE TABLE IF NOT EXISTS project_logs (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                               -- avance | empuje | freno | decision | nota
  body TEXT NOT NULL,
  contacted_person_id INT REFERENCES people(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_logs_project_idx ON project_logs(project_id, created_at);

CREATE TABLE IF NOT EXISTS idea_comments (
  id SERIAL PRIMARY KEY,
  idea_id INT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  person_id INT REFERENCES people(id),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Migración al modelo simplificado (dic 2026): los estados viejos pasan a los nuevos. Idempotente.
UPDATE projects SET status = 'en_curso' WHERE status IN ('activo', 'frenado');
UPDATE projects SET status = 'hecho' WHERE status = 'cerrado';
UPDATE projects SET status = 'archivado' WHERE status IN ('pausado', 'descartado');
UPDATE projects SET blocker = NULL, blocker_with = NULL WHERE status <> 'en_curso' AND blocker IS NOT NULL;

-- Área opcional de cada proyecto, y un repertorio inicial si todavía no hay ninguna (después se edita en Configuración)
ALTER TABLE projects ADD COLUMN IF NOT EXISTS area_id INT REFERENCES areas(id);
INSERT INTO areas(name)
  SELECT n FROM (VALUES ('Marketing'), ('Ventas minoristas'), ('Mayoristas'), ('Logística'), ('Web y sistemas'), ('Administración')) AS v(n)
  WHERE NOT EXISTS (SELECT 1 FROM areas);

-- Fecha comprometida del proyecto y responsable del próximo paso (puede ser otra persona que el titular)
ALTER TABLE projects ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS next_step_owner INT REFERENCES people(id);

-- Resultados (dic 2026): este sistema mide ejecución. Se anota el resultado esperado al arrancar y, al cerrar,
-- una primera lectura en texto (actual_result) con link opcional al panel de métricas del proyecto.
-- "En medición" se muestra como "Rodaje" (el valor guardado sigue siendo en_medicion).
ALTER TABLE projects ADD COLUMN IF NOT EXISTS expected_result TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS metrics_url TEXT;
UPDATE projects SET expected_result = trim(both ' ' from concat_ws(' ', metric, CASE WHEN target IS NOT NULL THEN '→ ' || target END))
  WHERE expected_result IS NULL AND (metric IS NOT NULL OR target IS NOT NULL);

-- Pasos (checklist) de cada proyecto. Tildar un paso cuenta como avance (queda en el historial).
CREATE TABLE IF NOT EXISTS project_steps (
  id SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT false,
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  done_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS project_steps_project ON project_steps(project_id, position);

-- Pasos y próximo paso unificados (dic 2026): cada paso puede tener responsable y fecha (opcionales).
-- El "paso actual" es el primer paso sin tildar; se copia a projects.next_step* para tarjetas, reglas y resúmenes.
ALTER TABLE project_steps ADD COLUMN IF NOT EXISTS owner_id INT REFERENCES people(id);
ALTER TABLE project_steps ADD COLUMN IF NOT EXISTS due_date DATE;
INSERT INTO project_steps(project_id, text, owner_id, due_date, position)
  SELECT p.id, p.next_step, p.next_step_owner, p.next_step_due, 0 FROM projects p
  WHERE p.next_step IS NOT NULL AND trim(p.next_step) <> '' AND NOT EXISTS (SELECT 1 FROM project_steps st WHERE st.project_id = p.id);

-- "Esperando a alguien" (dic 2026): un proyecto en curso que espera a una persona o proveedor no cae en "sin movimiento".
ALTER TABLE projects ADD COLUMN IF NOT EXISTS waiting_on TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS waiting_since TIMESTAMPTZ;
-- Orden manual de la cola: la de arriba es la próxima en arrancar.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS queue_position INT;
