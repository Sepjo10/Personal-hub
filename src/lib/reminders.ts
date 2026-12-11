/**
 * Avisos antes de una tarea, examen o entrega (minutos de antelación).
 * Lo usan los formularios (para elegir) y el cron (para escribir el texto).
 */
export const REMINDER_OPTIONS = [
  { minutes: 0, label: "A la hora" },
  { minutes: 5, label: "5 min antes" },
  { minutes: 15, label: "15 min antes" },
  { minutes: 30, label: "30 min antes" },
  { minutes: 60, label: "1 h antes" },
  { minutes: 120, label: "2 h antes" },
  { minutes: 1440, label: "1 día antes" },
  { minutes: 2880, label: "2 días antes" },
  { minutes: 10080, label: "1 semana antes" },
] as const;

export const MAX_REMINDERS = 5;
const ALLOWED = new Set<number>(REMINDER_OPTIONS.map((o) => o.minutes));

/** Lee los avisos marcados en un formulario y los valida (solo opciones conocidas, sin repetir). */
export function parseReminders(formData: FormData): number[] | null {
  const values = [...new Set(formData.getAll("reminders").map(Number))];
  if (values.length > MAX_REMINDERS || values.some((v) => !ALLOWED.has(v))) return null;
  return values.sort((a, b) => b - a);
}

/** "en 30 minutos", "en 1 hora", "mañana", "en 2 días"… para el texto de la notificación. */
export function reminderLead(minutes: number): string {
  if (minutes === 0) return "ahora";
  if (minutes < 60) return `en ${minutes} minutos`;
  if (minutes < 1440) return minutes === 60 ? "en 1 hora" : `en ${minutes / 60} horas`;
  const days = minutes / 1440;
  if (days === 1) return "mañana";
  return days === 7 ? "en 1 semana" : `en ${days} días`;
}
