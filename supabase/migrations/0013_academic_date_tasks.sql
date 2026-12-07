-- =============================================================
-- Personal Hub · Migración 0013: exámenes y entregas también como tareas
-- Cada examen o entrega de Universidad crea automáticamente una tarea
-- de prioridad alta en su día (categoría "Universidad"), así aparece en
-- Hoy, en Prioridades del día y en el resumen de tareas.
--
-- Sincronización (con triggers, en la base de datos):
--   examen/entrega → tarea : al crear, editar o marcar como hecho.
--   tarea → examen/entrega : al completarla o cambiarle fecha u hora.
--   Borrar el examen borra su tarea (on delete cascade).
--   Borrar solo la tarea deja el examen; si luego editas el examen, la tarea vuelve.
-- Los triggers se ejecutan con los permisos del usuario (security invoker),
-- así que RLS sigue aplicándose: nadie puede tocar tareas de otro.
-- Ejecutar una sola vez en el SQL Editor de Supabase.
-- =============================================================

-- 1. Enlace tarea ↔ examen/entrega (como mucho una tarea por examen)
alter table public.tasks
  add column academic_date_id uuid unique references public.academic_dates (id) on delete cascade;

-- 2. Examen/entrega → tarea
create or replace function public.sync_task_from_academic_date()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_subject text;
  v_title   text;
begin
  select s.name into v_subject from public.subjects s where s.id = new.subject_id;
  v_title := left(
    case when new.kind = 'exam' then 'Examen: ' else 'Entrega: ' end
      || new.title || coalesce(' · ' || v_subject, ''),
    200
  );

  insert into public.tasks (user_id, title, due_date, due_time, category, priority, status, completed_at, academic_date_id)
  values (
    new.user_id, v_title, new.date, new.time, 'Universidad', 'high',
    case when new.done then 'completed' else 'pending' end,
    case when new.done then now() end,
    new.id
  )
  on conflict (academic_date_id) do update set
    title        = excluded.title,
    due_date     = excluded.due_date,
    due_time     = excluded.due_time,
    status       = excluded.status,
    completed_at = case when excluded.status = 'completed' then coalesce(public.tasks.completed_at, now()) end
  -- Solo escribe si algo cambia (evita bucles con el trigger inverso)
  where (public.tasks.title, public.tasks.due_date, public.tasks.due_time, public.tasks.status)
        is distinct from (excluded.title, excluded.due_date, excluded.due_time, excluded.status);

  return new;
end;
$$;

create trigger academic_dates_sync_task
  after insert or update of title, kind, date, time, done, subject_id on public.academic_dates
  for each row execute function public.sync_task_from_academic_date();

-- 3. Tarea → examen/entrega (completar o mover de día desde el planificador)
create or replace function public.sync_academic_date_from_task()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.academic_dates d set
    done = (new.status = 'completed'),
    date = new.due_date,
    time = new.due_time
  where d.id = new.academic_date_id
    and (d.done, d.date, d.time) is distinct from (new.status = 'completed', new.due_date, new.due_time);
  return new;
end;
$$;

create trigger tasks_sync_academic_date
  after update of status, due_date, due_time on public.tasks
  for each row
  when (new.academic_date_id is not null)
  execute function public.sync_academic_date_from_task();

-- 4. Crea las tareas de los exámenes y entregas que ya existían
insert into public.tasks (user_id, title, due_date, due_time, category, priority, status, completed_at, academic_date_id)
select
  d.user_id,
  left(case when d.kind = 'exam' then 'Examen: ' else 'Entrega: ' end || d.title || coalesce(' · ' || s.name, ''), 200),
  d.date, d.time, 'Universidad', 'high',
  case when d.done then 'completed' else 'pending' end,
  case when d.done then now() end,
  d.id
from public.academic_dates d
left join public.subjects s on s.id = d.subject_id
on conflict (academic_date_id) do nothing;
