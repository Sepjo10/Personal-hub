import { ArrowDownRight, ArrowUpRight, Wallet } from "lucide-react";
import { Panel } from "@/components/common/panel";
import { ProgressBar } from "@/components/common/progress-bar";
import { addMonths, formatDate } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { getToday } from "@/lib/today";
import { cn } from "@/lib/utils";
import { DateNav } from "@/features/planner/date-nav";
import { getBaseDate, type SearchParams } from "@/features/planner/search-params";
import { BalanceAdjustButton } from "./balance-adjust";
import { SERIES } from "./chart-colors";
import { countsForStats, getFinanceData, signed } from "./data";
import { BalanceChart, IncomeExpenseChart } from "./finance-charts";
import { TransactionsPanel } from "./transactions-panel";
import type { Transaction } from "@/types/finance";

const PATH = "/finanzas";

const sum = (list: Transaction[]) => list.reduce((total, t) => total + t.amount, 0);

/** Gastos agrupados por categoría: { Comida: 113.05, Vivienda: 280, ... } */
function expensesByCategory(list: Transaction[]) {
  const map = new Map<string, number>();
  for (const t of list) if (t.type === "expense" && countsForStats(t)) map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
  return map;
}

/**
 * Finanzas: saldo disponible (acumulado, no se reinicia), ingresos y gastos del mes,
 * gráficas, gastos por categoría comparados con el mes anterior y todos los movimientos.
 * Navegable con ?fecha=.
 */
export async function FinanceView({ searchParams }: { searchParams: SearchParams }) {
  const today = await getToday();
  const base = await getBaseDate(searchParams, today);
  const monthStart = `${base.slice(0, 8)}01`;
  const month = monthStart.slice(0, 7);
  const prevMonth = addMonths(monthStart, -1).slice(0, 7);
  const isCurrentMonth = month === today.slice(0, 7);

  const { transactions, history } = await getFinanceData(monthStart);

  const monthTx = transactions.filter((t) => t.date.startsWith(month));
  const monthStats = monthTx.filter(countsForStats);
  const income = sum(monthStats.filter((t) => t.type === "income"));
  const expenses = sum(monthStats.filter((t) => t.type === "expense"));

  // Saldo disponible: todo lo acumulado hasta hoy (o hasta el final del mes que se consulta).
  const balanceAt = (until: string) => transactions.filter((t) => t.date <= until).reduce((total, t) => total + signed(t), 0);
  const endOfMonth = history[history.length - 1].endBalance;
  const balance = isCurrentMonth ? balanceAt(today) : endOfMonth;
  const hasFuture = isCurrentMonth && Math.abs(endOfMonth - balance) >= 0.005;
  const net = income - expenses;

  const categories = [...expensesByCategory(monthTx).entries()].sort((a, b) => b[1] - a[1]);
  const prevByCategory = expensesByCategory(transactions.filter((t) => t.date.startsWith(prevMonth)));
  const prevLabel = formatDate(`${prevMonth}-01`, { month: "short" });

  return (
    <div className="space-y-4">
      <DateNav
        label={formatDate(monthStart, { month: "long", year: "numeric" })}
        prevHref={`${PATH}?fecha=${addMonths(monthStart, -1)}`}
        nextHref={`${PATH}?fecha=${addMonths(monthStart, 1)}`}
        todayHref={isCurrentMonth ? undefined : PATH}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          icon={<Wallet />}
          label={isCurrentMonth ? "Saldo disponible" : "Saldo al final del mes"}
          value={formatCurrency(balance)}
          sub={
            <>
              Este mes: {net >= 0 ? "+" : "−"}
              {formatCurrency(Math.abs(net))}
              {hasFuture && ` · previsto a fin de mes: ${formatCurrency(endOfMonth)}`}
            </>
          }
          action={isCurrentMonth ? <BalanceAdjustButton current={balance} /> : undefined}
        />
        <Stat icon={<ArrowUpRight />} label="Ingresos del mes" value={formatCurrency(income)} color={SERIES.income} />
        <Stat icon={<ArrowDownRight />} label="Gastos del mes" value={formatCurrency(expenses)} color={SERIES.expenses} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Ingresos y gastos · últimos 6 meses">
          <IncomeExpenseChart data={history} />
        </Panel>
        <Panel title="Evolución del saldo">
          <BalanceChart data={history} />
        </Panel>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Gastos por categoría">
          {categories.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin gastos este mes.</p>
          ) : (
            <ul className="space-y-3">
              {categories.map(([category, amount]) => {
                const diff = amount - (prevByCategory.get(category) ?? 0);
                return (
                  <li key={category}>
                    <div className="mb-1 flex justify-between gap-2 text-sm">
                      <span className="truncate">{category}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{formatCurrency(amount)}</span>
                    </div>
                    <ProgressBar value={(amount / expenses) * 100} />
                    {Math.abs(diff) >= 0.005 && (
                      <p className={cn("mt-1 text-[11px]", diff > 0 ? "text-amber-300/80" : "text-muted-foreground")}>
                        {diff > 0 ? "+" : "−"}
                        {formatCurrency(Math.abs(diff))} que en {prevLabel}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <TransactionsPanel transactions={transactions} month={month} defaultDate={isCurrentMonth ? today : monthStart} />
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  color,
  sub,
  action,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color?: string;
  sub?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass flex items-center gap-4 rounded-2xl p-5">
      <span
        className={cn("grid size-10 shrink-0 place-items-center rounded-xl bg-white/5 text-foreground [&_svg]:size-5")}
        style={color ? { color } : undefined}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-xl font-semibold tabular-nums">{value}</p>
        {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
