"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { isValidISODate, todayISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { ADJUSTMENT_CATEGORY } from "@/types/finance";
import { getBalanceOn } from "./data";

export type FinanceActionResult = { ok: boolean; error?: string };

const UUID_RE = /^[0-9a-f-]{36}$/i;

function parseTransaction(formData: FormData) {
  const type = String(formData.get("type") ?? "");
  const concept = String(formData.get("concept") ?? "").trim();
  // Aceptamos coma decimal española: "12,50" -> 12.5
  const amount = Number(String(formData.get("amount") ?? "").replace(",", "."));
  const category = String(formData.get("category") ?? "").trim() || "Otros";
  const date = String(formData.get("date") ?? "");

  if (type !== "income" && type !== "expense") return { ok: false as const, error: "Tipo no válido." };
  if (!concept) return { ok: false as const, error: "El concepto es obligatorio." };
  if (concept.length > 120) return { ok: false as const, error: "El concepto es demasiado largo." };
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 10_000_000) return { ok: false as const, error: "Introduce un importe válido mayor que 0." };
  if (category.length > 50) return { ok: false as const, error: "La categoría es demasiado larga." };
  if (!isValidISODate(date)) return { ok: false as const, error: "Indica una fecha válida." };

  return { ok: true as const, values: { type, concept, amount: Math.round(amount * 100) / 100, category, date } };
}

export async function saveTransaction(id: string | null, formData: FormData): Promise<FinanceActionResult> {
  await getCurrentUser();
  if (id && !UUID_RE.test(id)) return { ok: false, error: "Movimiento no válido." };
  const parsed = parseTransaction(formData);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("transactions").update(parsed.values).eq("id", id)
    : await supabase.from("transactions").insert(parsed.values);
  if (error) return { ok: false, error: "No se pudo guardar el movimiento." };

  revalidatePath("/finanzas");
  return { ok: true };
}

export async function deleteTransaction(id: string): Promise<FinanceActionResult> {
  await getCurrentUser();
  if (!UUID_RE.test(id)) return { ok: false, error: "Movimiento no válido." };

  const supabase = await createClient();
  const { error } = await supabase.from("transactions").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo eliminar el movimiento." };

  revalidatePath("/finanzas");
  return { ok: true };
}

/**
 * Cuadra el saldo con el banco: recibe el saldo real de hoy y crea un movimiento
 * "Ajuste de saldo" por la diferencia. No cuenta como ingreso ni gasto del mes.
 * Sirve también para poner el saldo inicial la primera vez.
 */
export async function adjustBalance(formData: FormData): Promise<FinanceActionResult> {
  await getCurrentUser();
  // Acepta "1.234,56", "1234,56" o "1234.56" (y un signo menos si estás en números rojos)
  let raw = String(formData.get("balance") ?? "").replace(/\s|€/g, "");
  if (raw.includes(",")) raw = raw.replace(/\./g, "").replace(",", ".");
  const target = Number(raw);
  if (!raw || !Number.isFinite(target) || Math.abs(target) >= 10_000_000) return { ok: false, error: "Introduce un saldo válido." };

  const today = todayISO();
  const current = await getBalanceOn(today);
  const diff = Math.round((target - current) * 100) / 100;
  if (diff === 0) return { ok: true };

  const supabase = await createClient();
  const { error } = await supabase.from("transactions").insert({
    type: diff > 0 ? "income" : "expense",
    concept: ADJUSTMENT_CATEGORY,
    amount: Math.abs(diff),
    category: ADJUSTMENT_CATEGORY,
    date: today,
  });
  if (error) return { ok: false, error: "No se pudo ajustar el saldo." };

  revalidatePath("/finanzas");
  return { ok: true };
}
