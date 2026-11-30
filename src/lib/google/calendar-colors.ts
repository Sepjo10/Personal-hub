/**
 * Colores de los calendarios de Google en el planificador.
 * Cada calendario elegido en Configuración tiene su color y su nombre en la leyenda.
 * Las clases de Tailwind se escriben completas (nunca se construyen con texto)
 * para que Tailwind las encuentre al compilar.
 */
export type CalendarColor = "emerald" | "lime" | "teal" | "orange" | "fuchsia";

export const calendarStyles: Record<CalendarColor, { dot: string; border: string; bar: string; chip: string; text: string }> = {
  emerald: { dot: "bg-emerald-400", border: "border-emerald-400", bar: "border-emerald-400 bg-emerald-400/10", chip: "bg-emerald-400/15 text-emerald-300", text: "text-emerald-300" },
  lime: { dot: "bg-lime-400", border: "border-lime-400", bar: "border-lime-400 bg-lime-400/10", chip: "bg-lime-400/15 text-lime-300", text: "text-lime-300" },
  teal: { dot: "bg-teal-300", border: "border-teal-300", bar: "border-teal-300 bg-teal-300/10", chip: "bg-teal-300/15 text-teal-200", text: "text-teal-200" },
  orange: { dot: "bg-orange-400", border: "border-orange-400", bar: "border-orange-400 bg-orange-400/10", chip: "bg-orange-400/15 text-orange-300", text: "text-orange-300" },
  fuchsia: { dot: "bg-fuchsia-400", border: "border-fuchsia-400", bar: "border-fuchsia-400 bg-fuchsia-400/10", chip: "bg-fuchsia-400/15 text-fuchsia-300", text: "text-fuchsia-300" },
};

/** Los calendarios de festivos de Google siempre salen en fucsia y con el nombre "Festivos". */
export const HOLIDAY_COLOR: CalendarColor = "fuchsia";

/** Colores para el resto de calendarios, en el orden en que los elegiste. */
export const CALENDAR_COLORS: CalendarColor[] = ["emerald", "lime", "teal", "orange"];

/** Los calendarios de festivos de Google tienen ids como "es.spain#holiday@group.v.calendar.google.com". */
export const isHolidayCalendar = (id: string) => id.includes("#holiday@");
