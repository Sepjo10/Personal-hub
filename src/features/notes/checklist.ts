/**
 * Listas de verificación dentro de una nota.
 * Se guardan en el mismo campo de texto (content), una tarea por línea:
 *   [ ] Comprar leche
 *   [x] Llamar al dentista
 * Así no hace falta cambiar la base de datos y la nota sigue siendo texto legible.
 */
export type ChecklistItem = { text: string; done: boolean };

const LINE_RE = /^\[( |x|X)\](?: (.*))?$/;

/** Devuelve los elementos si TODA la nota es una lista; si no, null (nota de texto). */
export function parseChecklist(content: string): ChecklistItem[] | null {
  const lines = content.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return null;
  const items: ChecklistItem[] = [];
  for (const line of lines) {
    const m = LINE_RE.exec(line.trim());
    if (!m) return null;
    items.push({ done: m[1] !== " ", text: (m[2] ?? "").trim() });
  }
  return items;
}

/** Convierte los elementos en texto para guardarlos (quita los vacíos). */
export function serializeChecklist(items: ChecklistItem[]): string {
  return items
    .filter((i) => i.text.trim() !== "")
    .map((i) => `[${i.done ? "x" : " "}] ${i.text.trim()}`)
    .join("\n");
}
