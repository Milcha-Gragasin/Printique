-- Printique: security fixes (2026-11-30)
-- Run once in Supabase → SQL Editor. Everything runs in one transaction:
-- if any statement fails, nothing is changed.

begin;

-- 1. Remove leftover default privileges the app never uses.
--    TRUNCATE ignores Row Level Security, so nobody but the owner should have it.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- 2. Fix "Add walk-in order" (admin only).
--    Before this, no one could insert into orders directly, so walk-ins failed.
--    Customers still can't insert: the policy only lets admins through, and
--    customers keep using place_order().
grant insert on public.orders to authenticated;
drop policy if exists "admin inserts orders" on public.orders;
create policy "admin inserts orders" on public.orders
  for insert with check (public.is_admin());

-- 3. place_order: same as before, plus
--    - at most 10 file names, each trimmed to 200 characters
--    - at most 10 orders per account per hour (stops scripted spam)
create or replace function public.place_order(p_items jsonb, p_files text[], p_fbname text, p_notes text, p_pay text, p_ref text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid   uuid := auth.uid();
  v_ref   text := trim(coalesce(p_ref, ''));
  v_it    jsonb;
  v_s     public.services;
  v_opt   jsonb;
  v_raw   text[];
  v_names text[];
  v_add   numeric;
  v_qty   int;
  v_cop   int;
  v_line  numeric;
  v_total numeric := 0;
  v_clean jsonb := '[]';
  v_id    text;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  if public.is_admin() then raise exception 'Admins manage orders from the admin page.'; end if;
  if (select count(*) from public.orders
       where user_id = v_uid and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'You have placed a lot of orders in the last hour. Please wait a little, or message us on Facebook.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Add at least one item to your order.';
  end if;
  if p_pay not in ('gcash', 'cop') then raise exception 'Choose a payment method.'; end if;
  if p_pay = 'gcash' and v_ref !~ '^\d{10,13}$' then
    raise exception 'Enter the 10-13 digit GCash reference number.';
  end if;
  if p_pay = 'cop' then v_ref := ''; end if;
  if coalesce(array_length(p_files, 1), 0) > 10 then
    raise exception 'List at most 10 file names.';
  end if;
  p_files := array(select left(btrim(f), 200) from unnest(coalesce(p_files, '{}')) f where btrim(f) <> '');

  for v_it in select e.value from jsonb_array_elements(p_items) e loop
    select * into v_s from public.services where id = (v_it ->> 'sid')::bigint and active;
    if not found then raise exception 'A service in your order is no longer available.'; end if;

    select e.value into v_opt from jsonb_array_elements(v_s.variants) e
     where coalesce(e.value ->> 'group', '') = coalesce(v_it ->> 'group', '')
       and coalesce(e.value ->> 'sub', '')   = coalesce(v_it ->> 'sub', '')
       and e.value ->> 'label' = v_it ->> 'opt'
     limit 1;
    if v_opt is null then raise exception 'One of your items has an option that no longer exists.'; end if;

    v_qty := (v_it ->> 'qty')::int;
    v_cop := case when v_s.ask_copies then coalesce((v_it ->> 'copies')::int, 1) else 1 end;
    if v_qty not between 1 and 500 or v_cop not between 1 and 500 then
      raise exception 'Quantity and copies must be whole numbers from 1 to 500.';
    end if;

    select coalesce(array_agg(x), '{}') into v_raw
      from jsonb_array_elements_text(coalesce(v_it -> 'addons', '[]')) x;
    select coalesce(array_agg(e.value ->> 'label'), '{}'),
           coalesce(sum((e.value ->> 'price')::numeric), 0)
      into v_names, v_add
      from jsonb_array_elements(v_s.addons) e
     where e.value ->> 'label' = any (v_raw);

    v_line  := round(((v_opt ->> 'price')::numeric + v_add) * v_qty * v_cop, 2);
    v_total := v_total + v_line;
    v_clean := v_clean || jsonb_build_object(
      'sid', v_s.id,
      'group', coalesce(v_it ->> 'group', ''),
      'sub', coalesce(v_it ->> 'sub', ''),
      'opt', v_it ->> 'opt',
      'item', left(coalesce(nullif(v_it ->> 'item', ''), v_it ->> 'opt'), 200),
      'addons', to_jsonb(v_names),
      'qty', v_qty,
      'copies', v_cop,
      'total', v_line);
  end loop;

  begin
    insert into public.orders (user_id, items, files, fbname, notes, pay, ref, pay_status, total)
    values (v_uid, v_clean, p_files,
            left(coalesce(p_fbname, ''), 80), left(coalesce(p_notes, ''), 300),
            p_pay, v_ref,
            case when p_pay = 'gcash' then 'Awaiting verification' else 'Pay at pickup' end,
            v_total)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'That GCash reference number was already used on another order. Please check the number or message the shop.';
  end;

  return v_id;
end $function$;

commit;

-- Check afterwards (should show no TRUNCATE, and orders/authenticated now has INSERT):
-- select table_name, grantee, string_agg(privilege_type, ', ') from information_schema.role_table_grants
--  where table_schema = 'public' and grantee in ('anon','authenticated') group by 1,2 order by 1,2;
