"use client";

import { useState } from "react";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_REMINDERS, REMINDER_OPTIONS } from "@/lib/reminders";

/**
 * Selector de avisos: chips que se marcan y desmarcan (hasta 5).
 * Cada chip marcado envía un <input type="hidden" name="reminders"> con los minutos.
 */
export function ReminderPicker({ defaultValue = [] }: { defaultValue?: number[] }) {
  const [selected, setSelected] = useState<number[]>(defaultValue);

  function toggle(minutes: number) {
    setSelected((prev) =>
      prev.includes(minutes) ? prev.filter((m) => m !== minutes) : prev.length >= MAX_REMINDERS ? prev : [...prev, minutes],
    );
  }

  return (
    <fieldset>
      <legend className="mb-1.5 flex items-center gap-1.5 text-sm text-muted-foreground">
        <Bell className="size-3.5" />
        Recordatorios (opcional)
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {REMINDER_OPTIONS.map((o) => {
          const active = selected.includes(o.minutes);
          return (
            <button
              key={o.minutes}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(o.minutes)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                active ? "bg-primary text-primary-foreground" : "bg-white/5 text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {selected.map((m) => (
        <input key={m} type="hidden" name="reminders" value={m} />
      ))}
      <p className="mt-1.5 text-xs text-muted-foreground/70">
        Te llegará una notificación al móvil (actívalas en Configuración). Si no pones hora, cuentan desde las 09:00 de ese día.
      </p>
    </fieldset>
  );
}
