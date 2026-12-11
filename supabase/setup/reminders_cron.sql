-- =============================================================
-- Personal Hub · Programar los recordatorios (pg_cron en Supabase)
-- El cron gratuito de Vercel solo puede ejecutarse una vez al día, así que
-- quien llama cada minuto a /api/cron/reminders es pg_cron, dentro de Supabase.
--
-- ANTES DE EJECUTAR, sustituye los dos valores entre <...>:
--   <TU_CRON_SECRET> : el mismo valor que la variable CRON_SECRET de Vercel.
--   <TU_DOMINIO>     : el dominio de tu app en Vercel (sin https:// ni barra final).
-- El secreto se guarda cifrado en Supabase Vault, no en texto plano en el job.
-- NO guardes este archivo con los valores reales en Git: ejecútalo y descarta los cambios.
-- Ejecutar una sola vez en el SQL Editor (después de la migración 0014).
-- =============================================================

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Secreto en Vault (cifrado)
select vault.create_secret('<TU_CRON_SECRET>', 'personalhub_cron_secret', 'Secreto del cron de recordatorios');

-- Cada minuto: llama a la ruta de recordatorios con el secreto
select cron.schedule(
  'personalhub-reminders',
  '* * * * *',
  $$
  select net.http_get(
    url := 'https://<TU_DOMINIO>/api/cron/reminders',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'personalhub_cron_secret')
    ),
    timeout_milliseconds := 10000
  );
  $$
);

-- Comprobaciones útiles:
--   select * from cron.job;                                         -- el job existe
--   select * from cron.job_run_details order by start_time desc limit 5;  -- se ejecuta
--   select status_code, created from net._http_response order by created desc limit 5; -- 200 = OK
-- Para pararlo:  select cron.unschedule('personalhub-reminders');
