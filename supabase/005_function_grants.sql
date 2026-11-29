-- Printique 005: let the Edge Functions read and update what they need.
-- They run as service_role. It skips Row Level Security, but it still needs table privileges,
-- and this project's tables were never granted to it ("permission denied for table orders").
-- service_role is server-only: its key exists only inside Supabase (Edge Function secrets), never in the website.

begin;

grant usage on schema public to service_role;
grant select, update on public.orders   to service_role;  -- notify-ready sets emailed_at; purge-files clears uploads
grant select         on public.profiles to service_role;  -- customer's email
grant select         on public.settings to service_role;  -- shop name, address, hours
grant select         on public.services to service_role;  -- item names in the email

commit;
