import { Panel } from "@/components/common/panel";
import { addDays, daysBetween, formatLongDate } from "@/lib/dates";
import { getToday } from "@/lib/today";
import { AgendaCard } from "@/features/dashboard/agenda-card";
import { byPriority } from "@/features/dashboard/priority";
import { AddTaskButton } from "./add-task-button";
import { getTasksInRange } from "./data";
import { DateNav } from "./date-nav";
import { getCalendarEvents } from "./events";
import { itemsForDate } from "./day-items";
import { EventsNote } from "./events-note";
import { getBaseDate, type SearchParams } from "./search-params";
import { TaskList } from "./task-list";

const PATH = "/planificador/hoy";

/**
 * Vista de un día: tareas pendientes/completadas, agenda y planificación del día siguiente.
 * Por defecto es hoy; con ?fecha=AAAA-MM-DD muestra cualquier otro día
 * (así se llega desde la vista Mes al pulsar un día).
 */
export async function TodayView({ searchParams }: { searchParams: SearchParams }) {
  const today = await getToday();
  const day = await getBaseDate(searchParams, today);
  const isToday = day === today;
  const next = addDays(day, 1);
  const [tasks, events] = await Promise.all([getTasksInRange(day, next), getCalendarEvents(day, next)]);

  const { tasks: dayTasks, events: dayEvents } = itemsForDate(day, tasks, events);
  const pending = dayTasks.filter((t) => t.status === "pending").sort(byPriority);
  const completed = dayTasks.filter((t) => t.status === "completed");
  const nextTasks = itemsForDate(next, tasks, events).tasks;

  // "Hoy · lunes, 30 de noviembre", "Ayer · …", "Mañana · …" o solo la fecha.
  const prefix = { [-1]: "Ayer · ", 0: "Hoy · ", 1: "Mañana · " }[daysBetween(today, day)] ?? "";

  return (
    <>
      <DateNav
        label={prefix + formatLongDate(day)}
        prevHref={`${PATH}?fecha=${addDays(day, -1)}`}
        nextHref={`${PATH}?fecha=${next}`}
        todayHref={isToday ? undefined : PATH}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Panel title="Pendientes" action={<AddTaskButton dueDate={day} />}>
            <TaskList tasks={pending} empty={isToday ? "No hay tareas pendientes para hoy." : "No hay tareas pendientes para este día."} />
          </Panel>
          <Panel title={`Completadas (${completed.length})`}>
            <TaskList tasks={completed} empty="Aún no has completado ninguna tarea." />
          </Panel>
        </div>
        <div className="space-y-4">
          <div>
            <AgendaCard
              events={dayEvents}
              tasks={dayTasks}
              title={isToday ? "Agenda de hoy" : "Agenda del día"}
              empty={isToday ? "Nada programado para hoy." : "Nada programado para este día."}
            />
            <EventsNote />
          </div>
          <Panel title={isToday ? "Mañana" : "Día siguiente"} action={<AddTaskButton dueDate={next} label="Planificar" />}>
            <TaskList tasks={nextTasks} empty="Nada planificado todavía." />
          </Panel>
        </div>
      </div>
    </>
  );
}
