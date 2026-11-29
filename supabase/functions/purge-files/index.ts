// Printique: delete print files of orders Completed or Cancelled more than 14 days ago.
// Receipt photos are kept (small, and they are payment evidence).
// Called daily by pg_cron (supabase/003_email_and_cleanup.sql). Secret: HOOK_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2';

const KEEP_DAYS = 14;
const env = (k: string) => Deno.env.get(k) ?? '';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!env('HOOK_SECRET') || req.headers.get('x-hook-secret') !== env('HOOK_SECRET')) return json({ error: 'forbidden' }, 403);

  const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const cutoff = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString();
  const { data: orders, error } = await sb.from('orders').select('id, uploads')
    .in('status', ['Completed', 'Cancelled']).is('files_deleted_at', null).lt('done_at', cutoff)
    // jsonb containment: must be a JSON string (an array is sent as a Postgres array literal)
    .contains('uploads', JSON.stringify([{ kind: 'file' }])).limit(200);
  if (error) return json({ error: error.message }, 500);

  let removed = 0, cleaned = 0;
  for (const o of orders ?? []) {
    const ups: any[] = o.uploads ?? [], files = ups.filter(u => u.kind === 'file');
    const r = await sb.storage.from('order-files').remove(files.map(u => u.path));
    if (r.error) { console.error(o.id, r.error.message); continue; }
    removed += files.length;
    const u = await sb.from('orders').update({ uploads: ups.filter(x => x.kind !== 'file'), files_deleted_at: new Date().toISOString() }).eq('id', o.id);
    if (!u.error) cleaned++;
  }
  return json({ orders: cleaned, filesRemoved: removed });
});
