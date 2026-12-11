# STIER · Proyectos

Sistema interno para seguir los proyectos de STIER: qué está en curso, qué está trabado y con quién, qué ideas tiró el equipo y qué resultado dio cada proyecto contra lo que se esperaba.

Es hermano del panel de [recontacto de carritos](https://github.com/tomasactis6-stiersuplementos/carritos-abandonados): mismo diseño, mismos componentes y mismo login, para que se use como una sección más del CRM (Chatwoot).

**Principio:** actualizar un proyecto tiene que llevar menos de 30 segundos. Si un campo no se usa para decidir algo, no está.

## Qué incluye

- **Resumen** (lo que mira Seba): con filtro de fechas. Avisos de proyectos sin movimiento, pasos vencidos y proyectos fuera de fecha; KPIs; los proyectos en curso ordenados por urgencia; los entregados en el período con qué se logró; la semana (pasos, entregas y revisiones) e ideas.
- **Proyectos:** se abre en el tablero (Cola → En curso → Sin movimiento → En medición → Hecho, más Archivado). También hay lista y movimientos. Al soltar una tarjeta en otra columna aparece un cuadro para anotar el motivo, que queda en el log. Filtro **Para empujar hoy** y filtro por área.
- **Sin movimiento:** columna automática. Caen solos los proyectos en curso con varios días sin novedades y sin un próximo paso con fecha por delante. Arrastrarlos a En curso abre un cuadro opcional para contar cómo se resolvió.
- **Fechas y responsables:** cada proyecto tiene su titular y su fecha de entrega (se piden para pasarlo a en curso). El próximo paso tiene su propio responsable y una fecha opcional.
- **Movimientos:** el log de cambios de estado (o toda la bitácora), agrupado por proyecto y con filtro de fechas.
- **Actualizar** (desde cada fila de la lista o desde el detalle): qué pasó (avance, empuje o nota), próximo paso, quién lo hace y para cuándo, en un solo guardado.
- **Ideas:** cualquiera propone (título y nada más obligatorio) y comenta. Tomás tria: estado, impacto estimado y nota de decisión. Las descartadas y pausadas muestran el motivo en la lista. Una idea se convierte en proyecto con un clic.
- **Resultados:** cerrados por período, tiempo promedio hasta entregar, % que cumplió el objetivo, empujes registrados, cómo salieron los proyectos y la tabla de esperado contra real. Con el interruptor **Ver con datos de ejemplo** para ver los gráficos antes de tener datos.
- **Configuración** (solo admin): límite de proyectos en curso, umbrales de estancamiento, días para responder ideas, personas y áreas.
- **Áreas:** repertorio editable (arranca con Marketing, Ventas minoristas, Mayoristas, Logística, Web y sistemas y Administración). Es opcional en cada proyecto, se ve en la lista, el tablero y el detalle, y se puede filtrar por área.

## Reglas

| Regla | Qué hace |
|---|---|
| Límite en curso | Si hay 5 o más en curso, avisa en ámbar. Es un aviso, no un bloqueo. En medición no cuenta. |
| Mover de estado | Libre entre estados. Archivar pide motivo. Todo movimiento queda en el log. |
| Sin movimiento | Automático: en curso, sin novedades hace 4 días o más (rojo desde 7) y sin un próximo paso con fecha de hoy en adelante. |
| Fechas | Pasar a en curso pide titular y fecha del proyecto. Si la fecha pasa y sigue en curso, se marca "fuera de fecha". |
| Medir | Opcional. Al marcar hecho se puede anotar el resultado y si cumplió; si no, queda como "entregado sin medir". |
| Paso vencido | Fecha del próximo paso anterior a hoy (hora de Argentina): chip rojo e insignia en el menú. |
| Ideas | Sin respuesta por más de 7 días: atrasada. Descartar o pausar pide motivo. Convertir crea el proyecto en cola; al pasar a en curso, la idea pasa a "en desarrollo". |

## Roles

| Rol | Contraseña | Puede |
|---|---|---|
| admin | `ADMIN_PASSWORD` | Todo |
| viewer | `VIEWER_PASSWORD` | Ver todo, proponer ideas y comentar |

La primera vez, el viewer elige "¿Quién sos?" de la lista de personas; queda guardado y firma sus ideas y comentarios. Los permisos se validan en el servidor (middleware y cada acción), no solo ocultando botones.

## Puesta en marcha (local)

```bash
npm install
cp .env.example .env.local      # completar SESSION_SECRET, ADMIN_PASSWORD y VIEWER_PASSWORD
npm run seed                    # opcional: carga personas, proyectos e ideas de ejemplo de STIER
npm run dev                     # http://localhost:3000
```

Sin `DATABASE_URL`, la app usa una base Postgres embebida en `./.pglite`. Sirve para probar, no para producción. Para volver a cargar los datos de ejemplo: `npm run seed -- --force` (borra proyectos, ideas y personas).

Tests: `npm test` · Tipos: `npm run typecheck`

## Deploy en Vercel

1. **Base de datos:** crear un Postgres en Neon o Supabase y copiar la URL de conexión (la "pooled", con `?sslmode=require`). Las tablas se crean solas la primera vez.
2. **Repo:** subir esta carpeta a GitHub e importarla en Vercel.
3. **Variables de entorno en Vercel** (ver `.env.example`): `DATABASE_URL`, `ADMIN_PASSWORD`, `VIEWER_PASSWORD` y, si hace falta, `FRAME_ANCESTORS`. `SESSION_SECRET` es opcional: si no está, la firma de la cookie se deriva de las contraseñas (cambiar una cierra todas las sesiones).
4. **Personas:** entrar como admin y cargarlas en **Configuración**, o correr el seed una vez contra la base de producción (`DATABASE_URL=... npm run seed`) y después ajustar.

### Sumarlo al CRM (Chatwoot)

Igual que carritos:

1. En Chatwoot, ir a **Ajustes → Integraciones → Dashboard apps** (donde están Recontacto, Mayoristas y Carritos) y agregar una app llamada **Proyectos** con la URL de la app.
2. Si el CRM no está en `https://chat.stiersuplementos.ar`, definir `FRAME_ANCESTORS` con su dirección.
3. Dentro del iframe la barra lateral se achica a íconos. En https la cookie se guarda con `SameSite=None; Partitioned`, así el login funciona embebido.

## Estructura

```
app/(panel)/          Resumen, proyectos (lista, tablero, detalle), ideas, resultados, configuración
app/(panel)/ui.tsx    Componentes copiados de carritos (Tarjeta, Kpis, Barras, BarrasH, Vacio…) + piezas nuevas
app/api/              Login, logout, "¿Quién sos?" y health
lib/reglas.ts         Reglas puras: estancamiento, vencimientos, transiciones, orden por gravedad
lib/proyectos.ts      Proyectos: alta, Actualizar, cambios de estado con sus validaciones
lib/ideas.ts          Ideas: alta, comentarios, triaje y conversión
lib/permisos.ts       Roles y permisos (se usan en el middleware y en cada acción)
lib/resultados.ts     Números de Resultados
db/schema.sql         Esquema (idempotente)
scripts/seed.ts       Datos de ejemplo de STIER
tests/                Reglas, transiciones, ideas y permisos (vitest + PGlite)
```
