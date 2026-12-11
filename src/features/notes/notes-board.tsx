"use client";

import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Check, ExternalLink, ListChecks, Pin, PinOff, Plus, Text, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal, fieldClass, labelClass } from "@/components/common/modal";
import { Pill } from "@/components/common/pill";
import { relativeDayLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Note, NoteKind } from "@/types/note";
import { deleteNote, saveNote, setNotePinned, toggleNoteItem, type NoteActionResult } from "./actions";
import { parseChecklist, serializeChecklist, type ChecklistItem } from "./checklist";
import { kindStyles } from "./note-styles";

type Editing = { mode: "new" } | { mode: "edit"; note: Note } | null;

/**
 * Tablero de notas (cliente): muestra las tarjetas y gestiona el modal de crear/editar.
 * Los datos llegan ya cargados desde el servidor (NotesView); aquí solo hay interacción.
 */
export function NotesBoard({ notes, today }: { notes: Note[]; today: string }) {
  const [editing, setEditing] = useState<Editing>(null);
  const [filter, setFilter] = useState<NoteKind | "all">("all");
  const visible = filter === "all" ? notes : notes.filter((n) => n.kind === filter);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>Todas</FilterChip>
          {(Object.keys(kindStyles) as NoteKind[]).map((kind) => (
            <FilterChip key={kind} active={filter === kind} onClick={() => setFilter(kind)}>
              {kindStyles[kind].label}
            </FilterChip>
          ))}
        </div>
        <Button onClick={() => setEditing({ mode: "new" })}>
          <Plus />
          Nueva nota
        </Button>
      </div>

      {visible.length === 0 ? (
        <p className="glass rounded-2xl p-6 text-sm text-muted-foreground">
          {notes.length === 0 ? "Aún no tienes notas. Crea la primera con «Nueva nota»." : "No hay notas de este tipo."}
        </p>
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
          {visible.map((note) => (
            <NoteCard key={note.id} note={note} today={today} onEdit={() => setEditing({ mode: "edit", note })} />
          ))}
        </div>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing?.mode === "edit" ? "Editar nota" : "Nueva nota"}>
        {editing && (
          <NoteForm
            key={editing.mode === "edit" ? editing.note.id : "new"}
            note={editing.mode === "edit" ? editing.note : undefined}
            onDone={() => setEditing(null)}
          />
        )}
      </Modal>
    </>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-lg px-3 py-1 text-xs font-medium transition-colors",
        active ? "bg-primary text-primary-foreground" : "bg-white/5 text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function NoteCard({ note, today, onEdit }: { note: Note; today: string; onEdit: () => void }) {
  const [, startTransition] = useTransition();
  const PinIcon = note.pinned ? PinOff : Pin;
  const checklist = parseChecklist(note.content);

  return (
    <article className="glass group mb-4 break-inside-avoid rounded-2xl p-5">
      <div className="mb-2 flex items-start justify-between gap-2">
        <button type="button" onClick={onEdit} className="text-left font-medium hover:text-primary">
          {note.title}
        </button>
        <button
          type="button"
          onClick={() => startTransition(async () => void (await setNotePinned(note.id, !note.pinned)))}
          aria-label={note.pinned ? "Desfijar" : "Fijar"}
          className={cn("shrink-0 rounded p-0.5", note.pinned ? "text-primary" : "text-muted-foreground opacity-0 group-hover:opacity-100 max-md:opacity-100")}
        >
          <PinIcon className="size-4" />
        </button>
      </div>
      {checklist ? (
        <CardChecklist noteId={note.id} items={checklist} />
      ) : (
        note.content && (
          <button type="button" onClick={onEdit} className="block w-full whitespace-pre-line text-left text-sm leading-relaxed text-foreground/80">
            {note.content}
          </button>
        )
      )}
      {note.url && (
        <a href={note.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex max-w-full items-center gap-1 truncate text-sm text-primary hover:underline">
          <ExternalLink className="size-3.5 shrink-0" />
          <span className="truncate">{note.url.replace(/^https?:\/\//, "")}</span>
        </a>
      )}
      <div className="mt-4 flex items-center justify-between">
        <Pill className={kindStyles[note.kind].className}>{kindStyles[note.kind].label}</Pill>
        <span className="text-xs capitalize text-muted-foreground">{relativeDayLabel(note.updatedAt, today)}</span>
      </div>
    </article>
  );
}

function NoteForm({ note, onDone }: { note?: Note; onDone: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [result, formAction, pending] = useActionState<NoteActionResult, FormData>(async (_prev, formData) => {
    const res = await saveNote(note?.id ?? null, formData);
    if (res.ok) onDone();
    return res;
  }, { ok: true });

  // Modo de contenido: texto libre o lista con casillas
  const initialList = note ? parseChecklist(note.content) : null;
  const [mode, setMode] = useState<"text" | "list">(initialList ? "list" : "text");
  const [text, setText] = useState(initialList ? "" : (note?.content ?? ""));
  const [items, setItems] = useState<ChecklistItem[]>(initialList ?? [{ text: "", done: false }]);

  /** Al cambiar de modo se conserva lo escrito: cada línea pasa a ser un elemento y al revés. */
  function switchMode(next: "text" | "list") {
    if (next === mode) return;
    if (next === "list") {
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      setItems(lines.length ? lines.map((l) => ({ text: l, done: false })) : [{ text: "", done: false }]);
    } else {
      setText(items.map((i) => i.text).filter((t) => t.trim()).join("\n"));
    }
    setMode(next);
  }

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="note-title" className={labelClass}>Título</label>
        <input id="note-title" name="title" required maxLength={120} defaultValue={note?.title} autoFocus className={fieldClass} />
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className={cn(labelClass, "mb-0")}>Contenido</span>
          <div className="flex rounded-lg bg-white/5 p-0.5 text-xs">
            <ModeButton active={mode === "text"} onClick={() => switchMode("text")} icon={<Text className="size-3.5" />}>Texto</ModeButton>
            <ModeButton active={mode === "list"} onClick={() => switchMode("list")} icon={<ListChecks className="size-3.5" />}>Lista</ModeButton>
          </div>
        </div>
        {mode === "text" ? (
          <textarea
            id="note-content"
            name="content"
            rows={6}
            maxLength={10000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Contenido"
            className={`${fieldClass} h-auto py-2`}
          />
        ) : (
          <>
            <input type="hidden" name="content" value={serializeChecklist(items)} />
            <ChecklistEditor items={items} onChange={setItems} />
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="note-kind" className={labelClass}>Tipo</label>
          <select id="note-kind" name="kind" defaultValue={note?.kind ?? "quick"} className={fieldClass}>
            {(Object.keys(kindStyles) as NoteKind[]).map((kind) => (
              <option key={kind} value={kind}>{kindStyles[kind].label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="note-url" className={labelClass}>Enlace (opcional)</label>
          <input id="note-url" name="url" type="url" placeholder="https://" defaultValue={note?.url} className={fieldClass} />
        </div>
      </div>

      {!result.ok && result.error && <p role="alert" className="text-sm text-destructive">{result.error}</p>}

      <div className="flex items-center justify-between gap-2 pt-2">
        {note ? (
          confirmDelete ? (
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => startDelete(async () => { if ((await deleteNote(note.id)).ok) onDone(); })}
            >
              {deleting ? "Eliminando…" : "¿Seguro? Eliminar"}
            </Button>
          ) : (
            <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)} className="text-muted-foreground">
              Eliminar
            </Button>
          )
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onDone}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</Button>
        </div>
      </div>
    </form>
  );
}

function ModeButton({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors",
        active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {icon}
      {children}
    </button>
  );
}

/** Casilla redonda-cuadrada reutilizada en la tarjeta y en el editor. */
function CheckBox({ checked, onClick, label }: { checked: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "grid size-4 shrink-0 place-items-center rounded border transition-colors",
        checked ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/60 hover:border-foreground",
      )}
    >
      {checked && <Check className="size-3" strokeWidth={3} />}
    </button>
  );
}

/**
 * Editor de lista: cada fila tiene su casilla y su texto.
 * Enter crea una fila nueva debajo; Retroceso en una fila vacía la borra.
 */
function ChecklistEditor({ items, onChange }: { items: ChecklistItem[]; onChange: (items: ChecklistItem[]) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);

  // Mueve el cursor a la fila indicada después de pintar (p. ej. la recién creada)
  useEffect(() => {
    if (focusIndex === null) return;
    const input = refs.current[focusIndex];
    input?.focus();
    input?.setSelectionRange(input.value.length, input.value.length);
  }, [focusIndex, items.length]);

  const update = (index: number, patch: Partial<ChecklistItem>) => onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>, index: number) {
    if (e.key === "Enter") {
      e.preventDefault(); // no enviar el formulario
      onChange([...items.slice(0, index + 1), { text: "", done: false }, ...items.slice(index + 1)]);
      setFocusIndex(index + 1);
    } else if (e.key === "Backspace" && items[index].text === "" && items.length > 1) {
      e.preventDefault();
      onChange(items.filter((_, i) => i !== index));
      setFocusIndex(Math.max(0, index - 1));
    }
  }

  return (
    <div className="space-y-1 rounded-lg border border-input bg-input/30 p-2">
      {items.map((item, i) => (
        <div key={i} className="group/item flex items-center gap-2 rounded-md px-1">
          <CheckBox checked={item.done} onClick={() => update(i, { done: !item.done })} label={item.done ? "Marcar como pendiente" : "Marcar como hecho"} />
          <input
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={item.text}
            onChange={(e) => update(i, { text: e.target.value })}
            onKeyDown={(e) => onKeyDown(e, i)}
            onFocus={() => setFocusIndex(null)}
            maxLength={300}
            placeholder={i === 0 ? "Escribe y pulsa Enter para añadir otro" : ""}
            aria-label={`Elemento ${i + 1}`}
            className={cn("h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/60", item.done && "text-muted-foreground line-through")}
          />
          {items.length > 1 && (
            <button
              type="button"
              aria-label="Quitar elemento"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
              className="rounded p-0.5 text-muted-foreground opacity-0 hover:text-foreground group-hover/item:opacity-100 max-md:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => {
          onChange([...items, { text: "", done: false }]);
          setFocusIndex(items.length);
        }}
        className="inline-flex items-center gap-1 px-1 py-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <Plus className="size-3.5" />
        Añadir elemento
      </button>
    </div>
  );
}

/** Lista en la tarjeta: las casillas se marcan directamente, sin abrir la nota. */
function CardChecklist({ noteId, items }: { noteId: string; items: ChecklistItem[] }) {
  const [, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(items, (state, change: { index: number; done: boolean }) =>
    state.map((item, i) => (i === change.index ? { ...item, done: change.done } : item)),
  );
  const doneCount = optimistic.filter((i) => i.done).length;

  function toggle(index: number) {
    const done = !optimistic[index].done;
    startTransition(async () => {
      setOptimistic({ index, done });
      await toggleNoteItem(noteId, index, done);
    });
  }

  return (
    <div>
      <ul className="space-y-1.5">
        {optimistic.map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-sm">
            <span className="pt-0.5">
              <CheckBox checked={item.done} onClick={() => toggle(i)} label={item.done ? "Marcar como pendiente" : "Marcar como hecho"} />
            </span>
            <span className={cn("min-w-0 break-words text-foreground/80", item.done && "text-muted-foreground line-through")}>{item.text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        {doneCount} de {optimistic.length} hechos
      </p>
    </div>
  );
}
