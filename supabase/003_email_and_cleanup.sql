-- Printique 003: "order is ready" emails + daily cleanup of old print files
-- Run AFTER 001 and 002, and AFTER deploying the two Edge Functions (see supabase/README.md).
--
-- Before running, store two secrets in Vault (run these 2 lines once, with your own values,
-- in the SQL editor; they are NOT saved in this repo):
--
--   select vault.create_secret('https://edarmbfyexhppaqempkg.supabase.co', 'printique_project_url');
--   select vault.create_secret('<the same long random HOOK_SECRET you set on the Edge Functions>', 'printique_hook_secret');
--
-- Needs the pg_net and pg_cron extensions (Dashboard → Database → Extensions, or the lines below).

create extension if not exists pg_net;
create extension if not exists pg_cron;

begin;

alter table public.orders add column if not exists emailed_at timestamptz;

-- Calls one of our Edge Functions in the background (pg_net is asynchronous: it never slows the update down).
create or replace function public.printique_call(p_fn text, p_body jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_url    text := (select decrypted_secret from vault.decrypted_secrets where name = 'printique_project_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'printique_hook_secret');
begin
  if v_url is null or v_secret is null then
    raise warning 'Printique: Vault secrets missing, % not called', p_fn;
    return;
  end if;
  perform net.http_post(
    url     := v_url || '/functions/v1/' || p_fn,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', v_secret),
    body    := p_body);
end $function$;

revoke all on function public.printique_call(text, jsonb) from public, anon, authenticated;

-- When an online order turns "Ready for pickup", ask notify-ready to email the customer.
create or replace function public.orders_after_ready()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.status = 'Ready for pickup' and old.status is distinct from new.status and new.id not like 'WI-%' then
    perform public.printique_call('notify-ready', jsonb_build_object('id', new.id));
  end if;
  return null;
end $function$;

drop trigger if exists orders_after_ready on public.orders;
create trigger orders_after_ready after update on public.orders
  for each row execute function public.orders_after_ready();

commit;

-- Daily at 03:00 Philippine time (19:00 UTC): delete print files of orders
-- that were Completed or Cancelled more than 14 days ago. Receipts are kept.
select cron.unschedule('printique-purge-files') where exists (select 1 from cron.job where jobname = 'printique-purge-files');
select cron.schedule('printique-purge-files', '0 19 * * *', $$ select public.printique_call('purge-files', '{}'::jsonb) $$);

-- Check afterwards:
-- select jobname, schedule from cron.job;
-- select id, status_code, content from net._http_response order by created desc limit 5;
