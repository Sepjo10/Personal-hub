"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal, fieldClass, labelClass } from "@/components/common/modal";
import { formatCurrency } from "@/lib/format";
import { adjustBalance, type FinanceActionResult } from "./actions";

/**
 * Botón "Ajustar" del saldo: escribes lo que marca tu banco hoy y la app crea un
 * movimiento "Ajuste de saldo" por la diferencia (sirve también como saldo inicial).
 */
export function BalanceAdjustButton({ current }: { current: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Ajustar
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Ajustar saldo">
        {open && <AdjustForm current={current} onDone={() => setOpen(false)} />}
      </Modal>
    </>
  );
}

function AdjustForm({ current, onDone }: { current: number; onDone: () => void }) {
  const [result, action, pending] = useActionState<FinanceActionResult, FormData>(async (_prev, fd) => {
    const res = await adjustBalance(fd);
    if (res.ok) onDone();
    return res;
  }, { ok: true });

  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Ahora la app calcula <span className="text-foreground">{formatCurrency(current)}</span>. Escribe lo que marca tu banco hoy y se
        añadirá un movimiento «Ajuste de saldo» por la diferencia. No cuenta como ingreso ni gasto del mes.
      </p>
      <div>
        <label htmlFor="adj-balance" className={labelClass}>Saldo real hoy (€)</label>
        <input
          id="adj-balance"
          name="balance"
          required
          autoFocus
          inputMode="decimal"
          defaultValue={String(Math.round(current * 100) / 100).replace(".", ",")}
          className={`${fieldClass} tabular-nums`}
        />
      </div>
      {!result.ok && result.error && <p role="alert" className="text-sm text-destructive">{result.error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onDone}>Cancelar</Button>
        <Button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</Button>
      </div>
    </form>
  );
}
