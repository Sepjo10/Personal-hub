"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import { Circle, CircleCheck, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/common/date-picker";
import { FormActions } from "@/components/common/form-actions";
import { Modal, fieldClass, labelClass } from "@/components/common/modal";
import { Pill } from "@/components/common/pill";
import { ProgressBar } from "@/components/common/progress-bar";
import { TimeField } from "@/components/common/time-field";
import { ReminderPicker } from "@/components/common/reminder-picker";
import { daysBetween, formatDate, relativeDayLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AcademicDate, Subject } from "@/types/academic";
import {
  deleteAcademicDate,
  deleteSubject,
  saveAcademicDate,
  saveSubject,
  setAcademicDateDone,
  setSubjectTopic,
  type AcademicActionResult,
} from "./university-actions";

type Editing = { kind: "subject"; item?: Subject } | { kind: "date"; item?: AcademicDate } | null;

const titles = {
  subject: ["Nueva asignatura", "Editar asignatura"],
  date: ["Nuevo examen o entrega", "Editar examen o entrega"],
} as const;

const percent = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

/** [1, 2, 3, 5, 7, 8] → "1–3, 5, 7–8" */
function topicRanges(nums: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < nums.length; i++) {
    const start = nums[i];
    while (nums[i + 1] === nums[i] + 1) i++;
    parts.push(start === nums[i] ? `${start}` : `${start}–${nums[i]}`);
  }
  return parts.join(", ");
}

/** Universidad (cliente): asignaturas medidas por temas y exámenes/entregas vinculados a esos temas. */
export function UniversityBoard({ subjects, dates, today }: { subjects: Subject[]; dates: AcademicDate[]; today: string }) {
  const [editing, setEditing] = useState<Editing>(null);
  const [showDone, setShowDone] = useState(false);
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const activeSubjects = subjects.filter((s) => s.active);
  const visibleDates = dates.filter((d) => (showDone ? true : !d.done && d.date >= today));
  const close = () => setEditing(null);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* ---- Asignaturas ---- */}
      <section className="glass self-start rounded-2xl p-5 lg:col-span-2">
        <Header title="Asignaturas" onAdd={() => setEditing({ kind: "subject" })} addLabel="Asignatura" />
        {subjects.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Añade tus asignaturas con su lista de temas. Después podrás marcar por qué tema va la clase y por cuál vas tú.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {subjects.map((s) => (
              <SubjectCard key={s.id} subject={s} onEdit={() => setEditing({ kind: "subject", item: s })} />
            ))}
          </div>
        )}
      </section>

      {/* ---- Exámenes y entregas ---- */}
      <section className="glass self-start rounded-2xl p-5">
        <Header title="Exámenes y entregas" onAdd={() => setEditing({ kind: "date" })} addLabel="Añadir" />
        {visibleDates.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay exámenes ni entregas pendientes.</p>
        ) : (
          <ul className="space-y-2">
            {visibleDates.map((d) => (
              <DateItem
                key={d.id}
                date={d}
                today={today}
                subject={d.subjectId ? subjectById.get(d.subjectId) : undefined}
                onEdit={() => setEditing({ kind: "date", item: d })}
              />
            ))}
          </ul>
        )}
        <button type="button" onClick={() => setShowDone((v) => !v)} className="mt-3 text-xs text-muted-foreground hover:text-foreground">
          {showDone ? "Ocultar pasadas y completadas" : "Ver también pasadas y completadas"}
        </button>
      </section>

      <Modal open={editing !== null} onClose={close} title={editing ? titles[editing.kind][editing.item ? 1 : 0] : ""}>
        {editing?.kind === "subject" && <SubjectForm key={editing.item?.id ?? "new"} subject={editing.item} onDone={close} />}
        {editing?.kind === "date" && (
          <DateForm key={editing.item?.id ?? "new"} date={editing.item} subjects={activeSubjects} today={today} onDone={close} />
        )}
      </Modal>
    </div>
  );
}

function Header({ title, onAdd, addLabel }: { title: string; onAdd?: () => void; addLabel: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      {onAdd && (
        <Button size="sm" variant="outline" onClick={onAdd}>
          <Plus />
          {addLabel}
        </Button>
      )}
    </div>
  );
}

// ---------- Tarjeta de asignatura: dos barras (clase y tú) ----------

type Position = { classTopic: number; myTopic: number };

function SubjectCard({ subject: s, onEdit }: { subject: Subject; onEdit: () => void }) {
  const total = s.topics.length;
  // Los botones +/- se reflejan al instante; si el servidor falla, vuelve al valor real.
  const [pos, setPos] = useOptimistic<Position, Partial<Position>>(
    { classTopic: s.classTopic, myTopic: s.myTopic },
    (state, patch) => ({ ...state, ...patch }),
  );
  const [, startTransition] = useTransition();
  const move = (who: "class" | "me", value: number) =>
    startTransition(async () => {
      setPos(who === "class" ? { classTopic: value } : { myTopic: value });
      await setSubjectTopic(s.id, who, value);
    });

  const gap = pos.classTopic - pos.myTopic;

  return (
    <div className={cn("rounded-xl bg-white/[0.03] p-4", !s.active && "opacity-50")}>
      <button type="button" onClick={onEdit} className="block w-full text-left hover:text-primary">
        <div className="mb-1 flex items-center justify-between gap-2">
          <p className="truncate font-medium">{s.name}</p>
          {s.code && <Pill className="bg-primary/15 text-primary">{s.code}</Pill>}
        </div>
        <p className="mb-3 text-xs text-muted-foreground">
          {s.professor ?? (s.active ? `${total} temas` : "Archivada")}
          {s.professor && ` · ${total} temas`}
        </p>
      </button>

      {total === 0 ? (
        <button type="button" onClick={onEdit} className="text-xs text-primary hover:underline">
          Añade la lista de temas para ver el progreso
        </button>
      ) : (
        <div className="space-y-3">
          <TopicRow label="Clase" value={pos.classTopic} total={total} barClass="bg-sky-400" onChange={(v) => move("class", v)} />
          <TopicRow
            label="Tú"
            value={pos.myTopic}
            total={total}
            current={pos.myTopic > 0 ? s.topics[pos.myTopic - 1] : undefined}
            onChange={(v) => move("me", v)}
          />
          <p className={cn("text-xs", gap > 0 ? "text-amber-300" : "text-muted-foreground")}>
            {gap > 0
              ? `Vas ${gap} ${gap === 1 ? "tema" : "temas"} por detrás de la clase`
              : gap < 0
                ? `Vas ${-gap} ${gap === -1 ? "tema" : "temas"} por delante de la clase`
                : "Vas al día con la clase"}
          </p>
        </div>
      )}
    </div>
  );
}

function TopicRow({
  label,
  value,
  total,
  current,
  barClass,
  onChange,
}: {
  label: string;
  value: number;
  total: number;
  current?: string;
  barClass?: string;
  onChange: (value: number) => void;
}) {
  const stepClass =
    "grid size-6 place-items-center rounded-md border border-input bg-input/30 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30";
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        <span className="min-w-0 truncate text-muted-foreground">
          <span className="font-medium text-foreground">{label}</span> · tema {value} de {total}
          {current && ` · ${current}`}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="w-9 text-right tabular-nums">{percent(value, total)}%</span>
          <button type="button" aria-label={`${label}: tema anterior`} disabled={value <= 0} onClick={() => onChange(value - 1)} className={stepClass}>
            <Minus className="size-3" />
          </button>
          <button type="button" aria-label={`${label}: tema siguiente`} disabled={value >= total} onClick={() => onChange(value + 1)} className={stepClass}>
            <Plus className="size-3" />
          </button>
        </span>
      </div>
      <ProgressBar value={percent(value, total)} className={barClass} />
    </div>
  );
}

// ---------- Examen o entrega: temas que entran y cuántos llevas ----------

function DateItem({ date: d, today, subject, onEdit }: { date: AcademicDate; today: string; subject?: Subject; onEdit: () => void }) {
  const [, startTransition] = useTransition();
  const Icon = d.done ? CircleCheck : Circle;
  const days = daysBetween(today, d.date);

  // Solo cuentan los temas que siguen existiendo en la asignatura.
  const topics = subject ? d.topics.filter((n) => n <= subject.topics.length) : [];
  const ready = subject ? topics.filter((n) => n <= subject.myTopic).length : 0;
  const notInClass = subject ? topics.filter((n) => n > subject.classTopic).length : 0;
  const left = topics.length - ready;

  return (
    <li className="flex items-start gap-3 rounded-xl bg-white/[0.03] p-3">
      <button
        type="button"
        aria-label={d.done ? "Marcar como pendiente" : "Marcar como hecho"}
        onClick={() => startTransition(async () => void (await setAcademicDateDone(d.id, !d.done)))}
        className="mt-0.5"
      >
        <Icon className={cn("size-4", d.done ? "text-primary" : "text-muted-foreground hover:text-foreground")} />
      </button>
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <div className="flex items-center justify-between gap-2">
          <p className={cn("truncate text-sm font-medium", d.done && "text-muted-foreground line-through")}>{d.title}</p>
          <Pill className={d.kind === "exam" ? "bg-rose-400/15 text-rose-300" : "bg-amber-400/15 text-amber-300"}>
            {d.kind === "exam" ? "Examen" : "Entrega"}
          </Pill>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {subject && `${subject.name} · `}
          <span className="capitalize">{relativeDayLabel(d.date, today)}</span> ({formatDate(d.date, { day: "numeric", month: "short" })}
          {d.time && `, ${d.time}`})
        </p>
        {!d.done && days >= 0 && (
          <p className={cn("mt-1 text-xs font-medium", days <= 3 ? "text-rose-300" : days <= 7 ? "text-amber-300" : "text-foreground/80")}>
            {days === 0 ? "Es hoy" : days === 1 ? "Falta 1 día" : `Faltan ${days} días`}
            {left > 0 && ` · te ${left === 1 ? "queda 1 tema" : `quedan ${left} temas`}`}
          </p>
        )}
        {topics.length > 0 && (
          <div className="mt-2">
            <div className="mb-1 flex justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">Temas {topicRanges(topics)}</span>
              <span className="shrink-0 tabular-nums">
                {ready} de {topics.length} listos
              </span>
            </div>
            <ProgressBar value={percent(ready, topics.length)} />
            {notInClass > 0 && (
              <p className="mt-1 text-[11px] text-muted-foreground/80">
                {notInClass === 1 ? "1 tema aún no se ha dado en clase" : `${notInClass} temas aún no se han dado en clase`}
              </p>
            )}
          </div>
        )}
      </button>
    </li>
  );
}

// ---------- Formularios ----------

/** Hook común: conecta un formulario con su Server Action y cierra al terminar bien. */
function useSave(action: (fd: FormData) => Promise<AcademicActionResult>, onDone: () => void) {
  return useActionState<AcademicActionResult, FormData>(async (_prev, fd) => {
    const res = await action(fd);
    if (res.ok) onDone();
    return res;
  }, { ok: true });
}

function ErrorText({ result }: { result: AcademicActionResult }) {
  return !result.ok && result.error ? <p role="alert" className="text-sm text-destructive">{result.error}</p> : null;
}

function SubjectForm({ subject, onDone }: { subject?: Subject; onDone: () => void }) {
  const [result, action, pending] = useSave((fd) => saveSubject(subject?.id ?? null, fd), onDone);
  const [topicsText, setTopicsText] = useState(subject?.topics.join("\n") ?? "");
  const [classTopic, setClassTopic] = useState(subject?.classTopic ?? 0);
  const [myTopic, setMyTopic] = useState(subject?.myTopic ?? 0);
  const topics = topicsText.split("\n").map((t) => t.trim()).filter(Boolean);
  const total = topics.length;

  const topicSelect = (id: string, name: string, value: number, set: (v: number) => void) => (
    <select id={id} name={name} value={Math.min(value, total)} onChange={(e) => set(Number(e.target.value))} className={fieldClass}>
      <option value={0}>Sin empezar</option>
      {topics.map((t, i) => (
        <option key={i} value={i + 1}>
          {i + 1}. {t}
        </option>
      ))}
    </select>
  );

  return (
    <form action={action} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label htmlFor="s-name" className={labelClass}>Nombre</label>
          <input id="s-name" name="name" required maxLength={100} defaultValue={subject?.name} autoFocus className={fieldClass} />
        </div>
        <div>
          <label htmlFor="s-code" className={labelClass}>Siglas (opcional)</label>
          <input id="s-code" name="code" maxLength={20} defaultValue={subject?.code} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="s-prof" className={labelClass}>Profesor/a (opcional)</label>
          <input id="s-prof" name="professor" maxLength={100} defaultValue={subject?.professor} className={fieldClass} />
        </div>
        <div className="col-span-2">
          <label htmlFor="s-topics" className={labelClass}>
            Temas, uno por línea ({total} {total === 1 ? "tema" : "temas"} = 100 %)
          </label>
          <textarea
            id="s-topics"
            name="topics"
            rows={6}
            value={topicsText}
            onChange={(e) => setTopicsText(e.target.value)}
            placeholder={"Introducción\nListas y árboles\nGrafos…"}
            className={`${fieldClass} h-auto py-2`}
          />
          <p className="mt-1 text-xs text-muted-foreground/70">
            Los exámenes se vinculan por número de tema: si insertas un tema en medio, revisa los exámenes de esta asignatura.
          </p>
        </div>
        <div>
          <label htmlFor="s-class" className={labelClass}>La clase va por</label>
          {topicSelect("s-class", "classTopic", classTopic, setClassTopic)}
        </div>
        <div>
          <label htmlFor="s-me" className={labelClass}>Yo voy por</label>
          {topicSelect("s-me", "myTopic", myTopic, setMyTopic)}
        </div>
        <div>
          <label htmlFor="s-start" className={labelClass}>Inicio del periodo</label>
          <DatePicker id="s-start" name="periodStart" defaultValue={subject?.periodStart} allowEmpty />
        </div>
        <div>
          <label htmlFor="s-end" className={labelClass}>Fin del periodo</label>
          <DatePicker id="s-end" name="periodEnd" defaultValue={subject?.periodEnd} allowEmpty />
        </div>
        <label className="col-span-2 flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={subject?.active ?? true} className="size-4 accent-[var(--primary)]" />
          Asignatura activa (desmárcala al terminar el curso para archivarla)
        </label>
      </div>
      <ErrorText result={result} />
      <FormActions pending={pending} onCancel={onDone} onDone={onDone} onDelete={subject ? () => deleteSubject(subject.id) : undefined} />
      {subject && <p className="text-xs text-muted-foreground/70">Al eliminar una asignatura se eliminan también sus exámenes y entregas.</p>}
    </form>
  );
}

function DateForm({ date, subjects, today, onDone }: { date?: AcademicDate; subjects: Subject[]; today: string; onDone: () => void }) {
  const [result, action, pending] = useSave((fd) => saveAcademicDate(date?.id ?? null, fd), onDone);
  const [subjectId, setSubjectId] = useState(date?.subjectId ?? "");
  const [selected, setSelected] = useState<Set<number>>(() => new Set(date?.topics ?? []));
  const subject = subjects.find((s) => s.id === subjectId);
  const numbers = subject ? subject.topics.map((_, i) => i + 1) : [];

  const toggle = (n: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  const quickLink = "text-xs text-primary hover:underline";

  return (
    <form action={action} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label htmlFor="d-title" className={labelClass}>Título</label>
          <input id="d-title" name="title" required maxLength={150} defaultValue={date?.title} autoFocus placeholder="Examen parcial, Práctica 3…" className={fieldClass} />
        </div>
        <div>
          <label htmlFor="d-kind" className={labelClass}>Tipo</label>
          <select id="d-kind" name="kind" defaultValue={date?.kind ?? "exam"} className={fieldClass}>
            <option value="exam">Examen</option>
            <option value="deadline">Entrega</option>
          </select>
        </div>
        <div>
          <label htmlFor="d-subject" className={labelClass}>Asignatura</label>
          <select
            id="d-subject"
            name="subjectId"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setSelected(new Set());
            }}
            className={fieldClass}
          >
            <option value="">Ninguna</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="d-date" className={labelClass}>Fecha</label>
          <DatePicker id="d-date" name="date" defaultValue={date?.date ?? today} />
        </div>
        <div>
          <label htmlFor="d-time" className={labelClass}>Hora (opcional)</label>
          <TimeField id="d-time" name="time" defaultValue={date?.time} />
        </div>

        {subject && (
          <fieldset className="col-span-2" aria-label="Temas que entran">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className={cn(labelClass, "mb-0")}>Temas que entran ({selected.size})</span>
              {numbers.length > 0 && (
                <span className="flex gap-3">
                  <button type="button" className={quickLink} onClick={() => setSelected(new Set(numbers))}>Todos</button>
                  {subject.classTopic > 0 && (
                    <button type="button" className={quickLink} onClick={() => setSelected(new Set(numbers.slice(0, subject.classTopic)))}>
                      Hasta donde va la clase
                    </button>
                  )}
                  <button type="button" className={quickLink} onClick={() => setSelected(new Set())}>Ninguno</button>
                </span>
              )}
            </div>
            {numbers.length === 0 ? (
              <p className="text-xs text-muted-foreground">Esta asignatura aún no tiene temas. Añádelos editándola.</p>
            ) : (
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-input p-2">
                {subject.topics.map((t, i) => (
                  <label key={i} className="flex items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-white/[0.04]">
                    <input
                      type="checkbox"
                      name="topics"
                      value={i + 1}
                      checked={selected.has(i + 1)}
                      onChange={() => toggle(i + 1)}
                      className="size-4 accent-[var(--primary)]"
                    />
                    <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">{i + 1}.</span>
                    <span className="truncate">{t}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        )}
      </div>
      <ReminderPicker defaultValue={date?.reminders} />
      <ErrorText result={result} />
      <FormActions pending={pending} onCancel={onDone} onDone={onDone} onDelete={date ? () => deleteAcademicDate(date.id) : undefined} />
    </form>
  );
}
