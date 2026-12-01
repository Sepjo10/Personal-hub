import { getCurrentUser } from "@/lib/auth";
import { addMonths } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { ADJUSTMENT_CATEGORY, type MonthSummary, type Transaction, type TransactionType } from "@/types/finance";

type TransactionRow = {
  id: string;
  type: TransactionType;
  concept: string;
  amount: number | string;
  category: string;
  date: string;
};

const PAGE = 1000; // Supabase devuelve como mucho 1000 filas por consulta

/** Importe con signo: los ingresos suman y los gastos restan. */
export const signed = (t: Pick<Transaction, "type" | "amount">) => (t.type === "income" ? t.amount : -t.amount);

/** ¿Cuenta como ingreso/gasto del mes? Los ajustes de saldo solo cuentan para el saldo. */
export const countsForStats = (t: Transaction) => t.category !== ADJUSTMENT_CATEGORY;

/** Todos los movimientos hasta una fecha (sin incluirla), del más reciente al más antiguo. */
async function getTransactionsBefore(until: string): Promise<Transaction[]> {
  const supabase = await createClient();
  const rows: TransactionRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("transactions")
      .select("id, type, concept, amount, category, date")
      .lt("date", until)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`No se pudieron cargar los movimientos: ${error.message}`);
    rows.push(...(data as TransactionRow[]));
    if (data.length < PAGE) break;
  }
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}

/**
 * Datos de Finanzas para el mes indicado:
 * - transactions: TODOS los movimientos hasta el final de ese mes (la vista resalta los del mes).
 * - history: ingresos, gastos y saldo acumulado de los 6 últimos meses (gráficas).
 * El saldo disponible es acumulado: nunca vuelve a 0 al cambiar de mes.
 * Para un uso personal son pocos datos, así que se agregan en JavaScript.
 */
export async function getFinanceData(monthStart: string): Promise<{ transactions: Transaction[]; history: MonthSummary[] }> {
  await getCurrentUser();
  const transactions = await getTransactionsBefore(addMonths(monthStart, 1));

  const history: MonthSummary[] = Array.from({ length: 6 }, (_, i) => ({
    month: addMonths(monthStart, i - 5).slice(0, 7),
    income: 0,
    expenses: 0,
    endBalance: 0,
  }));
  const byMonth = new Map(history.map((h) => [h.month, h]));
  for (const t of transactions) {
    const month = t.date.slice(0, 7);
    // Saldo al final de cada mes = suma de todo lo anterior o igual a ese mes
    for (const h of history) if (month <= h.month) h.endBalance += signed(t);
    const summary = byMonth.get(month);
    if (!summary || !countsForStats(t)) continue;
    if (t.type === "income") summary.income += t.amount;
    else summary.expenses += t.amount;
  }

  return { transactions, history };
}

/** Saldo disponible en una fecha (incluida): suma de todos los movimientos hasta ese día. */
export async function getBalanceOn(date: string): Promise<number> {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const transactions = await getTransactionsBefore(next.toISOString().slice(0, 10));
  return Math.round(transactions.reduce((sum, t) => sum + signed(t), 0) * 100) / 100;
}
