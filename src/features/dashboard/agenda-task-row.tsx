"use client";

import { useOptimistic, useTransition } from "react";
import { Circle, CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Task } from "@/types/planner";
import { setTaskCompleted } from "@/features/planner/actions";
import { useTaskDialog } from "@/features/planner/task-dialog";

/**
 * Tarea dentro de la agenda (Inicio y vista de día).
 * El círculo la marca como hecha o pendiente al instante (useOptimistic) y la
 * Server Action revalida todas las vistas: Prioridades, Tareas de hoy, planificador…
 * Pulsar el título abre la edición, igual que en el planificador.
 */
export function AgendaTaskRow({ task }: { task: Task }) {
  const { openEdit } = useTaskDialog();
  const [, startTransition] = useTransition();
  const [done, setOptimisticDone] = useOptimistic(task.status === "completed");
  const Icon = done ? CircleCheck : Circle;

  function toggle() {
    startTransition(async () => {
      setOptimisticDone(!done);
      await setTaskCompleted(task.id, !done);
    });
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 pl-3.5">
      <button
        type="button"
        onClick={toggle}
        aria-label={done ? "Marcar como pendiente" : "Marcar como completada"}
        className="-m-1 shrink-0 rounded-full p-1 transition-transform active:scale-90"
      >
        <Icon className={cn("size-4", done ? "text-primary" : "text-muted-foreground hover:text-foreground")} />
      </button>
      <button type="button" onClick={() => openEdit(task)} className="min-w-0 flex-1 text-left">
        <p className={cn("truncate", done && "text-muted-foreground line-through")}>{task.title}</p>
      </button>
      <span className="ml-auto shrink-0 text-xs text-muted-foreground">Tarea</span>
    </div>
  );
}
