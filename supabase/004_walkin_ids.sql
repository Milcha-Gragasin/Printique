-- Printique: walk-in order numbers come from the database.
-- Before: the admin's browser guessed the next WI-xxxx number, so two admins
-- saving at the same moment could clash. Now the site inserts id = 'WI-NEW'
-- and this trigger swaps in the next number from a sequence.
-- Safe to run more than once.

begin;

create sequence if not exists public.walkin_seq;

-- Continue after the highest walk-in number already used.
select setval('public.walkin_seq',
              coalesce((select max(substring(id from 4)::int) from public.orders where id ~ '^WI-\d+$'), 0) + 1,
              false);

-- Only the trigger below (running as the owner) uses the sequence.
revoke all on sequence public.walkin_seq from public, anon, authenticated;

create or replace function public.orders_walkin_id()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.id = 'WI-NEW' then
    new.id := 'WI-' || lpad(nextval('public.walkin_seq')::text, 4, '0');
  end if;
  return new;
end $function$;

drop trigger if exists orders_walkin_id on public.orders;
create trigger orders_walkin_id before insert on public.orders
  for each row execute function public.orders_walkin_id();

commit;
