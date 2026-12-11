import type { CalendarColor } from "@/lib/google/calendar-colors";

/**
 * Tipos del planificador. Se comparten entre Inicio, Hoy, Semana y Mes:
 * una misma tarea se muestra en varias vistas sin duplicar datos.
 * Las fechas se guardan como texto ISO "AAAA-MM-DD" y las horas como "HH:mm".
 */

export type Priority = "low" | "medium" | "high";
export type TaskStatus = "pending" | "completed";

export type Task = {
  id: string;
  title: string;
  description?: string;
  dueDate: string;
  time?: string;
  category: string;
  priority: Priority;
  status: TaskStatus;
  reminders: number[]; // minutos de antelación de cada aviso
};

/** "google": evento importado de Google Calendar (solo lectura). */
export type EventKind = "class" | "exam" | "deadline" | "personal" | "google";

export type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  kind: EventKind;
  /** Solo en eventos de Google: el calendario del que vienen (nombre y color de la leyenda). */
  source?: { name: string; color: CalendarColor };
};

/** Objetivo diario: target es la meta, current lo que llevas hoy y step lo que suma cada pulsación de +. */
export type DailyGoal = {
  id: string;
  label: string;
  current: number;
  target: number;
  step: number;
  unit: string;
};
