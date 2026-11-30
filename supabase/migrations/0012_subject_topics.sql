-- =============================================================
-- Personal Hub · Migración 0012: temas por asignatura
-- El progreso deja de ser un porcentaje a ojo (0-100) y pasa a
-- medirse en temas:
--   subjects.topics       lista ordenada de temas (el total es el 100 %)
--   subjects.class_topic  tema por el que va la clase (0 = sin empezar)
--   subjects.my_topic     tema por el que vas tú
--   academic_dates.topics números de tema (1, 2, 3…) que entran en
--                         cada examen o entrega
-- Son columnas nuevas en tablas que ya tienen RLS por user_id, así que
-- heredan sus políticas: no hace falta ninguna tabla ni política nueva.
-- La columna antigua subjects.progress se conserva, pero la app ya no la usa.
-- Ejecutar una sola vez en el SQL Editor de Supabase.
-- =============================================================

alter table public.subjects
  add column topics      text[]   not null default '{}',
  add column class_topic smallint not null default 0,
  add column my_topic    smallint not null default 0,
  add constraint subjects_topics_size  check (cardinality(topics) <= 100),
  add constraint subjects_topics_text  check (char_length(array_to_string(topics, '')) <= 10000),
  add constraint subjects_topics_nulls check (array_position(topics, null) is null),
  add constraint subjects_class_topic  check (class_topic between 0 and cardinality(topics)),
  add constraint subjects_my_topic     check (my_topic between 0 and cardinality(topics));

alter table public.academic_dates
  add column topics smallint[] not null default '{}',
  add constraint academic_dates_topics_size  check (cardinality(topics) <= 100),
  add constraint academic_dates_topics_nulls check (array_position(topics, null) is null),
  add constraint academic_dates_topics_range check (0 < all (topics) and 101 > all (topics));
