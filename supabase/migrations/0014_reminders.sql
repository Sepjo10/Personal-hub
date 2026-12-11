-- =============================================================
-- Personal Hub · Migración 0014: recordatorios con notificación
-- Cada tarea (y cada examen o entrega) puede tener varios avisos:
-- reminders = minutos de antelación, p. ej. {60, 30} = 1 h y 30 min antes.
-- Si no tiene hora, se toma como referencia las 09:00 de ese día.
--
-- Cómo se envían:
--   pg_cron (Supabase) llama cada minuto a /api/cron/reminders.
--   Esa ruta llama a due_reminders(secreto), que devuelve los avisos que
--   tocan ahora y los apunta como enviados (no se repiten).
-- Los exámenes y entregas pasan sus avisos a su tarea (trigger de 0013).
-- Ejecutar una sola vez en el SQL Editor de Supabase. Requiere 0011 y 0013.
-- =============================================================

-- 1. Columnas de avisos (como mucho 5, hasta 2 semanas de antelación)
alter table public.tasks
  add column reminders smallint[] not null default '{}',
  add constraint tasks_reminders_check check (
    cardinality(reminders) <= 5 and array_position(reminders, null) is null
    and 0 <= all (reminders) and 20160 >= all (reminders)
  );

alter table public.academic_dates
  add column reminders smallint[] not null default '{}',
  add constraint academic_dates_reminders_check check (
    cardinality(reminders) <= 5 and array_position(reminders, null) is null
    and 0 <= all (reminders) and 20160 >= all (reminders)
  );

-- 2. Avisos ya enviados (esquema privado: no accesible desde la API).
--    La clave incluye el momento del aviso: si cambias la fecha u hora, vuelve a avisar.
create table private.sent_reminders (
  task_id uuid not null references public.tasks (id) on delete cascade,
  minutes smallint not null,
  fire_at timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (task_id, minutes, fire_at)
);
alter table private.sent_reminders enable row level security;

-- 3. Examen/entrega → tarea, ahora también con los avisos (sustituye a la de 0013)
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

  insert into public.tasks (user_id, title, due_date, due_time, category, priority, status, completed_at, academic_date_id, reminders)
  values (
    new.user_id, v_title, new.date, new.time, 'Universidad', 'high',
    case when new.done then 'completed' else 'pending' end,
    case when new.done then now() end,
    new.id, new.reminders
  )
  on conflict (academic_date_id) do update set
    title        = excluded.title,
    due_date     = excluded.due_date,
    due_time     = excluded.due_time,
    status       = excluded.status,
    reminders    = excluded.reminders,
    completed_at = case when excluded.status = 'completed' then coalesce(public.tasks.completed_at, now()) end
  where (public.tasks.title, public.tasks.due_date, public.tasks.due_time, public.tasks.status, public.tasks.reminders)
        is distinct from (excluded.title, excluded.due_date, excluded.due_time, excluded.status, excluded.reminders);

  return new;
end;
$$;

drop trigger academic_dates_sync_task on public.academic_dates;
create trigger academic_dates_sync_task
  after insert or update of title, kind, date, time, done, subject_id, reminders on public.academic_dates
  for each row execute function public.sync_task_from_academic_date();

-- 4. Tarea → examen/entrega, también con los avisos (sustituye a la de 0013)
create or replace function public.sync_academic_date_from_task()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.academic_dates d set
    done      = (new.status = 'completed'),
    date      = new.due_date,
    time      = new.due_time,
    reminders = new.reminders
  where d.id = new.academic_date_id
    and (d.done, d.date, d.time, d.reminders)
        is distinct from (new.status = 'completed', new.due_date, new.due_time, new.reminders);
  return new;
end;
$$;

drop trigger tasks_sync_academic_date on public.tasks;
create trigger tasks_sync_academic_date
  after update of status, due_date, due_time, reminders on public.tasks
  for each row
  when (new.academic_date_id is not null)
  execute function public.sync_academic_date_from_task();

-- 5. Avisos que tocan ahora (para el cron). Comprueba el secreto como daily_digest().
--    Solo tareas pendientes y avisos de los últimos 15 minutos (si el cron se retrasa,
--    no llegan avisos viejos de golpe). Los marca como enviados en la misma consulta.
create or replace function public.due_reminders(p_secret text)
returns table (
  endpoint text, p256dh text, auth text,
  task_id uuid, title text, due_date date, due_time time, minutes smallint
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_secret is null or not exists (
    select 1 from private.cron_secret c where c.secret_hash = extensions.digest(p_secret, 'sha256')
  ) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  return query
  with due as (
    select t.id, t.user_id, t.title, t.due_date, t.due_time, m.minutes,
           ((t.due_date + coalesce(t.due_time, time '09:00')) at time zone 'Europe/Madrid')
             - make_interval(mins => m.minutes) as fire_at
    from public.tasks t
    cross join lateral unnest(t.reminders) as m(minutes)
    where t.status = 'pending' and cardinality(t.reminders) > 0
      and t.due_date between current_date - 1 and current_date + 15
  ),
  marked as (
    insert into private.sent_reminders (task_id, minutes, fire_at)
    select d.id, d.minutes, d.fire_at from due d
    where d.fire_at <= now() and d.fire_at > now() - interval '15 minutes'
    on conflict do nothing
    returning private.sent_reminders.task_id, private.sent_reminders.minutes
  )
  select s.endpoint, s.p256dh, s.auth, d.id, d.title, d.due_date, d.due_time, d.minutes
  from marked mk
  join due d on d.id = mk.task_id and d.minutes = mk.minutes
  join public.push_subscriptions s on s.user_id = d.user_id;
end;
$$;

revoke execute on function public.due_reminders(text) from public;
grant execute on function public.due_reminders(text) to anon;

-- 6. Ocio › Actividades: nuevo tipo "Deporte" (sport)
alter table public.activities drop constraint activities_type_check;
alter table public.activities add constraint activities_type_check
  check (type in ('flight', 'trip', 'cinema', 'concert', 'medical', 'event', 'sport'));
