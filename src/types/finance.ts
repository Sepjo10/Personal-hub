export type TransactionType = "income" | "expense";

export type Transaction = {
  id: string;
  type: TransactionType;
  concept: string;
  amount: number; // siempre positivo; el tipo indica el signo
  category: string;
  date: string;
};

/**
 * Totales de un mes, para las gráficas. month = "AAAA-MM".
 * endBalance = saldo acumulado al terminar ese mes (lo que había en el banco).
 */
export type MonthSummary = { month: string; income: number; expenses: number; endBalance: number };

/**
 * Categoría especial para cuadrar el saldo con el banco (saldo inicial o correcciones).
 * Cuenta para el saldo disponible, pero no como ingreso ni gasto del mes.
 */
export const ADJUSTMENT_CATEGORY = "Ajuste de saldo";

export const EXPENSE_CATEGORIES = ["Comida", "Vivienda", "Transporte", "Ocio", "Salud", "Estudios", "Ropa", "Suscripciones", "Otros"];
export const INCOME_CATEGORIES = ["Becas", "Trabajo", "Familia", "Ventas", "Otros"];
