// Printique: email the customer when their order turns "Ready for pickup".
// Called by the orders_after_ready trigger (supabase/003_email_and_cleanup.sql).
// Secrets: HOOK_SECRET, MAIL_FROM, SITE_URL, and either
//   GMAIL_USER + GMAIL_APP_PASSWORD  (send from the shop's Gmail, preferred while there's no domain), or
//   RESEND_API_KEY                   (send through Resend, needs a verified domain to reach customers)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

const env = (k: string) => Deno.env.get(k) ?? '';
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const peso = (n: number) => '₱' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Mail = { from: string; to: string; replyTo?: string; subject: string; html: string; text: string };
// Gmail over port 465 (Supabase blocks outgoing 25 and 587); falls back to Resend. Throws on failure.
async function sendMail(m: Mail) {
  if (env('GMAIL_APP_PASSWORD')) {
    const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true,
      auth: { user: env('GMAIL_USER'), pass: env('GMAIL_APP_PASSWORD').replace(/\s+/g, '') } });
    await t.sendMail(m);
    return 'gmail';
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: m.from, to: [m.to], reply_to: m.replyTo, subject: m.subject, html: m.html, text: m.text }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
  return 'resend';
}

Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!env('HOOK_SECRET') || req.headers.get('x-hook-secret') !== env('HOOK_SECRET')) return json({ error: 'forbidden' }, 403);

  const { id } = await req.json().catch(() => ({}));
  if (typeof id !== 'string' || !id) return json({ error: 'missing id' }, 400);

  const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: o, error } = await sb.from('orders').select('*').eq('id', id).maybeSingle();
  if (error || !o) return json({ error: 'order not found' }, 404);
  if (o.status !== 'Ready for pickup') return json({ skipped: 'not ready' });
  if (o.emailed_at && (!o.ready_at || o.emailed_at >= o.ready_at)) return json({ skipped: 'already emailed' });

  const [{ data: p }, { data: st }, { data: svcs }] = await Promise.all([
    sb.from('profiles').select('name, email').eq('id', o.user_id).maybeSingle(),
    sb.from('settings').select('data').eq('id', 1).maybeSingle(),
    sb.from('services').select('id, name'),
  ]);
  if (!p?.email) return json({ skipped: 'no email' });
  const s = st?.data ?? {}, shop = s.name || 'Printique';
  const svcName = (sid: number) => svcs?.find(x => x.id === sid)?.name ?? 'Item';
  const paid = o.pay_status === 'Verified' || o.pay_status === 'Paid';
  const due = paid ? 'Payment received. Nothing to pay.' : o.pay === 'cop' ? `Please bring ${peso(o.total)} when you pick it up.` : 'Your GCash payment is still being checked.';
  const track = env('SITE_URL') ? `${env('SITE_URL').replace(/[#/]+$/, '')}/#track/${encodeURIComponent(o.id)}` : '';
  const first = String(p.name || '').split(' ')[0];
  const items = (o.items ?? []).map((it: any) => `<li>${esc(svcName(it.sid))}: ${esc(it.item)} · Qty ${+it.qty}${it.copies > 1 ? ' × ' + +it.copies : ''} · ${peso(it.total)}</li>`).join('');

  const html = `<div style="font-family:Arial,sans-serif;color:#152042;max-width:520px">
<h2 style="margin:0 0 12px">Your order ${esc(o.id)} is ready for pickup</h2>
<p>Hi${first ? ' ' + esc(first) : ''}! Your ${esc(shop)} order is ready.</p>
<ul>${items}</ul>
<p><b>Total: ${peso(o.total)}</b><br>${esc(due)}</p>
<p><b>Pickup:</b> ${esc(s.address)}<br><b>Hours:</b> ${esc(s.hours)}</p>
${track ? `<p><a href="${esc(track)}">Check your order status</a></p>` : ''}
<p style="color:#5B6584;font-size:13px">Questions? Reply to this email or message ${esc(s.facebook || shop)} on Facebook.</p></div>`;
  const text = `Hi${first ? ' ' + first : ''}! Your ${shop} order ${o.id} is ready for pickup.\nTotal: ${peso(o.total)}. ${due}\nPickup: ${s.address}\nHours: ${s.hours}${track ? '\nStatus: ' + track : ''}`;

  // Gmail always sends as the signed-in account, so use that address when Gmail is configured.
  const from = env('GMAIL_APP_PASSWORD') ? `${shop} <${env('GMAIL_USER')}>` : env('MAIL_FROM') || `${shop} <onboarding@resend.dev>`;
  let via = '';
  try {
    via = await sendMail({ from, to: p.email, replyTo: s.email || undefined, subject: `${shop}: order ${o.id} is ready for pickup`, html, text });
  } catch (e) { console.error('email error', e); return json({ error: 'email failed', detail: String((e as Error)?.message ?? e).slice(0, 200) }, 502); }

  await sb.from('orders').update({ emailed_at: new Date().toISOString() }).eq('id', o.id);
  return json({ sent: true, via });
});
