// Carga personas, proyectos e ideas realistas de STIER para probar el sistema.
// Uso: npm run seed            (solo si la base está vacía)
//      npm run seed -- --force (borra proyectos, ideas y personas, y vuelve a cargar)
import { query, one, closeDb } from "../lib/db";
import { DEFAULT_SETTINGS, saveSettings } from "../lib/settings";
import { localParts } from "../lib/time";

const TZ = DEFAULT_SETTINGS.timezone;
const DAY = 86400_000;
const hace = (dias: number, horas = 0) => new Date(Date.now() - dias * DAY - horas * 3600_000);
const fecha = (dias: number) => localParts(new Date(Date.now() + dias * DAY), TZ).ymd; // dentro de N días (negativo = pasado)

async function main() {
  const force = process.argv.includes("--force");
  const hay = await one<{ n: number }>("SELECT count(*)::int AS n FROM projects");
  if (hay && hay.n > 0 && !force) {
    console.log("La base ya tiene proyectos. Para borrar y volver a cargar: npm run seed -- --force");
    return;
  }
  await query("TRUNCATE project_logs, idea_comments, projects, ideas, people RESTART IDENTITY CASCADE");
  await saveSettings(DEFAULT_SETTINGS);

  const personas: [string, string][] = [
    ["Tomás", "Project Manager"], ["Seba", "Dueño"], ["Valentín", "Programador"], ["Nico", "Paid media"],
    ["Luciano", "Encargado general"], ["Juan", "Ventas por WhatsApp"], ["Fran", "Local y mayoristas"], ["Lucho", "Administración"],
  ];
  const id: Record<string, number> = {};
  for (const [n, r] of personas) id[n] = (await one<{ id: number }>("INSERT INTO people(name, role_label) VALUES ($1,$2) RETURNING id", [n, r]))!.id;

  // ---------- Ideas ----------
  const idea = async (title: string, by: string, dias: number, extra: Record<string, unknown> = {}) => {
    const r = await one<{ id: number }>(
      `INSERT INTO ideas(title, description, submitted_by, created_at, status, estimated_money_impact, decision_note, triaged_at)
       VALUES ($1,$2,$3,$4,coalesce($5,'nueva'),$6,$7,$8) RETURNING id`,
      [title, extra.description ?? null, id[by], hace(dias), extra.status ?? null, extra.impacto ?? null, extra.nota ?? null, extra.triada !== undefined ? hace(extra.triada as number) : null]);
    return r!.id;
  };
  const comentar = (ideaId: number, quien: string, body: string, dias: number) =>
    query("INSERT INTO idea_comments(idea_id, person_id, body, created_at) VALUES ($1,$2,$3,$4)", [ideaId, id[quien], body, hace(dias)]);

  const iRecompra = await idea("Avisar al cliente antes de que se le termine el suplemento", "Seba", 24, { description: "Si compró un pote de creatina de 300 g, a los 50 días le escribimos con un cupón. Que no se vaya a otra tienda.", status: "en_desarrollo", impacto: "alto", triada: 22 });
  const iCoins = await idea("Programa de puntos para que vuelvan a comprar", "Seba", 15, { description: "Como las millas: cada compra suma puntos que se canjean por descuento.", status: "en_cola", impacto: "alto", triada: 13 });
  const iShaker = await idea("Combo creatina + shaker para gimnasios", "Seba", 9, { description: "Vender a los gimnasios un combo con el shaker con su logo. Lo vi en una tienda de Rosario." });
  await comentar(iShaker, "Fran", "Tengo dos gimnasios de Paraná que me preguntaron por algo así.", 8);
  const iMeli = await idea("Abrir tienda oficial en Mercado Libre", "Seba", 2, { description: "Muchos clientes buscan primero ahí. Ver costos y si nos conviene con nuestros precios." });
  const iLed = await idea("Cartel LED en la vidriera del local nuevo", "Fran", 12, { status: "evaluada", impacto: "bajo", triada: 6, nota: "Suma, pero va después de la cartelería frontal." });
  const iTiktok = await idea("Vender por TikTok Shop", "Nico", 30, { status: "descartada", impacto: "medio", triada: 26, nota: "TikTok Shop no está habilitado en Argentina. Lo revisamos cuando abra." });
  await comentar(iTiktok, "Nico", "Lo vi funcionando en México con marcas de suplementos.", 29);
  const iEmbajadores = await idea("Embajadores en gimnasios con cupón propio", "Juan", 20, { status: "pausada", impacto: "medio", triada: 18, nota: "Lo retomamos cuando esté el sistema de clipping: hoy nadie puede seguir las comisiones." });
  await comentar(iEmbajadores, "Seba", "Me gusta, pero que no dependa de Juan para pagar las comisiones a mano.", 19);

  // ---------- Proyectos ----------
  type P = {
    title: string; description?: string; owner?: string; status: string; next?: string; due?: number; dod?: string; impact: string;
    blocker?: string; blockerWith?: string; type?: string; metric?: string; baseline?: string; target?: string; actual?: string; review?: number;
    outcome?: string; note?: string; created: number; started?: number; delivered?: number; closed?: number; updated: number; idea?: number;
    logs?: [string, string, number, string?][];
  };
  const proyectos: P[] = [
    {
      title: "Recontacto de carritos abandonados por bot", owner: "Valentín", status: "en_curso", impact: "alto",
      description: "Pasar de la planilla manual a mensajes automáticos por WhatsApp con cupón según qué tan avanzado quedó el carrito.",
      dod: "n8n manda los mensajes solo, en horario, y el panel atribuye las compras recuperadas.",
      next: "Conectar n8n con la plantilla aprobada en Meta", due: 2, type: "calidad", metric: "Recontactos por semana (después, recompra)", baseline: "0: hoy no se recontacta", review: 40,
      created: 30, started: 21, updated: 1,
      logs: [["decision", "En cola → En curso", 21], ["avance", "Quedó el panel con modo prueba y la decisión de a quién escribir", 12], ["empuje", "Le pedí a Valentín que priorice la conexión con n8n esta semana. Dijo que el jueves la tiene.", 6, "Valentín"], ["avance", "Meta aprobó las dos plantillas de marketing", 1]],
    },
    {
      title: "Recompra a 10 días del fin del suplemento", owner: "Tomás", status: "en_curso", impact: "alto", idea: iRecompra,
      description: "Calcular cuándo se le termina el producto a cada cliente y escribirle 10 días antes con una oferta de recompra.",
      next: "Armar con Fran la tabla de duración por producto", due: -2, type: "plata", metric: "Recompras por mes", target: "+60 recompras",
      created: 22, started: 9, updated: 5,
      logs: [["decision", "Se creó a partir de una idea y quedó en cola", 22], ["decision", "En cola → En curso", 9], ["nota", "La duración sale de la porción diaria. Faltan los packs.", 5]],
    },
    {
      title: "Logística de rótulos de Correo Argentino", owner: "Luciano", status: "en_curso", impact: "medio",
      description: "Generar los rótulos de Correo desde los pedidos de Tiendanube y WhatsApp sin cargarlos a mano.",
      dod: "Los rótulos salen impresos desde el panel de despachos en un clic.",
      blocker: "Correo no habilita la cuenta corporativa: falta la constancia de inscripción actualizada", blockerWith: "Lucho",
      next: "Mandar la constancia a la sucursal de Paraná", due: -5, type: "tiempo", metric: "Minutos por despacho", baseline: "6 minutos", target: "2 minutos", review: 30,
      created: 45, started: 33, updated: 8,
      logs: [["decision", "En cola → En curso", 33], ["avance", "Quedó la exportación de pedidos en el formato de Correo", 20], ["freno", "Se trabó con Lucho: Correo no habilita la cuenta corporativa", 14, "Lucho"], ["empuje", "Le pedí a Lucho la constancia. Me dijo que la saca esa semana.", 12, "Lucho"], ["empuje", "Volví a pedirle a Lucho la constancia. Todavía no la sacó: está con el cierre de mes.", 8, "Lucho"]],
    },
    {
      title: "Mejora de la web stiersuplementos.ar", owner: "Tomás", status: "en_curso", impact: "alto",
      description: "Rediseño de fichas, home y carrito en Tiendanube a partir del benchmark de las tiendas top.",
      dod: "Fichas nuevas en los 30 productos más vendidos y home renovada publicada.",
      next: "Pasarle a Valentín el benchmark de fichas", due: -4, type: "plata", metric: "Conversión de la tienda", baseline: "1,3%", target: "1,8%",
      created: 40, started: 26, updated: 2,
      logs: [["decision", "En cola → En curso", 26], ["avance", "Benchmark terminado: 12 tiendas, 40 patrones", 15], ["avance", "Nueva ficha de creatina publicada", 2]],
    },
    {
      title: "Sistema de comisiones con pozo común", owner: "Tomás", status: "en_curso", impact: "medio",
      description: "Pozo con todas las ventas minoristas y mayoristas, repartido en partes iguales.", dod: "Liquidación de diciembre hecha con el sistema, sin planilla aparte.",
      next: "Revisar con Seba el reparto de noviembre", due: 0, type: "calidad", metric: "Diferencias en la liquidación", baseline: "4 reclamos por mes", target: "0 reclamos",
      created: 20, started: 14, updated: 0,
      logs: [["decision", "En cola → En curso", 14], ["avance", "Primera simulación con los números de octubre", 6], ["avance", "Juan y Fran validaron sus montos", 0]],
    },
    {
      title: "Stier Coins: programa de puntos", owner: "Valentín", status: "cola", impact: "alto", idea: iCoins,
      description: "Backend propio de puntos conectado a Tiendanube: se suman por compra y se canjean como cupón.",
      type: "plata", metric: "Recompra a 90 días", baseline: "18%", target: "25%", created: 13, updated: 13,
      logs: [["decision", "Se creó a partir de una idea y quedó en cola", 13]],
    },
    {
      title: "Landing de Brownies Landerfit", owner: "Nico", status: "cola", impact: "medio", created: 4, updated: 4,
      description: "Prelanding en una página de Tiendanube para la campaña con el publicista.", logs: [["decision", "Se creó y quedó en cola", 4]],
    },
    {
      title: "Packs Fuego: descripciones nuevas", owner: "Tomás", status: "en_medicion", impact: "medio",
      description: "Descripciones HTML con estética fuego para los packs x2 de proteínas.", type: "plata", metric: "Conversión de las fichas de packs", baseline: "0,9%", target: "1,5%", review: 6,
      created: 50, started: 38, delivered: 10, updated: 10,
      logs: [["decision", "En cola → En curso", 38], ["avance", "Publicadas las 6 fichas", 11], ["decision", "En curso → En medición: publicadas las 6 fichas", 10]],
    },
    {
      title: "Landing Modo Noche", owner: "Nico", status: "hecho", impact: "alto",
      description: "Landing del pack para dormir con su campaña en Meta.", type: "plata", metric: "Conversión de la landing", baseline: "1,1%", target: "2%", actual: "2,4%", outcome: "cumplio", review: -14,
      created: 80, started: 66, delivered: 44, closed: 12, updated: 12,
      logs: [["decision", "En cola → En curso", 66], ["decision", "En curso → En medición", 44], ["decision", "En medición → Hecho: superó el objetivo con el ángulo de descanso", 12]],
    },
    {
      title: "Landing del Grupo VIP de WhatsApp", owner: "Valentín", status: "hecho", impact: "medio",
      type: "plata", metric: "Miembros nuevos por semana", baseline: "40", target: "150", actual: "65", outcome: "no_cumplio", note: "Entraron menos de lo esperado: el anuncio se cortó a la semana por presupuesto.", review: -30,
      created: 95, started: 85, delivered: 60, closed: 25, updated: 25,
      logs: [["decision", "En cola → En curso", 85], ["decision", "En curso → En medición", 60], ["decision", "En medición → Hecho: el anuncio se cortó por presupuesto", 25]],
    },
    {
      title: "Rótulos mayoristas por Vía Cargo", owner: "Fran", status: "hecho", impact: "bajo",
      type: "tiempo", metric: "Despachos mayoristas por día", baseline: "8", target: "15", actual: "12", outcome: "parcial", review: -40,
      created: 110, started: 100, delivered: 70, closed: 45, updated: 45,
      logs: [["decision", "En cola → En curso", 100], ["decision", "En curso → Hecho", 45]],
    },
    {
      title: "Desarrollo web para clientes mayoristas", owner: "Valentín", status: "archivado", impact: "medio",
      description: "Armarle la tienda online a los mayoristas como gancho comercial.", created: 60, started: 40, updated: 16,
      logs: [["decision", "En cola → En curso", 40], ["decision", "En curso → Archivado: Seba prefiere no usarlo más como gancho por ahora", 16]],
    },
  ];

  for (const p of proyectos) {
    const r = await one<{ id: number }>(
      `INSERT INTO projects(title, description, owner_id, status, next_step, next_step_due, definition_of_done, money_impact, blocker, blocker_with,
         result_type, metric, baseline, target, actual_result, review_date, result_outcome, outcome_note, created_at, started_at, delivered_at, closed_at, last_update_at, idea_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24) RETURNING id`,
      [p.title, p.description ?? null, p.owner ? id[p.owner] : null, p.status, p.next ?? null, p.due !== undefined ? fecha(p.due) : null,
        p.dod ?? null, p.impact, p.blocker ?? null, p.blockerWith ? id[p.blockerWith] : null, p.type ?? null, p.metric ?? null, p.baseline ?? null,
        p.target ?? null, p.actual ?? null, p.review !== undefined ? fecha(p.review) : null, p.outcome ?? null, p.note ?? null,
        hace(p.created), p.started !== undefined ? hace(p.started) : null, p.delivered !== undefined ? hace(p.delivered) : null,
        p.closed !== undefined ? hace(p.closed) : null, hace(p.updated, p.updated === 0 ? 1 : 0), p.idea ?? null]);
    for (const [type, body, dias, quien] of p.logs ?? []) {
      await query("INSERT INTO project_logs(project_id, type, body, contacted_person_id, created_at) VALUES ($1,$2,$3,$4,$5)",
        [r!.id, type, body, quien ? id[quien] : null, hace(dias, dias === 0 ? 1 : 0)]);
    }
    if (p.idea) await query("UPDATE ideas SET project_id=$1 WHERE id=$2", [r!.id, p.idea]);
  }
  // Fecha de cada proyecto y responsable del próximo paso cuando no es el titular
  const fechas: [string, number, string | null][] = [
    ["Recontacto de carritos abandonados por bot", 20, "Valentín"], ["Recompra a 10 días del fin del suplemento", 35, "Fran"],
    ["Logística de rótulos de Correo Argentino", -3, "Lucho"], ["Mejora de la web stiersuplementos.ar", 45, "Valentín"],
    ["Sistema de comisiones con pozo común", 10, null], ["Stier Coins: programa de puntos", 60, null], ["Landing de Brownies Landerfit", 15, null],
  ];
  for (const [titulo, dias, quien] of fechas) {
    await query("UPDATE projects SET due_date = $1, next_step_owner = $2 WHERE title = $3", [fecha(dias), quien ? id[quien] : null, titulo]);
  }
  // Áreas de ejemplo para los proyectos (el esquema crea el repertorio inicial)
  const asignar: Record<string, string> = {
    "Recontacto de carritos abandonados por bot": "Ventas minoristas", "Recompra a 10 días del fin del suplemento": "Ventas minoristas",
    "Logística de rótulos de Correo Argentino": "Logística", "Mejora de la web stiersuplementos.ar": "Web y sistemas",
    "Sistema de comisiones con pozo común": "Administración", "Stier Coins: programa de puntos": "Web y sistemas",
    "Landing de Brownies Landerfit": "Marketing", "Packs Fuego: descripciones nuevas": "Marketing", "Landing Modo Noche": "Marketing",
    "Rótulos mayoristas por Vía Cargo": "Mayoristas", "Desarrollo web para clientes mayoristas": "Mayoristas",
  };
  for (const [titulo, area] of Object.entries(asignar)) {
    await query("UPDATE projects SET area_id = (SELECT id FROM areas WHERE name = $1) WHERE title = $2", [area, titulo]);
  }
  // El próximo paso de cada proyecto pasa a ser su primer paso; se suman algunos pasos siguientes de ejemplo
  await query(`INSERT INTO project_steps(project_id, text, owner_id, due_date, position)
    SELECT p.id, p.next_step, p.next_step_owner, p.next_step_due, 0 FROM projects p
    WHERE p.next_step IS NOT NULL AND NOT EXISTS (SELECT 1 FROM project_steps st WHERE st.project_id = p.id)`);
  const siguientes: Record<string, string[]> = {
    "Mejora de la web stiersuplementos.ar": ["Rediseñar las 10 fichas más vendidas", "Renovar la home", "Publicar y revisar con Seba"],
    "Recontacto de carritos abandonados por bot": ["Probar el flujo con 20 carritos", "Dejarlo andando todos los días"],
  };
  for (const [titulo, pasos] of Object.entries(siguientes)) {
    for (const [i, x] of pasos.entries()) {
      await query(`INSERT INTO project_steps(project_id, text, position) SELECT id, $2, $3 FROM projects WHERE title = $1`, [titulo, x, i + 1]);
    }
  }
  console.log(`Listo: ${personas.length} personas, ${proyectos.length} proyectos y 7 ideas.`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => closeDb());
