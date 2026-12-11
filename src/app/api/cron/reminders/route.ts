import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { formatDate, todayISO } from "@/lib/dates";
import { sendPush } from "@/lib/push";
import { reminderLead } from "@/lib/reminders";

/**
 * GET /api/cron/reminders. La llama pg_cron (Supabase) cada minuto.
 * Misma seguridad que el resumen diario: "Authorization: Bearer CRON_SECRET" y,
 * además, la función due_reminders() de Postgres vuelve a comprobar el secreto.
 * due_reminders() marca cada aviso como enviado, así que nunca llega dos veces.
 */

type ReminderRow = {
  endpoint: string;
  p256dh: string;
  auth: string;
  task_id: string;
  title: string;
  due_date: string;
  due_time: string | null;
  minutes: number;
};

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/** "Hoy a las 10:00", "Mañana", "vie 18 dic a las 9:30"… */
function whenLabel(date: string, time: string | null): string {
  const today = todayISO();
  const tomorrow = new Date(`${today}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const day =
    date === today ? "Hoy" : date === tomorrow.toISOString().slice(0, 10) ? "Mañana" : formatDate(date, { weekday: "short", day: "numeric", month: "short" });
  return time ? `${day} a las ${time.slice(0, 5)}` : day;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const secret = process.env.CRON_SECRET!;
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("due_reminders", { p_secret: secret });
  if (error) {
    console.error("Recordatorios: error al leer los datos:", error.message);
    return NextResponse.json({ error: "No se pudieron leer los recordatorios" }, { status: 500 });
  }

  let sent = 0;
  let removed = 0;
  for (const row of (data ?? []) as ReminderRow[]) {
    const lead = reminderLead(row.minutes);
    const result = await sendPush(
      { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
      {
        title: row.minutes === 0 ? `⏰ ${row.title}` : `⏰ ${lead.charAt(0).toUpperCase()}${lead.slice(1)}: ${row.title}`,
        body: whenLabel(row.due_date, row.due_time),
        url: `/planificador/hoy?fecha=${row.due_date}`,
        tag: `reminder-${row.task_id}-${row.minutes}`,
      },
    );
    if (result === "ok") sent++;
    if (result === "gone") {
      await supabase.rpc("remove_push_subscription", { p_secret: secret, p_endpoint: row.endpoint });
      removed++;
    }
  }

  return NextResponse.json({ sent, removed });
}
