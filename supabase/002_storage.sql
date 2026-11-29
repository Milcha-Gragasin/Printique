-- Printique 002: file uploads + GCash receipt photos (run after 001)
-- Paste into Supabase → SQL Editor and run once.
--
-- Two PRIVATE buckets:
--   order-files : print files, 25 MB each. Deleted 14 days after the order is done (see 004 + purge-files).
--   receipts    : GCash receipt screenshots, images only, 5 MB each. Kept as payment evidence.
-- Object path: {user_id}/{order_id}/{random}-{file name}
-- Customers can add files only to their own Pending orders and read only their own files.
-- Admins can read and delete everything. Nobody but admins can overwrite or delete.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('order-files', 'order-files', false, 26214400, null),
  ('receipts',    'receipts',    false, 5242880,
     array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- What was uploaded, per order: [{path, name, size, kind: 'file' | 'receipt', at}]
alter table public.orders add column if not exists uploads jsonb not null default '[]';
alter table public.orders add column if not exists files_deleted_at timestamptz;

-- Helper: the order in the object path belongs to the caller and is still Pending.
create or replace function public.can_upload_to(p_name text)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select auth.uid() is not null
     and (storage.foldername(p_name))[1] = auth.uid()::text
     and exists (select 1 from public.orders o
                  where o.id = (storage.foldername(p_name))[2]
                    and o.user_id = auth.uid()
                    and o.status = 'Pending'
                    and jsonb_array_length(o.uploads) < 20);
$function$;

revoke all on function public.can_upload_to(text) from public, anon;
grant execute on function public.can_upload_to(text) to authenticated;

drop policy if exists "printique customers upload" on storage.objects;
create policy "printique customers upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('order-files', 'receipts')
    and public.can_upload_to(name)
    and (bucket_id = 'receipts'
         or lower(storage.extension(name)) = any (array['pdf','doc','docx','xls','xlsx','csv','ppt','pptx','pub','txt','rtf',
              'odt','ods','odp','jpg','jpeg','png','gif','bmp','webp','tif','tiff','heic']))
  );

drop policy if exists "printique read own or admin" on storage.objects;
create policy "printique read own or admin" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('order-files', 'receipts')
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

drop policy if exists "printique admin delete" on storage.objects;
create policy "printique admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id in ('order-files', 'receipts') and public.is_admin());

-- Record an uploaded object on its order. Checks the object really exists,
-- sits under the caller's own Pending order, and takes the size from Storage.
create or replace function public.attach_upload(p_id text, p_path text, p_name text, p_kind text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_bucket text := case p_kind when 'file' then 'order-files' when 'receipt' then 'receipts' end;
  v_size   bigint;
  v_entry  jsonb;
begin
  if auth.uid() is null then raise exception 'Please log in first.'; end if;
  if v_bucket is null then raise exception 'Unknown upload type.'; end if;
  if p_path not like auth.uid()::text || '/' || p_id || '/%' then raise exception 'That file does not belong to this order.'; end if;
  if not exists (select 1 from public.orders where id = p_id and user_id = auth.uid() and status = 'Pending') then
    raise exception 'Files can only be added while the order is Pending.';
  end if;
  select (metadata ->> 'size')::bigint into v_size from storage.objects where bucket_id = v_bucket and name = p_path;
  if not found then raise exception 'The upload did not finish. Please try again.'; end if;

  v_entry := jsonb_build_object('path', p_path, 'name', left(coalesce(nullif(btrim(p_name), ''), 'file'), 200),
                                'size', coalesce(v_size, 0), 'kind', p_kind, 'at', now());
  update public.orders
     set uploads = uploads || v_entry
   where id = p_id and not uploads @> jsonb_build_array(jsonb_build_object('path', p_path));
  return v_entry;
end $function$;

revoke all on function public.attach_upload(text, text, text, text) from public, anon;
grant execute on function public.attach_upload(text, text, text, text) to authenticated;

commit;
