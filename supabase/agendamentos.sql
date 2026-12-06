-- =====================================================================
-- Agendamentos (pg_cron + pg_net) — rodar UMA vez no SQL Editor do projeto,
-- depois do deploy das funções. Não é migration: depende da URL do projeto e
-- de um segredo, que ficam no Vault (nada disso vai para o repositório).
--
-- 1. Database → Extensions: habilite pg_cron e pg_net.
-- 2. Gere um segredo (ex.: openssl rand -hex 32) e configure o MESMO valor:
--      npx supabase secrets set CRON_SECRET=<segredo>
-- 3. Troque os dois valores abaixo e rode este arquivo.
-- =====================================================================

select vault.create_secret('https://<ref-do-projeto>.supabase.co', 'projeto_url');
select vault.create_secret('<segredo>', 'cron_secret');

-- Fila do WhatsApp (alertas e resumos pendentes): a cada minuto.
select cron.schedule('whatsapp-enviar', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'projeto_url') || '/functions/v1/whatsapp-enviar',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000)
$$);

-- Resumo diário: 11:00 UTC = 8h em Brasília.
select cron.schedule('resumo-diario', '0 11 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'projeto_url') || '/functions/v1/resumo-diario',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000)
$$);

-- Conferir:   select * from cron.job;  select * from cron.job_run_details order by start_time desc limit 20;
-- Desligar:   select cron.unschedule('whatsapp-enviar');  select cron.unschedule('resumo-diario');
