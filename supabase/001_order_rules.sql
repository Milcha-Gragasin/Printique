-- Printique 001: order rules (run after security-fixes.sql)
-- Paste into Supabase → SQL Editor and run once. One transaction: all or nothing.
--
-- Adds:
--   * orders.ready_at / done_at        – when an order became Ready / Completed-or-Cancelled
--   * GCash guard                      – a GCash order can't go to Printing/Ready/Completed until its payment is Verified
--   * profiles.fb_name / pref_pay      – remembered Facebook name and payment method
--   * profiles.agreed_at               – when the customer ticked "I agree" on sign-up
--   * pause switch + daily cap         – enforced inside place_order()
--   * order_capacity()                 – tells the order page whether it can take orders
--   * save_preferences()               – customer edits their remembered details

begin;

-- 1. Timestamps -------------------------------------------------------------
alter table public.orders add column if not exists ready_at timestamptz;
alter table public.orders add column if not exists done_at  timestamptz;

update public.orders set ready_at = coalesce(updated_at, created_at)
 where status = 'Ready for pickup' and ready_at is null;
update public.orders set done_at = coalesce(updated_at, created_at)
 where status in ('Completed', 'Cancelled') and done_at is null;

-- 2. Status-change trigger: timestamps + GCash guard -------------------------
create or replace function public.orders_before_update()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if new.status is distinct from old.status then
    if new.pay = 'gcash' and coalesce(new.pay_status, '') <> 'Verified'
       and new.status in ('Printing', 'Ready for pickup', 'Completed') then
      raise exception 'Verify the GCash payment for % before moving it to %.', new.id, new.status;
    end if;
    if new.status = 'Ready for pickup' then new.ready_at := now(); end if;
    if new.status in ('Completed', 'Cancelled') then new.done_at := now(); end if;
  end if;
  return new;
end $function$;

drop trigger if exists orders_before_update on public.orders;
create trigger orders_before_update before update on public.orders
  for each row execute function public.orders_before_update();

-- 3. Customer preferences + consent -----------------------------------------
alter table public.profiles add column if not exists fb_name   text not null default '';
alter table public.profiles add column if not exists pref_pay  text;
alter table public.profiles add column if not exists agreed_at timestamptz;
alter table public.profiles drop constraint if exists profiles_pref_pay_check;
alter table public.profiles add constraint profiles_pref_pay_check check (pref_pay is null or pref_pay in ('gcash', 'cop'));

-- Copy the sign-up "I agree" tick (user metadata agreed = true) onto the new profile.
-- Runs on the profile insert made by the existing sign-up trigger, so that trigger is left untouched.
create or replace function public.profiles_set_agreed()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.agreed_at is null and exists (
       select 1 from auth.users u where u.id = new.id and u.raw_user_meta_data ->> 'agreed' = 'true') then
    new.agreed_at := now();
  end if;
  return new;
end $function$;

drop trigger if exists profiles_set_agreed on public.profiles;
create trigger profiles_set_agreed before insert on public.profiles
  for each row execute function public.profiles_set_agreed();

-- Customers change their remembered details through this function only
-- (their direct UPDATE rights on profiles stay limited to name and phone).
create or replace function public.save_preferences(p_fb_name text, p_pay text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if p_pay is not null and p_pay not in ('gcash', 'cop') then raise exception 'Choose a payment method.'; end if;
  update public.profiles
     set fb_name = left(btrim(coalesce(p_fb_name, '')), 80), pref_pay = p_pay
   where id = auth.uid();
end $function$;

revoke all on function public.save_preferences(text, text) from public, anon;
grant execute on function public.save_preferences(text, text) to authenticated;

-- 4. Capacity: pause switch + daily cap ---------------------------------------
-- settings.data.paused   = true/false
-- settings.data.pauseMsg = optional text shown to customers
-- settings.data.dailyCap = max online orders per day (Asia/Manila), blank = no limit
create or replace function public.order_capacity()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare
  v_set  jsonb;
  v_cap  int;
  v_used int;
begin
  select data into v_set from public.settings where id = 1;
  v_set := coalesce(v_set, '{}');
  v_cap := case when v_set ->> 'dailyCap' ~ '^\d+$' then (v_set ->> 'dailyCap')::int end;
  if v_cap is not null and v_cap > 0 then
    select count(*) into v_used from public.orders
     where id not like 'WI-%' and status <> 'Cancelled'
       and (created_at at time zone 'Asia/Manila')::date = (now() at time zone 'Asia/Manila')::date;
  end if;
  return jsonb_build_object(
    'paused',    coalesce(v_set ->> 'paused', 'false') = 'true',
    'message',   coalesce(v_set ->> 'pauseMsg', ''),
    'remaining', case when v_cap > 0 then greatest(v_cap - v_used, 0) end);
end $function$;

revoke all on function public.order_capacity() from public;
grant execute on function public.order_capacity() to anon, authenticated;

-- 5. place_order: security-fixes version + capacity check + remember preferences
create or replace function public.place_order(p_items jsonb, p_files text[], p_fbname text, p_notes text, p_pay text, p_ref text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid   uuid := auth.uid();
  v_ref   text := trim(coalesce(p_ref, ''));
  v_cap   jsonb;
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

  v_cap := public.order_capacity();
  if (v_cap ->> 'paused')::boolean then
    raise exception '%', coalesce(nullif(v_cap ->> 'message', ''),
      'We are not taking new online orders right now. Please check back later or message us on Facebook.');
  end if;
  if (v_cap ->> 'remaining')::int = 0 then
    raise exception 'We have reached today''s order limit. Please order again tomorrow, or message us on Facebook.';
  end if;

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

  -- remember the Facebook name and payment method for next time
  update public.profiles
     set pref_pay = p_pay,
         fb_name  = case when btrim(coalesce(p_fbname, '')) <> '' then left(btrim(p_fbname), 80) else fb_name end
   where id = v_uid;

  return v_id;
end $function$;

commit;

-- Check afterwards:
-- select public.order_capacity();
-- select tgname from pg_trigger where tgrelid = 'public.orders'::regclass and not tgisinternal;
