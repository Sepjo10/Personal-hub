"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { isValidISODate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { parseReminders } from "@/lib/reminders";

export type AcademicActionResult = { ok: boolean; error?: string };

const UUID_RE = /^[0-9a-f-]{36}$/i;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const fail = (error: string) => ({ ok: false as const, error });

/** Las vistas de Universidad y del planificador (clases y exámenes) dependen de estos datos. */
function refresh() {
  revalidatePath("/", "layout");
}

async function write(table: string, id: string | null, values: Record<string, unknown>, label: string): Promise<AcademicActionResult> {
  await getCurrentUser();
  if (id && !UUID_RE.test(id)) return fail(`${label} no válida.`);
  const supabase = await createClient();
  const { error } = id ? await supabase.from(table).update(values).eq("id", id) : await supabase.from(table).insert(values);
  if (error) return fail(`No se pudo guardar: ${label.toLowerCase()}.`);
  refresh();
  return { ok: true };
}

async function remove(table: string, id: string): Promise<AcademicActionResult> {
  await getCurrentUser();
  if (!UUID_RE.test(id)) return fail("Elemento no válido.");
  const supabase = await createClient();
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) return fail("No se pudo eliminar.");
  refresh();
  return { ok: true };
}

// ---------- Asignaturas ----------
const MAX_TOPICS = 100;

/** Un tema por línea; se ignoran las líneas vacías. */
function parseTopics(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Número de tema entre 0 y el total; vacío cuenta como 0. */
function topicNumber(raw: string, total: number): number | null {
  const n = Number(raw || 0);
  return Number.isInteger(n) && n >= 0 && n <= total ? n : null;
}

export async function saveSubject(id: string | null, fd: FormData): Promise<AcademicActionResult> {
  const name = str(fd, "name");
  const code = str(fd, "code");
  const professor = str(fd, "professor");
  const topics = parseTopics(String(fd.get("topics") ?? ""));
  const classTopic = topicNumber(str(fd, "classTopic"), topics.length);
  const myTopic = topicNumber(str(fd, "myTopic"), topics.length);
  const periodStart = str(fd, "periodStart");
  const periodEnd = str(fd, "periodEnd");
  const active = fd.get("active") === "on";

  if (!name) return fail("El nombre es obligatorio.");
  if (name.length > 100 || code.length > 20 || professor.length > 100) return fail("Algún campo es demasiado largo.");
  if (topics.length > MAX_TOPICS) return fail(`Como máximo ${MAX_TOPICS} temas.`);
  if (topics.some((t) => t.length > 150)) return fail("Algún tema es demasiado largo (máx. 150 caracteres).");
  if (classTopic === null || myTopic === null) return fail("El tema actual no puede ser mayor que el número de temas.");
  if ((periodStart && !isValidISODate(periodStart)) || (periodEnd && !isValidISODate(periodEnd))) return fail("Fechas del periodo no válidas.");
  if (periodStart && periodEnd && periodEnd < periodStart) return fail("El fin del periodo no puede ser anterior al inicio.");

  return write("subjects", id, {
    name,
    code: code || null,
    professor: professor || null,
    topics,
    class_topic: classTopic,
    my_topic: myTopic,
    period_start: periodStart || null,
    period_end: periodEnd || null,
    active,
  }, "Asignatura");
}

/**
 * Avance rápido desde la tarjeta (+/-): por qué tema va la clase o voy yo.
 * La base de datos comprueba que no supere el número de temas.
 */
export async function setSubjectTopic(id: string, who: "class" | "me", value: number): Promise<AcademicActionResult> {
  if (!UUID_RE.test(id) || (who !== "class" && who !== "me")) return fail("Dato no válido.");
  if (!Number.isInteger(value) || value < 0 || value > MAX_TOPICS) return fail("Tema no válido.");
  return write("subjects", id, { [who === "class" ? "class_topic" : "my_topic"]: value }, "Asignatura");
}

export async function deleteSubject(id: string) {
  return remove("subjects", id);
}

// ---------- Exámenes y entregas ----------
export async function saveAcademicDate(id: string | null, fd: FormData): Promise<AcademicActionResult> {
  const subjectId = str(fd, "subjectId");
  const title = str(fd, "title");
  const kind = str(fd, "kind");
  const date = str(fd, "date");
  const time = str(fd, "time");
  const topics = [...new Set(fd.getAll("topics").map(Number))].sort((a, b) => a - b);
  const reminders = parseReminders(fd);

  if (subjectId && !UUID_RE.test(subjectId)) return fail("Asignatura no válida.");
  if (!title) return fail("El título es obligatorio.");
  if (title.length > 150) return fail("El título es demasiado largo.");
  if (kind !== "exam" && kind !== "deadline") return fail("Tipo no válido.");
  if (!isValidISODate(date)) return fail("Indica una fecha válida.");
  if (time && !TIME_RE.test(time)) return fail("Hora no válida (HH:MM).");
  if (topics.some((n) => !Number.isInteger(n) || n < 1 || n > MAX_TOPICS)) return fail("Temas no válidos.");
  if (!reminders) return fail("Recordatorios no válidos (máximo 5).");

  // Sin asignatura no hay temas que vincular.
  return write(
    "academic_dates",
    id,
    { subject_id: subjectId || null, title, kind, date, time: time || null, topics: subjectId ? topics : [], reminders },
    "Fecha",
  );
}

export async function setAcademicDateDone(id: string, done: boolean): Promise<AcademicActionResult> {
  return write("academic_dates", id, { done }, "Fecha");
}

export async function deleteAcademicDate(id: string) {
  return remove("academic_dates", id);
}
