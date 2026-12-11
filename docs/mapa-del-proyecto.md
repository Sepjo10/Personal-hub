# Mapa de Personal Hub: dónde está cada cosa

Raíz del proyecto: `C:\Users\2005p\Documents\PersonalHub`
Todas las rutas de abajo son relativas a esa carpeta.

## Regla general

Cada sección de la app tiene su carpeta en `src\features\<sección>`, y dentro casi siempre hay 4 tipos de archivo:

| Archivo | Qué contiene | Cuándo tocarlo |
|---|---|---|
| `*-board.tsx` o `*-view.tsx` | Lo que se ve: tarjetas, listas, formularios y **desplegables** | Cambiar textos, opciones de un `<select>`, colores o diseño |
| `*-actions.ts` / `actions.ts` | Guardar, editar y borrar (Server Actions) con sus validaciones | Si añades una opción nueva, también hay que permitirla aquí |
| `*-data.ts` / `data.ts` | Leer de la base de datos | Si añades una columna nueva |
| `src\types\*.ts` | Los tipos de datos (qué campos tiene una tarea, una nota…) | Si añades un valor o un campo nuevo |

Si la opción nueva se guarda en la base de datos y la tabla tiene una lista cerrada de valores (`check (... in (...))`), hace falta además una migración en `supabase\migrations\`.

**Ejemplo: "Deporte" en Actividades** (ya está añadido):
1. `src\types\leisure.ts` → `ActivityType` incluye `"sport"`.
2. `src\features\leisure\activities-board.tsx` → `typeInfo`: etiqueta "Deporte" e icono.
3. `src\features\leisure\activities-actions.ts` → `TYPES` incluye `"sport"`.
4. `supabase\migrations\0014_reminders.sql` (punto 6) → la base de datos acepta `sport`.

## Listas y desplegables que quizá quieras cambiar

| Qué | Archivo | Busca |
|---|---|---|
| Categorías de tareas | `src\features\planner\task-dialog.tsx` | `const CATEGORIES` |
| Categorías de gastos e ingresos | `src\types\finance.ts` | `EXPENSE_CATEGORIES`, `INCOME_CATEGORIES` |
| Tipos de actividad (Ocio) | `src\features\leisure\activities-board.tsx` | `typeInfo` (+ pasos de arriba) |
| Tipos de nota y sus colores | `src\features\notes\note-styles.ts` | `kindStyles` (+ `actions.ts` y migración 0003) |
| Opciones de recordatorio | `src\lib\reminders.ts` | `REMINDER_OPTIONS` (+ migración si pasa de 2 semanas) |
| Estados de candidaturas | `src\features\academic\career-board.tsx` | `statusStyles` (+ `career-actions.ts` y migración 0008) |
| Menú lateral y pestañas | `src\lib\navigation.ts` | `mainNav` |
| Colores de los calendarios de Google | `src\lib\google\calendar-colors.ts` | `CALENDAR_COLORS` |
| Colores de las gráficas de Finanzas | `src\features\finance\chart-colors.ts` | `SERIES` |
| Colores generales y fondo | `src\app\globals.css` | variables `--primary`, `--background`… |

## Secciones

| Sección | Página (URL) | Código |
|---|---|---|
| Inicio | `src\app\(app)\page.tsx` | `src\features\dashboard\` |
| Planificador: Hoy, Semana y Mes | `src\app\(app)\planificador\` | `src\features\planner\` |
| Universidad | `src\app\(app)\academico\universidad\` | `src\features\academic\university-*` |
| Carrera | `src\app\(app)\academico\carrera\` | `src\features\academic\career-*` |
| Finanzas | `src\app\(app)\finanzas\` | `src\features\finance\` |
| Lecturas y Actividades | `src\app\(app)\ocio\` | `src\features\leisure\` |
| Notas | `src\app\(app)\notas\` | `src\features\notes\` |
| Configuración | `src\app\(app)\configuracion\` | `src\features\settings\` |
| Login | `src\app\login\` | `src\features\auth\` |

Las carpetas de `src\app\` definen las **URLs**. Las de `src\features\` contienen la **lógica** de cada sección.

## Piezas compartidas

- `src\components\common\`: componentes reutilizables (ventana modal, selector de fecha, campo de hora, barra de progreso, selector de recordatorios…).
- `src\components\layout\`: menú lateral, barra inferior del móvil, cabeceras y pestañas.
- `src\lib\`: utilidades (`dates.ts` fechas, `format.ts` moneda, `push.ts` notificaciones, `google\` integración con Google Calendar, `supabase\` conexión a la base de datos).

## Servidor, base de datos y configuración

| Qué | Dónde |
|---|---|
| Resumen diario (notificación de las 8:00) | `src\app\api\cron\daily-digest\route.ts` + `vercel.json` |
| Recordatorios (cada minuto) | `src\app\api\cron\reminders\route.ts` + `supabase\setup\reminders_cron.sql` |
| Conexión con Google | `src\app\api\google\` y `src\lib\google\` |
| Protección de rutas (redirige a login) | `src\proxy.ts` y `src\lib\supabase\proxy.ts` |
| Tablas, seguridad RLS y funciones | `supabase\migrations\` (una por cambio, en orden) |
| Service worker y notificaciones en el móvil | `public\sw.js` |
| Iconos e instalación como app | `public\icons\` y `src\app\manifest.ts` |
| Variables secretas (claves) | `.env.local` (nunca se sube a Git) y en Vercel → Settings → Environment Variables |

## Después de cambiar algo

1. Prueba en local: `npm.cmd run dev` y abre http://localhost:3000
2. Comprueba que compila: `npm.cmd run build`
3. Sube: `git add .` → `git commit -m "..."` → `git push` (Vercel despliega solo)
4. Si hay una migración nueva, ejecútala una vez en Supabase → SQL Editor.
