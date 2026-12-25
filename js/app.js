/* Printique – connected to Supabase (database + login). */
/* password-reset links come back with #...type=recovery (or #error_code=...). Read them before the Supabase library clears the hash. */
/* Email password reset is switched on in Admin → Settings (settings.emailReset) once Supabase's SMTP + redirect URL are set up. */
const emailReset = () => db.settings.emailReset === true;
let recovery = /[#&]type=recovery\b/.test(location.hash), linkErr = /[#&]error_code=/.test(location.hash), booted = false;
const SUPABASE_URL = 'https://edarmbfyexhppaqempkg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_vBsnhEwMBQyz_zJ4ML7JTA_IJdXRoLp'; // public key, safe in the browser
const sb = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY);
let db = {services: [], orders: [], users: [], me: null,
  settings: {name: 'Printique', address: '', phone: '', email: '', facebook: 'Printique', fbUrl: '', editFee: '', hours: '', gcash: ''}};
let tab = 'overview';
let F = {status: '', pay: '', sid: '', per: 'all', from: '', to: ''};
const nowStr = () => new Date().toLocaleString('en-PH', {dateStyle: 'full', timeStyle: 'short'});
const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const fmt = s => { const d = new Date(s); return isNaN(d) ? '' : String(s).includes('T') ? d.toLocaleString('en-PH', {dateStyle: 'medium', timeStyle: 'short'}) : d.toLocaleDateString('en-PH', {dateStyle: 'medium'}); };
const inRange = o => { const t = new Date(o.date).getTime(), n = new Date(); let a = -Infinity, b = Infinity;
  if (F.per === 'today') a = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  if (F.per === '7d') a = n - 7 * 864e5;
  if (F.per === 'month') a = new Date(n.getFullYear(), n.getMonth(), 1).getTime();
  if (F.from) a = Math.max(a, new Date(F.from).getTime()); if (F.to) b = new Date(F.to).getTime();
  return t >= a && t <= b; };
const filtered = () => db.orders.filter(o => (!F.status || o.status === F.status) && (!F.pay || o.payStatus === F.pay) && (!F.sid || itemsOf(o).some(it => it.sid == F.sid)) && inRange(o));
/* ---------- database helpers ---------- */
const toService = r => ({id: +r.id, name: r.name, desc: r.description || '', icon: r.icon, unit: r.unit, eta: r.eta, groupLabel: r.group_label, subLabel: r.sub_label, askCopies: r.ask_copies, needsFile: r.needs_file, active: r.active, variants: r.variants || [], addons: r.addons || [], choices: r.choices || []});
const fromService = v => ({name: v.name, description: v.desc, icon: v.icon, unit: v.unit, eta: v.eta, group_label: v.groupLabel, sub_label: v.subLabel, ask_copies: v.askCopies, needs_file: v.needsFile, active: v.active, variants: v.variants, addons: v.addons, choices: v.choices});
const toOrder = r => ({id: r.id, uid: r.user_id, sid: r.items?.[0]?.sid, items: r.items || [], files: r.files || [], filesVia: /^WI-/.test(r.id) ? 'counter' : 'facebook', fbname: r.fbname || '', notes: r.notes || '', pay: r.pay, ref: r.ref || '', payStatus: r.pay_status, status: r.status, total: +r.total, date: r.created_at, updated: r.updated_at || '', notified: r.notified || '', cancelledBy: r.cancelled_by || '', cancelReason: r.cancel_reason || '', refunded: r.refunded || '', readyAt: r.ready_at || '', doneAt: r.done_at || '', uploads: Array.isArray(r.uploads) ? r.uploads : [], filesDeleted: r.files_deleted_at || '', emailed: r.emailed_at || ''});
const toUser = r => ({id: r.id, name: r.name || '', email: r.email || '', phone: r.phone || '', role: r.role, fbName: r.fb_name || '', prefPay: ['gcash', 'cop'].includes(r.pref_pay) ? r.pref_pay : ''});
const nowIso = () => new Date().toISOString();
const dbErr = r => { if (r.error) { console.error(r.error); toast(r.error.message || 'Something went wrong. Please try again.', 'bad'); return true; } return false; };
async function loadServices() {
  const r = await sb.from('services').select('*').order('id'); if (r.error) throw r.error;
  db.services = (r.data || []).map(toService);
}
async function loadOrders() {
  if (!db.me) return;
  const r = await sb.from('orders').select('*').order('created_at'); if (!dbErr(r)) db.orders = (r.data || []).map(toOrder);
  if (db.me.role === 'admin') { const p = await sb.from('profiles').select('*'); if (!dbErr(p)) db.users = (p.data || []).map(toUser); } else db.users = [db.me];
}
async function loadAll() {
  const ss = await sb.auth.getSession();
  db.me = null; db.orders = []; db.users = [];
  const session = ss.data?.session;
  if (session) {
    const pr = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (pr.data) db.me = toUser(pr.data); else await sb.auth.signOut();
  }
  const [, st] = await Promise.all([loadServices(), sb.from('settings').select('data').eq('id', 1).maybeSingle()]);
  if (st.data?.data) db.settings = {...db.settings, ...st.data.data};
  await loadOrders();
}
const patchOrder = async (id, fields) => {
  const r = await sb.from('orders').update({...fields, updated_at: nowIso()}).eq('id', id).select('id');
  if (dbErr(r)) return false;
  if (!r.data?.length) { toast('Could not update the order. Please refresh and try again.', 'bad'); return false; }
  await loadOrders(); return true;
};
const goTo = h => location.hash === h ? route() : (location.hash = h);
const rerender = () => { const p = location.hash.slice(1).split('/')[0]; if (p === 'admin') views.admin(); else if (p === 'dashboard') views.dashboard(); };
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const peso = n => '₱' + Number(n).toLocaleString('en-PH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const itemsOf = o => o.items || [{sid: o.sid, group: o.group || '', sub: o.sub || '', opt: o.opt, item: o.item, addons: o.addons || [], qty: o.qty, copies: o.copies || 1, total: o.total}];
const sName = it => svcOf(it.sid)?.name || 'Removed service';
const itemLine = it => `<b>${esc(sName(it))}</b> · ${esc(it.item)}${it.addons?.length ? ' + ' + it.addons.map(esc).join(', ') : ''}<br>Qty ${+it.qty}${it.copies > 1 ? ' × ' + +it.copies + ' copies' : ''} · <b>${peso(it.total)}</b>`;
const svcNames = o => { const n = [...new Set(itemsOf(o).map(sName))]; return n[0] + (n.length > 1 ? ` +${n.length - 1} more` : ''); };
const fbUrl = () => /^https?:\/\//i.test(db.settings.fbUrl || '') ? db.settings.fbUrl : '';
const fbA = (t, cls = '') => fbUrl() ? `<a ${cls ? `class="${cls}" ` : ''}href="${esc(fbUrl())}" target="_blank" rel="noopener noreferrer">${t}</a>` : t.replace(/ ↗$/, '');
const cur = () => db.me;
const svcOf = id => db.services.find(s => s.id === +id);
const paid = o => o.payStatus === 'Verified' || o.payStatus === 'Paid';
const counts = o => paid(o) && o.status !== 'Cancelled';
const needsRefund = o => o.status === 'Cancelled' && !o.refunded && o.pay === 'gcash' && o.payStatus !== 'Rejected';
const isWalkin = o => o.filesVia === 'counter';
const custName = o => isWalkin(o) ? 'Walk-in' + (o.fbname ? ' · ' + o.fbname : '') : (db.users.find(u => u.id === o.uid)?.name || 'Deleted account');
/* rush = a special add-on stored with the service: {label:'Rush', price (per unit), rush:true, eta:'Same day'} */
const rushOf = s => (s?.addons || []).find(a => a.rush);
const addonText = a => a.rush ? `Rush (ready in ${esc(a.eta)})` : esc(a.label);
/* closed days live in settings.closed = [{from:'YYYY-MM-DD', to:'YYYY-MM-DD', reason}] (Philippine dates) */
const isoDay = t => new Date(t).toISOString().slice(0, 10);
const todayIso = () => { const n = manila(new Date()); return isoDay(Date.UTC(n.y, n.m - 1, n.d)); };
const closedOn = iso => (db.settings.closed || []).find(c => iso >= c.from && iso <= (c.to || c.from));
const fmtDay = (iso, y) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-PH', {month: 'short', day: 'numeric', ...(y ? {year: 'numeric'} : {}), timeZone: 'UTC'});
const rangeText = (c, y) => fmtDay(c.from, y) + (c.to && c.to !== c.from ? '–' + fmtDay(c.to, y) : '');
const closuresSoon = () => { const t = todayIso(), n = manila(new Date()), lim = isoDay(Date.UTC(n.y, n.m - 1, n.d + 14));
  return (db.settings.closed || []).filter(c => (c.to || c.from) >= t && c.from <= lim).sort((a, b) => a.from < b.from ? -1 : 1); };
const closureNote = () => { const l = closuresSoon();
  return l.length ? `<p class="note"><b>Closed days coming up:</b> ${l.map(c => rangeText(c) + (c.reason ? ' (' + esc(c.reason) + ')' : '')).join(', ')}. Orders placed then are processed when we reopen.</p>` : ''; };
/* ---------- estimated pickup (from each service's "Ready in" text) ---------- */
const DAY_MS = 864e5;
const manila = d => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: 'Asia/Manila', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: false}).formatToParts(d).map(x => [x.type, x.value])); return {y: +p.year, m: +p.month, d: +p.day, min: (+p.hour % 24) * 60 + +p.minute}; };
const etaDays = (t, perWeek) => { t = String(t || '').toLowerCase();
  if (/same[\s-]*day|today/.test(t)) return 0; if (/next[\s-]*day|tomorrow/.test(t)) return 1;
  const m = t.match(/(\d+)(?:\s*(?:[–—-]|to)\s*(\d+))?\s*(hour|hr|day|week|wk)/); if (!m) return null;
  const n = +(m[2] || m[1]), u = m[3][0]; return u === 'h' ? (n <= 8 ? 0 : Math.ceil(n / 24)) : u === 'w' ? n * perWeek : n; };
const pickupDate = o => {
  const H = shopHours(), days = H?.days || [0, 1, 2, 3, 4, 5, 6], dt = new Date(o.date); if (isNaN(dt)) return null;
  const ns = itemsOf(o).map(it => { const sv = svcOf(it.sid), r = rushOf(sv); return etaDays(r && (it.addons || []).includes(r.label) ? r.eta : sv?.eta, days.length); }).filter(n => n !== null); if (!ns.length) return null;
  const c = manila(dt), open = x => days.includes(new Date(x).getUTCDay()) && !closedOn(isoDay(x)); let t = Date.UTC(c.y, c.m - 1, c.d);
  if (H && c.min >= H.b) t += DAY_MS; /* ordered after closing: work starts next open day */
  while (!open(t)) t += DAY_MS;
  for (let i = 0; i < Math.max(...ns); i++) { t += DAY_MS; while (!open(t)) t += DAY_MS; }
  return t; };
const pickupText = o => {
  if (o.status === 'Ready for pickup') return 'Ready now';
  if (o.status !== 'Pending' && o.status !== 'Printing') return '';
  const t = pickupDate(o); if (t === null) return '';
  const n = manila(new Date()), diff = Math.round((t - Date.UTC(n.y, n.m - 1, n.d)) / DAY_MS), d = new Date(t).toLocaleDateString('en-PH', {weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC'});
  return diff < 0 ? 'Should be ready soon' : diff === 0 ? 'Today (' + d + ')' : diff === 1 ? 'Tomorrow (' + d + ')' : d; };
const etaNote = o => { const t = o.status === 'Ready for pickup' ? '' : pickupText(o); return t ? `<p class="note"><b>Estimated pickup:</b> ${esc(t)}<br><small>Based on our usual "Ready in" time for your items. ${isWalkin(o) ? '' : 'We start once we have your files.'}</small></p>` : ''; };
const ICONS = {
  doc:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  photo:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  card:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h6M7 14h3"/>',
  banner:'<path d="M4 4h16v10H4zM8 14v6M16 14v6"/>',
  book:'<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
  tag:'<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>',
  camera:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  frame:'<rect x="5" y="3" width="14" height="18" rx="1.5"/><rect x="7.5" y="5.5" width="9" height="9"/>',
  star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'
};
/* each service is drawn as the thing it sells, picked by its icon (so services added in Admin get one too) */
const obj = (x, y, r, inner, c = '') => `<g transform="translate(${x} ${y}) rotate(${r})"><g class="oj ${c}">${inner}</g></g>`;
const sheetOf = (w, h, inner = '', fill = '#FFFDF8') => `<rect x="${-w / 2 + 2}" y="${-h / 2 + 4}" width="${w}" height="${h}" fill="#2B2418" opacity=".2"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="${fill}"/>${inner}`;
const inkLines = d => `<path d="${d}" stroke="#1F2A4A" stroke-width="2.4" opacity=".55" fill="none"/>`;
const scene = (w, h) => `<svg x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" viewBox="0 0 100 70" preserveAspectRatio="xMidYMid slice"><path fill="#A9CBE6" d="M0 0h100v70H0z"/><circle cx="74" cy="18" r="9" fill="#F2DC4B"/><path fill="#5E8F74" d="m0 52 28-28 24 22 14-12 34 30v6H0z"/><path fill="#3E6B57" d="m0 62 34-14 66 14v8H0z"/></svg>`;
const faces = [0, 1, 2, 3, 4, 5, 6, 7].map(i => `<g transform="translate(${-45 + (i % 4) * 30} ${i > 3 ? 19 : -19})"><path fill="#CFE0EE" d="M-12-16h24v32h-24z"/><circle cy="-4" r="5.5" fill="#1F2A4A"/><path d="M-10 16c0-15 20-15 20 0z" fill="#1F2A4A"/></g>`).join('');
const polaroid = (x, y, r, c) => obj(x, y, r, sheetOf(70, 84, `<g transform="translate(0 -7)">${scene(58, 58)}</g><path d="M-17-50h34v13h-34z" fill="#F6E9A0" opacity=".85"/>`), c);
const sticker = (x, y, r, fill, icon, c = '') => obj(x, y, r, `<circle r="31" fill="#fff"/><path d="M26.6 4.7A27 27 0 1 0 4.7 26.6Z" fill="${fill}"/><path d="M30.5 5.4A31 31 0 0 0 5.4 30.5Z" fill="#D9D0BC"/><g transform="translate(-19 -21) scale(1.35)" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round">${ICONS[icon]}</g>`, c);
const pages = pic => ['#DCE4EE', obj(100, 74, -9, sheetOf(74, 100), 'o1') + obj(140, 74, 8, sheetOf(74, 100), 'o2') + obj(120, 72, -1, sheetOf(74, 100, pic ? `<g transform="translate(0 -22)">${scene(56, 34)}</g>` + inkLines('M-28 6h56M-28 16h56M-28 26h56M-28 36h34') : inkLines('M-28-36h34M-28-22h56M-28-12h56M-28-2h48M-28 12h56M-28 22h56M-28 32h30')))];
const ART = {
  doc: () => pages(), book: () => pages(1),
  photo: () => ['#E9D9C0', obj(104, 72, -7, sheetOf(120, 84), 'o1') + obj(126, 68, 4, sheetOf(124, 86, scene(112, 74) + '<path d="M10-37h22l-40 74h-22z" fill="#fff" opacity=".28"/>'), 'o2')],
  card: () => ['#47705F', `<path d="M-200 26h640M-200 52h640M-200 78h640M-200 104h640${[...Array(19).keys()].map(i => `M${i * 32 - 168}-20v170`).join('')}" stroke="#fff" opacity=".2"/>` + obj(120, 66, -3, sheetOf(130, 86, faces + '<path d="M-60 0H60M-30-38v76M0-38v76M30-38v76" stroke="#C2412D" stroke-width="1.4" stroke-dasharray="4 3"/>'), 'o2')],
  frame: () => ['#C9A77C', polaroid(82, 70, -9, 'o1') + polaroid(156, 72, 7, 'o2')],
  star: icon => ['#BFD3E8', sticker(62, 74, -8, '#2F5D9E', icon, 'o1') + sticker(122, 58, 6, '#C2412D', icon) + sticker(182, 76, -4, '#2E6B3F', icon, 'o2')],
  banner: () => ['#CFE0EA', '<path d="M32 0l16 34M208 0l-16 34" stroke="#6B5A3E" stroke-width="2"/>' + obj(120, 70, 0, sheetOf(156, 76, '<path d="M-60-14H60" stroke="#F2DC4B" stroke-width="14"/><path d="M-40 10h80M-26 22h52" stroke="#FFFDF8" stroke-width="5"/><g fill="#FFFDF8"><circle cx="-72" cy="-32" r="3"/><circle cx="72" cy="-32" r="3"/></g>', '#C2412D'), 'o2')]
};
ART.camera = ART.frame; ART.tag = ART.star;
const svcArt = icon => { const [bg, inner] = (ART[icon] || ART.doc)(icon); return `<svg class="art" viewBox="0 0 240 130" style="background:${bg}" aria-hidden="true">${inner}</svg>`; };
const badge = t => `<span class="badge ${/Verified|Paid|Completed|Ready/.test(t) ? 'b-ok' : /Cancel|Reject/.test(t) ? 'b-bad' : /Await|Pending|Pay at/.test(t) ? 'b-warn' : ''}">${esc(t)}</span>`;

function toast(msg, type = '') {
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 3500);
}
function ask(title, html, ok, cb) {
  const d = $('#dlg'), f = $('#dlgForm'), b = $('#dlgOk');
  $('#dlgT').textContent = title; $('#dlgB').innerHTML = html;
  b.textContent = ok || ''; b.hidden = !cb; b.disabled = false; $('#dlgCancel').textContent = cb ? 'Cancel' : 'Close';
  f.onsubmit = async e => { e.preventDefault(); if (!cb || b.disabled) return; b.disabled = true; let r;
    try { r = await cb(new FormData(f)); } catch (err) { console.error(err); toast('Something went wrong. Please try again.', 'bad'); r = false; }
    b.disabled = false; if (r !== false) d.close(); };
  $('#dlgCancel').onclick = () => d.close(); if (!d.open) d.showModal();
}
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function shopHours() {
  const h = db.settings.hours || '', dm = h.match(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s*(?:[–—-]|to)\s*(mon|tue|wed|thu|fri|sat|sun)/i),
    tm = h.match(/(\d{1,2})(?::(\d{2}))?\s*([ap]m)\s*(?:[–—-]|to)\s*(\d{1,2})(?::(\d{2}))?\s*([ap]m)/i);
  if (!tm) return null;
  const mins = (hh, mm, ap) => (+hh % 12 + (/p/i.test(ap) ? 12 : 0)) * 60 + (+mm || 0), a = mins(tm[1], tm[2], tm[3]), b = mins(tm[4], tm[5], tm[6]);
  let days = [0, 1, 2, 3, 4, 5, 6];
  if (dm) { days = []; const e = DAYS.indexOf(dm[2].toLowerCase()); for (let d = DAYS.indexOf(dm[1].toLowerCase()); ; d = (d + 1) % 7) { days.push(d); if (d === e) break; } }
  return {days, a, b};
}
function shopState() {
  const H = shopHours(); if (!H) return null;
  const {days, a, b} = H, c = manila(new Date()), base = Date.UTC(c.y, c.m - 1, c.d), now = c.min, t = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m >= 720 ? 'PM' : 'AM'}`;
  const on = k => { const x = base + k * DAY_MS; return {x, d: new Date(x).getUTCDay(), cl: closedOn(isoDay(x))}; }, td = on(0), why = td.cl && days.includes(td.d) ? (td.cl.reason || 'special closure') : '';
  if (days.includes(td.d) && !td.cl && now >= a && now < b) return {open: true, text: `Open now · closes ${t(b)}`};
  for (let k = 0; k <= 400; k++) { const x = on(k); if (days.includes(x.d) && !x.cl && (k > 0 || now < a)) return {open: false, why, text: `Closed${why ? ' today' : ''} · opens ${k === 0 ? 'today' : k === 1 ? 'tomorrow' : k < 7 ? DAYN[x.d] : fmtDay(isoDay(x.x))} ${t(a)}`}; }
  return {open: false, why, text: 'Closed'};
}
/* desk light: the lamp is on whenever the shop is closed; afternoon starts at 3 PM; unreadable hours = morning */
const lightOf = o => !o ? 'morning' : !o.open ? 'lamp' : manila(new Date()).min < 900 ? 'morning' : 'afternoon';
function openBadge() { const el = $('#openb'), o = shopState(); if (!el) return; el.hidden = !o; if (o) { el.textContent = o.text; el.className = 'badge ob ' + (o.open ? 'b-ok' : 'b-bad'); } window.desk?.light(lightOf(o)); }
function nav() {
  const u = cur(), home = u && (u.role === 'admin' ? 'admin' : 'dashboard');
  $('#links').innerHTML = '<a href="#home">Home</a><a href="#services">Services</a><a href="#track">Track order</a><a href="#faq">FAQ</a>' + (u
    ? `${u.role === 'admin' ? '' : '<a href="#order">Order</a>'}<a href="#${home}">${u.role === 'admin' ? 'Admin' : 'My account'}</a><button class="btn ghost sm" data-act="logout">Log out</button>`
    : '<a href="#login">Log in</a><a class="btn sm" href="#login/new">Sign up</a>');
  const st = db.settings; $('#fshop').innerHTML = `${esc(st.address)}<br>${esc(st.hours)}`; $('#fcontact').innerHTML = `${esc(st.email)}<br>Facebook: ${fbA(esc(st.facebook))} · ${esc(st.phone)}`; openBadge();
}

/* ---------- pricing ---------- */
const vars = s => s?.variants || [];
const gs = s => [...new Set(vars(s).map(v => v.group || ''))];
const minP = s => Math.min(...vars(s).map(v => +v.price), Infinity);
const unitOf = s => s?.unit || 'piece';
const findV = (s, g, l, sb) => vars(s).find(v => (v.group || '') === (g || '') && (v.sub || '') === (sb || '') && v.label === l);
const addOn = (s, names) => (s?.addons || []).filter(a => (names || []).includes(a.label)).reduce((t, a) => t + +a.price, 0);
const itemOf = (s, d) => [d.group, d.sub, d.opt, ...(s?.choices || []).map((c, i) => d['ch' + i])].filter(Boolean).join(' · ');
const calc = o => { const s = svcOf(o.sid), v = findV(s, o.group, o.opt, o.sub); return v ? Math.round((+v.price + addOn(s, o.addons)) * (+o.qty || 0) * (+o.copies || 0) * 100) / 100 : 0; };
const pp = n => '₱' + (+n).toLocaleString('en-PH');
const pgroup = (s, g) => { const vs = vars(s).filter(v => (v.group || '') === g), subs = [...new Set(vs.map(v => v.sub || ''))];
  if (!subs.some(Boolean)) return `<ul>${vs.map(v => `<li><span>${esc(v.label)}</span><b>${peso(v.price)}</b></li>`).join('')}</ul>`;
  const labs = [...new Set(vs.map(v => v.label))];
  return `<div class="scroll ptab-wrap" tabindex="0" role="region" aria-label="${esc(s.name)}${g ? ' ' + esc(g) : ''} prices"><table class="ptab"><thead><tr><th>${esc(s.subLabel || 'Size')}</th>${labs.map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>${subs.map(sb => `<tr><th>${esc(sb || 'Standard')}</th>${labs.map(l => { const v = findV(s, g, l, sb); return `<td>${v ? pp(v.price) : '–'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`; };
const plist = s => `<div class="plist">${gs(s).map(g => `<div>${g ? `<b>${esc(g)}</b>` : ''}${pgroup(s, g)}</div>`).join('')}${(s.addons || []).some(a => !a.rush) ? `<small>Add-ons: ${s.addons.filter(a => !a.rush).map(a => `${esc(a.label)} +${peso(a.price)}`).join(', ')}</small>` : ''}${rushOf(s) ? `<small style="display:block">Rush: ready in ${esc(rushOf(s).eta)}, +${peso(rushOf(s).price)} per ${esc(unitOf(s))}</small>` : ''}${(s.choices || []).map(c => `<small>${esc(c.label)}: ${c.values.map(esc).join(', ')}</small>`).join('<br>')}</div>`;
const FILE_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'ppt', 'pptx', 'pub', 'txt', 'rtf', 'odt', 'ods', 'odp', 'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'tif', 'tiff', 'heic'];
const FEE = 'A fee applies for editing and formatting files that are not ready to print.';

/* ---------- follow-up lists: unclaimed (Ready too long) and stale (Pending, nothing received) ---------- */
const setN = (k, d) => { const n = parseInt(db.settings[k], 10); return n > 0 ? n : d; };
const ageDays = t => (Date.now() - new Date(t).getTime()) / DAY_MS;
const daysText = t => { const n = Math.floor(ageDays(t)); return n <= 0 ? 'today' : n === 1 ? '1 day' : n + ' days'; };
const readySince = o => o.readyAt || o.notified || o.updated || o.date;
const upFiles = o => o.uploads.filter(u => u.kind === 'file');
const upReceipts = o => o.uploads.filter(u => u.kind === 'receipt');
const unclaimedList = () => db.orders.filter(o => o.status === 'Ready for pickup' && ageDays(readySince(o)) >= setN('unclaimedDays', 3));
/* stale = Pending online order, no payment claimed (cash or rejected GCash), no uploaded files, older than N days */
const staleList = () => db.orders.filter(o => o.status === 'Pending' && !isWalkin(o) && ['Pay at pickup', 'Rejected'].includes(o.payStatus) && !upFiles(o).length && ageDays(o.date) >= setN('staleDays', 5));
/* GCash orders can't move past Pending until the payment is Verified (also enforced in the database) */
const gcashBlocked = (o, nv) => o.pay === 'gcash' && o.payStatus !== 'Verified' && ['Printing', 'Ready for pickup', 'Completed'].includes(nv);

/* ---------- printable job slip ---------- */
const slipHtml = o => { const st = db.settings, ph = isWalkin(o) ? '' : db.users.find(u => u.id === o.uid)?.phone, pk = pickupText(o), names = [...upFiles(o).map(u => u.name), ...o.files];
  return `<article class="slip"><header><b>${esc(st.name)}</b><span>${esc(st.phone)}</span></header><div class="sl-id">${esc(o.id)}</div>
<p><b>${esc(custName(o))}</b>${ph ? ' · ' + esc(ph) : ''}${o.fbname && !isWalkin(o) ? '<br>Facebook: ' + esc(o.fbname) : ''}<br>Placed ${esc(fmt(o.date))}${pk ? '<br>Pickup: <b>' + esc(pk) + '</b>' : ''}</p>
<table><tbody>${itemsOf(o).map(it => `<tr><td>${esc(sName(it))}<br><small>${esc(it.item)}${it.addons?.length ? ' + ' + it.addons.map(esc).join(', ') : ''}</small></td><td>${+it.qty}${it.copies > 1 ? ' × ' + +it.copies : ''}</td><td>${peso(it.total)}</td></tr>`).join('')}</tbody></table>
${o.notes ? `<p class="sl-notes"><b>Notes:</b> ${esc(o.notes)}</p>` : ''}${names.length ? `<p><small>Files: ${names.map(esc).join(', ')}</small></p>` : ''}
<div class="sl-tot"><span>Total</span><b>${peso(o.total)}</b></div><p><small>${o.pay === 'gcash' ? 'GCash' + (o.ref ? ' ref ' + esc(o.ref) : '') : 'Cash'} · ${esc(o.payStatus)} · ${esc(o.status)}</small></p>
<footer>☐ Printed &nbsp; ☐ Checked &nbsp; ☐ Claimed</footer></article>`; };
const printSlips = list => { if (!list.length) return toast('No orders to print.', 'warn'); const d = $('#dlg'); if (d.open) d.close(); $('#slip').innerHTML = list.map(slipHtml).join(''); setTimeout(() => window.print(), 50); };
addEventListener('afterprint', () => { const s = $('#slip'); if (s) s.innerHTML = ''; });

/* ---------- uploads (Supabase Storage: private buckets order-files and receipts) ---------- */
const MAX_FILE = 25 * 1048576, MAX_RCPT = 5 * 1048576, MAX_FILES = 10;
const RCPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'];
const MIME = {pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', pub: 'application/x-mspublisher', txt: 'text/plain', rtf: 'application/rtf', odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', odp: 'application/vnd.oasis.opendocument.presentation', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', tif: 'image/tiff', tiff: 'image/tiff', heic: 'image/heic', heif: 'image/heif'};
const extOf = n => (String(n).match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
const mimeOf = f => f.type || MIME[extOf(f.name)] || 'application/octet-stream';
const kb = n => +n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(+n / 1024)) + ' KB';
const safeName = n => String(n).normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(-80) || 'file';
const checkFile = (f, kind) => kind === 'receipt'
  ? (!RCPT_TYPES.includes(mimeOf(f)) ? `${f.name}: please choose a photo or screenshot (JPG, PNG, WEBP or HEIC).` : f.size > MAX_RCPT ? `${f.name} is over 5 MB.` : '')
  : (!FILE_EXT.includes(extOf(f.name)) ? `${f.name}: this file type isn't accepted.` : f.size > MAX_FILE ? `${f.name} is over 25 MB.` : !f.size ? `${f.name} is empty.` : '');
const bucketOf = u => u.kind === 'receipt' ? 'receipts' : 'order-files';
/* uploads each {file, kind}, then records it on the order; returns the names that failed */
const uploadAll = async (id, list, onStep) => { const fail = []; let n = 0;
  for (const {file, kind} of list) { onStep?.(++n, list.length, file.name);
    const path = `${db.me.id}/${id}/${Math.random().toString(36).slice(2, 8)}-${safeName(file.name)}`;
    const r = await sb.storage.from(bucketOf({kind})).upload(path, file, {contentType: mimeOf(file), upsert: false});
    if (r.error) { console.error(r.error); fail.push(file.name); continue; }
    const a = await sb.rpc('attach_upload', {p_id: id, p_path: path, p_name: file.name, p_kind: kind});
    if (a.error) { console.error(a.error); fail.push(file.name); } }
  return fail; };
const uploadsHtml = o => (o.uploads.length ? `<ul class="flist ups">${o.uploads.map(u => `<li><span>${u.kind === 'receipt' ? '<b>GCash receipt</b> · ' : ''}${esc(u.name)} <small>${kb(u.size)}</small>${u.kind === 'receipt' ? `<br><img class="rthumb" alt="GCash receipt for ${esc(o.id)}" data-path="${esc(u.path)}" data-b="receipts" hidden>` : ''}</span><a class="btn ghost sm" data-path="${esc(u.path)}" data-b="${bucketOf(u)}" target="_blank" rel="noopener noreferrer">Open</a></li>`).join('')}</ul>` : '')
  + (o.filesDeleted ? `<p class="note">Print files were removed on ${esc(fmt(o.filesDeleted))} (kept 14 days after the order is done).</p>` : '');
/* fills the Open links / receipt thumbnails inside el with 10-minute signed links */
const fillLinks = async el => { const els = [...el.querySelectorAll('[data-path]')]; if (!els.length) return;
  for (const b of ['order-files', 'receipts']) { const mine = els.filter(x => x.dataset.b === b), ps = [...new Set(mine.map(x => x.dataset.path))]; if (!ps.length) continue;
    const r = await sb.storage.from(b).createSignedUrls(ps, 600); if (r.error) { console.error(r.error); continue; }
    (r.data || []).forEach(x => { if (!x.signedUrl) return; mine.filter(m => m.dataset.path === x.path).forEach(m => { if (m.tagName === 'IMG') { m.src = x.signedUrl; m.hidden = false; } else m.href = x.signedUrl; }); }); } };

/* ---------- views ---------- */
const views = {};
views.home = () => {
  const s = db.settings, seen = new Set(), list = db.services.filter(x => x.active).filter(x => { const k = x.name.split(':')[0]; return !seen.has(k) && seen.add(k); }).slice(0, 4);
  app.innerHTML = `<section class="hero-band"><div class="wrap hero2"><div class="hero-copy"><p class="eyebrow">Online print shop · Pickup only</p><h1 class="reg" data-t="Print it right.">Print it <em>right.</em></h1>
  <p class="lead">Place your order, choose paper size and color, and pay by GCash or at the counter. We print it, you pick it up.</p>
  <div class="row"><a class="btn" href="#order">Start an order</a><a class="btn ghost" href="#services">See prices</a><a class="btn ghost" href="#track">Track an order</a></div></div>
  ${(HERO_ART[document.documentElement.dataset.theme] || HERO_ART.press)(list)}</div></section>
  <div class="wrap"><div class="shopinfo">${calendar()}<div class="card facts"><span><b>Pickup only</b>${esc(s.address)}</span><span><b>Open</b>${esc(s.hours)}</span><span><b>Contact</b>${esc(s.email)}</span><span><b>Pay with</b>GCash or cash on pickup</span></div></div>${pauseNote()}</div>
  <div class="wrap"><section class="sec"><div class="row between"><h2>Popular services</h2><a class="more" href="#services">View all services →</a></div><div class="grid four">${list.map(x => svcCard(x)).join('')}</div></section></div>
  <section class="band"><div class="wrap"><h2>How an order works</h2><ol class="steps"><li><h3>Order</h3>Pick your service and upload your files (or send them on our Facebook page).</li><li><h3>Customize</h3>Pick your size, color and quantity.</li><li><h3>Pay</h3>Send GCash or choose cash on pickup.</li><li><h3>Pick up</h3>Collect it when the status says Ready.</li></ol></div></section>
  <div class="wrap"><div class="card cta"><div><h2>Ready to print?</h2><p>Create an account, place your order, upload your files, and we'll have it ready for pickup.</p></div><a class="btn" href="#login/new">Create an account</a></div></div>`;
  bindQuote();
};
/* desk calendar: today, the next 7 days (closed ones crossed out) and any closures coming up */
const calendar = () => { const n = manila(new Date()), base = Date.UTC(n.y, n.m - 1, n.d), days = shopHours()?.days || [0, 1, 2, 3, 4, 5, 6], o = shopState(), l = closuresSoon();
  const day = (x, opt) => new Date(x).toLocaleDateString('en-PH', {...opt, timeZone: 'UTC'});
  return `<section class="card cal" aria-label="Shop calendar"><div class="cal-page"><span>${day(base, {month: 'long'})}</span><b>${n.d}</b><span>${day(base, {weekday: 'long'})}</span></div>
  <div class="cal-side">${o ? `<p class="cal-now">${esc(o.text)}</p>` : ''}<ol>${[0, 1, 2, 3, 4, 5, 6].map(k => { const x = base + k * DAY_MS, shut = !days.includes(new Date(x).getUTCDay()) || closedOn(isoDay(x)); return `<li${shut ? ' class="shut"' : ''}><small>${day(x, {weekday: 'short'})}</small><b>${new Date(x).getUTCDate()}</b>${shut ? '<span class="vh">closed</span>' : ''}</li>`; }).join('')}</ol>
  ${l.length ? `<p class="cal-why"><b>Closed:</b> ${l.map(c => rangeText(c) + (c.reason ? ' (' + esc(c.reason) + ')' : '')).join(', ')}. Orders placed then are processed when we reopen.</p>` : ''}</div></section>`; };
/* hero quote sheet: live prices; "Order this" carries the choices to the order form (kept in memory through log-in) */
const quoteSheet = () => { const S = db.services.filter(s => s.active && vars(s).length);
  return S.length ? `<form class="ticket quote" id="qf" aria-labelledby="qfT"><div class="cmyk" aria-hidden="true"><i></i><i></i><i></i><i></i></div><small id="qfT">QUICK QUOTE</small>
  <label>Service<select name="sid">${S.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label><label>Option<select name="opt"></select></label>
  <div class="cols"><label><span id="qfq"></span><input type="number" name="qty" min="1" max="500" step="1" required></label><label id="qfc">Copies<input type="number" name="copies" min="1" max="500" step="1" value="1" required></label></div>
  <div class="tot"><span>Total</span><output id="qft"></output></div><button class="btn">Order this</button><small class="hint">Add-ons and files come next.</small></form>`
  : '<div class="ticket"><b>No services are available right now.</b></div>'; };
const bindQuote = () => { const f = $('#qf'); if (!f) return; const cs = () => svcOf(f.sid.value);
  const read = () => { const v = vars(cs())[f.opt.value]; return {sid: +f.sid.value, group: v.group || '', sub: v.sub || '', opt: v.label, qty: +f.qty.value, copies: +f.copies.value}; };
  const upd = () => { $('#qft').textContent = f.checkValidity() ? peso(calc(read())) : '–'; };
  const fill = () => { const s = cs(), n = unitOf(s);
    f.opt.innerHTML = gs(s).map(g => { const l = vars(s).map((v, i) => (v.group || '') === g ? `<option value="${i}">${esc([v.sub, v.label].filter(Boolean).join(' · '))} – ${peso(v.price)}</option>` : '').join(''); return g ? `<optgroup label="${esc(g)}">${l}</optgroup>` : l; }).join('');
    $('#qfq').textContent = `Number of ${n}s`; $('#qfc').hidden = !s.askCopies; f.qty.value = s.askCopies ? 10 : 1; f.copies.value = 1; upd(); };
  f.oninput = e => e.target.name === 'sid' ? fill() : upd();
  f.onsubmit = e => { e.preventDefault(); pendingQuote = read(); goTo('#order/' + pendingQuote.sid); };
  fill(); };
/* Hero art per theme. The site uses desk; the others belong to the themes set aside in css/themes. */
const TICKET = `<div class="ticket"><div class="cmyk"><i></i><i></i><i></i><i></i></div><small>ORDER SUMMARY</small><b>Docs printing: text only</b>
  <ul><li>A4 · Black &amp; white<span>₱3.00/page</span></li><li>10 pages × 1 copy<span></span></li><li>Pickup · Cash or GCash<span></span></li></ul><div class="tot"><span>Total</span><b>₱30.00</b></div></div>`;
const svcShort = s => esc(s.name.split(':')[0]);
const HERO_ART = {
  press: () => `<div class="sheet press-art" aria-hidden="true"><span class="regmark"></span><span class="regmark r2"></span>${TICKET.replace('ORDER SUMMARY', 'JOB TICKET · PASS 4/4')}<span class="colorbar"></span></div>`,
  zine: list => `<div class="stickers">${list.map((s, i) => `<a class="sticker s${i}" href="#order/${s.id}"><b>${svcShort(s)}</b><span>from ${peso(minP(s))}</span></a>`).join('')}
    <svg class="zbadge" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="zc" d="M60 60m-43 0a43 43 0 1 1 86 0a43 43 0 1 1-86 0"/></defs><circle cx="60" cy="60" r="58"/><text><textPath href="#zc">PICKUP ONLY · GCASH OR CASH · PICKUP ONLY ·</textPath></text><text class="zb-p" x="60" y="73" text-anchor="middle">₱</text></svg>
    <span class="doodle" aria-hidden="true">tap a sticker to order</span></div>`,
  desk: () => `<div class="desk-art"><svg class="lamp" viewBox="0 0 220 84" aria-hidden="true"><path d="M106 0h8v22h-8z" fill="#8A6B2F"/><path d="M84 20h52l54 48H30z" fill="#2E5A4C"/><path d="M84 20h16L58 68H30z" fill="#4A7D6B"/><ellipse cx="110" cy="68" rx="80" ry="8" fill="#FFE9B0"/></svg>
    <div class="ds ds1" aria-hidden="true"></div><div class="ds ds2" aria-hidden="true"></div>${quoteSheet()}
    <svg class="clip" aria-hidden="true" viewBox="0 0 24 64"><path d="M8 16v30a6 6 0 0 0 12 0V11a9 9 0 0 0-18 0v37" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>
    <div class="sticky" aria-hidden="true"><b>Pickup only</b>${esc(db.settings.hours)}</div>
    <svg class="pencil" aria-hidden="true" viewBox="0 0 230 18"><rect x="0" y="2" width="18" height="14" rx="3" fill="#E8A397"/><rect x="18" y="2" width="8" height="14" fill="#B9B4A8"/><rect x="26" y="2" width="166" height="14" fill="#F2C94C"/><rect x="26" y="7" width="166" height="4" fill="#E0B23A"/><path d="M192 2 220 9 192 16Z" fill="#E9D3AE"/><path d="M211 6.6 220 9 211 11.4Z" fill="#3A3A3A"/></svg></div>`,
  darkroom: list => `<div class="film-wrap"><div class="film">${list.map((s, i) => `<a class="frame" href="#order/${s.id}"><em>${i + 1}A</em><b>${svcShort(s)}</b><span>from ${peso(minP(s))}</span></a>`).join('')}</div><p class="film-cap" aria-hidden="true">Tap a frame to order</p></div>`,
  blueprint: () => `<svg class="plan" viewBox="0 0 320 380" aria-hidden="true"><defs><marker id="bpA" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1 10 5 0 9z" fill="currentColor"/></marker></defs>
    <g class="draw"><rect x="60" y="44" width="180" height="255" pathLength="1"/><path d="M60 44l180 255M240 44 60 299" class="faint" pathLength="1"/><path d="M80 74h96M80 92h140M80 106h120M80 120h132M80 134h90" class="txt" pathLength="1"/>
    <rect x="148" y="249" width="92" height="50" pathLength="1"/><path d="M148 266h92M194 266v33" pathLength="1"/>
    <path d="M60 26h180" class="dim" marker-start="url(#bpA)" marker-end="url(#bpA)" pathLength="1"/><path d="M60 38V18M240 38V18M246 44h22M246 299h22" class="faint" pathLength="1"/>
    <path d="M258 44v255" class="dim" marker-start="url(#bpA)" marker-end="url(#bpA)" pathLength="1"/></g>
    <text x="150" y="20" text-anchor="middle">210 mm</text><text x="272" y="176" text-anchor="middle" transform="rotate(90 272 176)">297 mm</text>
    <text x="154" y="261" class="sm">PRINTIQUE</text><text x="154" y="286" class="sm">A4</text><text x="200" y="286" class="sm">1:2</text>
    <circle cx="150" cy="171" r="26" class="mark"/><path d="M150 137v68M116 171h68" class="mark"/></svg>`
};
/* order progress: 4 labelled plates (Got it, Printing, Ready, Picked up) */
const plates = st => { const i = STATUS.indexOf(st); return `<ol class="plates" aria-label="Order progress">${['Got it', 'Printing', 'Ready', 'Picked up'].map((l, k) => `<li class="${k <= i ? 'on' : ''}"${k === i ? ' aria-current="step"' : ''}><i></i><span>${l}</span></li>`).join('')}</ol>`; };
/* paper-size preview on the order page: matches the chosen size name to a sheet shape (mm) */
const PAPER = [[/\ba4\b/i, 'A4', 210, 297], [/\ba3\b/i, 'A3', 297, 420], [/\ba5\b/i, 'A5', 148, 210], [/short|letter/i, 'Short', 216, 279], [/long|folio/i, 'Long', 216, 330], [/legal/i, 'Legal', 216, 356], [/\b3r\b/i, '3R', 89, 127], [/\b4r\b/i, '4R', 102, 152], [/\b5r\b/i, '5R', 127, 178]];
const paperOf = txt => PAPER.find(p => p[0].test(txt));
const svcCard = (s, full) => `<article class="card svc">${svcArt(s.icon)}<h3>${esc(s.name)}</h3><p>${esc(s.desc)}</p>${full ? plist(s) : `<div class="price">From ${peso(minP(s))}<small> per ${esc(unitOf(s))}</small></div>`}<small>Ready in: ${esc(s.eta)}</small>
<div class="row"><a class="btn sm" href="#order/${s.id}">Order this</a></div></article>`;
views.services = () => {
  const list = db.services.filter(s => s.active);
  app.innerHTML = `<div class="wrap sec"><h2>Printing services</h2><p>Pick a service, choose your options in the order form, and the total updates instantly.</p>
  ${list.length ? `<div class="grid wide">${list.map(s => svcCard(s, 1)).join('')}</div><p class="note" style="margin-top:20px"><b>Note:</b> ${FEE}</p>` : '<p class="empty">No services are available right now.</p>'}</div>`;
};
const kindOf = v => /^\S+@\S+\.\S+$/.test(v) ? 'email' : /^(09\d{9}|\+639\d{9})$/.test(v.replace(/[\s-]/g, '')) ? 'phone' : '';
const nphone = v => { v = String(v || '').replace(/[\s-]/g, ''); return v.startsWith('+63') ? '0' + v.slice(3) : v; };
const EYE = '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', EYE_OFF = EYE + '<path d="M4 4l16 16"/>';
const pwField = (label, name, auto) => `<label>${label}<span class="pw"><input name="${name}" type="password" autocomplete="${auto}"><button type="button" class="eye" data-act="eye" aria-label="Show password" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true">${EYE}</svg></button></span></label>`;
const authMsg = m => /invalid login/i.test(m) ? 'Email or password is incorrect.' : /already (been )?registered|already exists/i.test(m) ? 'That email is already registered. Try logging in.' : /rate limit|too many|once every \d+ seconds/i.test(m) ? 'Too many attempts. Please wait a few minutes and try again.' : /not confirmed/i.test(m) ? 'Please confirm your email first. Check your inbox.' : m;
views.login = mode => {
  const reg = mode === 'new';
  app.innerHTML = `<div class="card auth stack"><h2>${reg ? 'Create your account' : 'Log in'}</h2>
  <form id="af" class="stack" novalidate>${reg ? '<label>Full name<input name="name" autocomplete="name"></label>' : ''}
  <label>Email<input name="email" type="email" autocomplete="username" placeholder="name@gmail.com"></label>
  ${reg ? '<label>Mobile number (optional)<input name="phone" autocomplete="tel" placeholder="09XXXXXXXXX"></label>' : ''}
  ${pwField('Password', 'pw', (reg ? 'new' : 'current') + '-password')}${reg ? pwField('Confirm password', 'pw2', 'new-password') : ''}
  ${reg ? '<label class="row"><input type="checkbox" name="agree" style="width:auto"><span>I have read and agree to the <a href="#privacy" target="_blank" rel="noopener">Privacy Notice</a> and <a href="#terms" target="_blank" rel="noopener">Terms</a>.</span></label>' : '<a href="#forgot">Forgot password?</a>'}<ul class="errs err" id="errs"></ul><button class="btn">${reg ? 'Create account' : 'Log in'}</button></form>
  <a href="#login${reg ? '' : '/new'}">${reg ? 'Already registered? Log in' : 'New here? Create an account'}</a></div>`;
  $('#af').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), em = f.email.trim().toLowerCase(), ph = (f.phone || '').trim(), er = [], btn = e.target.querySelector('button');
    if (kindOf(em) !== 'email') er.push('Enter a valid email (name@gmail.com).');
    if (reg) {
      if (!f.name.trim()) er.push('Enter your full name.');
      if (f.pw.length < 8) er.push('Password needs at least 8 characters.');
      else if (f.pw !== f.pw2) er.push('Passwords do not match.');
      if (ph && kindOf(ph) !== 'phone') er.push('Enter a valid mobile number (09XXXXXXXXX) or leave it blank.');
      if (!f.agree) er.push('Please tick the box to agree to the Privacy Notice and Terms.');
    } else if (!f.pw) er.push('Enter your password.');
    $('#errs').innerHTML = er.map(x => `<li>${esc(x)}</li>`).join(''); if (er.length) return;
    btn.disabled = true;
    try {
      if (!reg) { const r = await sb.auth.signInWithPassword({email: em, password: f.pw}); if (r.error) throw r.error; return await enterAs(); }
      const r = await sb.auth.signUp({email: em, password: f.pw, options: {data: {name: f.name.trim(), phone: nphone(ph), agreed: true}}});
      if (r.error) throw r.error;
      if (!r.data.session) { ask('Check your email', `<p>We sent a confirmation link to <b>${esc(em)}</b>. Open it, then log in.</p>`); goTo('#login'); return; }
      await enterAs();
    } catch (x) { $('#errs').innerHTML = `<li>${esc(authMsg(x.message || 'Something went wrong. Please try again.'))}</li>`; }
    finally { btn.disabled = false; }
  };
};
views.forgot = () => {
  if (!emailReset()) { const st = db.settings;
    app.innerHTML = `<div class="card auth stack"><h2>Forgot your password?</h2><p>Please contact the shop and we'll reset it for you. Tell us the <b>email</b> you signed up with.</p>
    <p>Facebook: ${fbA(esc(st.facebook) + ' ↗') || esc(st.facebook)}<br>Email: ${esc(st.email)}<br>Phone: ${esc(st.phone)}</p><a href="#login">Back to log in</a></div>`; return; }
  app.innerHTML = `<div class="card auth stack"><h2>Forgot your password?</h2><p>Enter the email you signed up with. We'll send you a link to choose a new password.</p>
  <form id="ff" class="stack" novalidate><label>Email<input name="email" type="email" autocomplete="username" placeholder="name@gmail.com"></label><ul class="errs err" id="errs"></ul><button class="btn">Send reset link</button></form>
  <a href="#login">Back to log in</a></div>`;
  $('#ff').onsubmit = async e => {
    e.preventDefault(); const em = e.target.email.value.trim().toLowerCase(), btn = e.target.querySelector('button');
    if (kindOf(em) !== 'email') { $('#errs').innerHTML = '<li>Enter a valid email (name@gmail.com).</li>'; return; }
    $('#errs').innerHTML = ''; btn.disabled = true;
    try {
      const r = await sb.auth.resetPasswordForEmail(em, {redirectTo: location.href.split(/[#?]/)[0]}); if (r.error) throw r.error;
      ask('Check your email', `<p>If <b>${esc(em)}</b> has an account, we sent a link to reset your password. It can take a minute. Check your spam folder too.</p>`); goTo('#login');
    } catch (x) { $('#errs').innerHTML = `<li>${esc(authMsg(x.message || 'Something went wrong. Please try again.'))}</li>`; }
    finally { btn.disabled = false; }
  };
};
views.reset = () => {
  if (!recovery) { toast('That reset link is no longer valid. Please request a new one.', 'warn'); return goTo('#forgot'); }
  app.innerHTML = `<div class="card auth stack"><h2>Choose a new password</h2><form id="rf" class="stack" novalidate>${pwField('New password', 'pw', 'new-password')}${pwField('Confirm new password', 'pw2', 'new-password')}<ul class="errs err" id="errs"></ul><button class="btn">Save new password</button></form></div>`;
  $('#rf').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), btn = e.target.querySelector('button'), er = [];
    if (f.pw.length < 8) er.push('Password needs at least 8 characters.'); else if (f.pw !== f.pw2) er.push('Passwords do not match.');
    $('#errs').innerHTML = er.map(x => `<li>${esc(x)}</li>`).join(''); if (er.length) return;
    btn.disabled = true;
    try {
      const r = await sb.auth.updateUser({password: f.pw}); if (r.error) throw r.error;
      recovery = false; toast('Password updated'); await enterAs();
    } catch (x) { $('#errs').innerHTML = `<li>${esc(/session/i.test(x.message) ? 'This reset link has expired. Please request a new one.' : authMsg(x.message || 'Something went wrong. Please try again.'))}</li>`; }
    finally { btn.disabled = false; }
  };
};
const fbPrompt = id => `<p><b>Last step:</b> send your file(s) to our Facebook page and include your order number <b>${esc(id)}</b>. You can also upload them from <a href="#dashboard">My account</a> → Add files.</p>${fbUrl() ? `<p><a class="btn" href="${esc(fbUrl())}" target="_blank" rel="noopener noreferrer">Go to Facebook page ↗</a></p>` : '<p class="note">Facebook link not set yet. Contact the shop.</p>'}<p class="note">We start printing once your files arrive.</p>`;
const receivedStamp = id => `<div class="rcvd-pad"><div class="rcvd"><span>Received</span><b>${esc(id)}</b><small>${fmtDay(todayIso(), 1)}</small></div></div>`;
views.order = sid => {
  const u = cur();
  if (!u) { toast(pendingQuote ? 'Log in to finish your order. Your quote is saved.' : 'Log in to place an order', 'warn'); return location.hash = '#login'; }
  if (u.role === 'admin') { toast('Admins manage orders from the admin page', 'warn'); return location.hash = '#admin'; }
  const S = db.services.filter(s => s.active && vars(s).length);
  if (!S.length) { app.innerHTML = '<p class="empty">No services are available right now.</p>'; return; }
  app.innerHTML = `<div class="wrap two"><form id="of" class="card stack" novalidate><h2>New order</h2><div id="capn"></div>${closedNote()}<h3 class="stp" data-n="1">Add items to your order</h3>
  <label>Service<select name="sid">${S.map(s => `<option value="${s.id}" ${s.id == sid ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
  <label id="gl"><span id="gln">Type</span><select name="group"></select></label>
  <label id="sl"><span id="sln">Size</span><select name="sub"></select></label><label>Option<select name="opt"></select></label><div id="ch" class="stack"></div>
  <fieldset id="ao" class="stack" style="border:1px solid var(--line);border-radius:10px" hidden></fieldset>
  <div class="cols" id="qc"><label><span id="ql"></span><input type="number" name="qty" min="1" max="500" value="1"></label><label id="cl">Copies<input type="number" name="copies" min="1" max="500" value="1"></label></div>
  <div class="row"><button type="button" class="btn ghost" id="addI">+ Add to order</button><small id="cur"></small></div><ul class="errs err" id="errs1"></ul><ul class="flist cart" id="cart"></ul>
  <h3 class="stp" data-n="2">Upload your files</h3>
  <label>Choose file(s) <small class="hint">PDF keeps your layout exactly. Up to ${MAX_FILES} files, 25 MB each.</small><input type="file" name="up" multiple accept="${FILE_EXT.map(x => '.' + x).join(',')}"></label>
  <ul class="errs err" id="uperr"></ul><ul class="flist" id="upl"></ul>
  <details class="note" id="fbalt"><summary><b>Can't upload? Send your files on Facebook instead</b></summary><div class="stack" style="margin-top:10px"><p style="margin:0">After you place your order, send your file(s) to our Facebook page and include your order number.</p>${fbUrl() ? `<a class="btn sm" style="justify-self:start" href="${esc(fbUrl())}" target="_blank" rel="noopener noreferrer">Open our Facebook page ↗</a>` : ''}
  <label class="row"><input type="checkbox" name="fbsend" style="width:auto">I will send my file(s) to the Facebook page after placing this order</label>
  <label>File name(s) you will send (optional)<input name="fnames" maxlength="200" placeholder="e.g. thesis-draft.pdf, cover.docx"></label></div></details>
  <h3 class="stp" data-n="3">Instructions</h3>
  <label>Special instructions<textarea name="notes" rows="3" maxlength="300" placeholder="Size details, cropping, stapling…"></textarea></label>
  <label>Your Facebook name (optional)<input name="fbname" maxlength="80" placeholder="So we can find you when your order is ready"></label>
  <h3 class="stp" data-n="4">Payment</h3><div class="opts" role="radiogroup" aria-label="Payment"><label><input type="radio" name="pay" value="gcash" checked>GCash</label><label><input type="radio" name="pay" value="cop">Cash on pickup</label></div>
  <div id="gc" class="note">Send the total to GCash <b>${esc(db.settings.gcash)}</b>, then enter the reference number.<label>GCash reference no.<input name="ref" inputmode="numeric" maxlength="13" placeholder="10–13 digits"></label><label>Screenshot of your GCash receipt (optional, helps us confirm faster)<input type="file" name="rcpt" accept="image/*"></label><ul class="flist" id="rcl"></ul></div>
  <p class="note">${FEE}</p><ul class="errs err" id="errs"></ul><button class="btn" id="osub">Review order</button></form>
  <aside class="card sum"><h3>Order summary</h3><div class="paper" id="pv" aria-hidden="true" hidden><div class="paper-sheet" id="pvs"><i></i><i></i><i></i><i></i></div><small id="pvl"></small></div><dl id="sm"></dl><ul class="env-files" id="envf" aria-label="Files"></ul><div class="total"><span>Total</span><span id="tt"></span></div><small>Pickup only. ${esc(db.settings.address)}</small></aside></div>`;
  const f = $('#of'), read = () => { const fd = new FormData(f); return {...Object.fromEntries(fd), addons: fd.getAll('addons')}; }, cs = () => svcOf(f.sid.value);
  const fillO = () => { f.opt.innerHTML = vars(cs()).filter(v => (v.group || '') === f.group.value && (v.sub || '') === f.sub.value).map(v => `<option value="${esc(v.label)}">${esc(v.label)} – ${peso(v.price)}</option>`).join(''); };
  const fillSub = () => { const s = cs(), l = [...new Set(vars(s).filter(v => (v.group || '') === f.group.value).map(v => v.sub || ''))];
    f.sub.innerHTML = l.map(x => `<option value="${esc(x)}">${esc(x || 'Standard')}</option>`).join(''); $('#sl').hidden = !l.some(Boolean); $('#sln').textContent = s.subLabel || 'Size'; fillO(); };
  const fillS = () => { const s = cs(), g = gs(s), n = unitOf(s);
    f.group.innerHTML = g.map(x => `<option value="${esc(x)}">${esc(x || 'Standard')}</option>`).join(''); $('#gl').hidden = !g.some(Boolean); $('#gln').textContent = s.groupLabel || 'Type';
    $('#ao').hidden = !(s.addons || []).length;
    $('#ao').innerHTML = `<legend>Add-ons (per ${esc(n)})</legend>` + (s.addons || []).map(a => `<label class="row"><input type="checkbox" name="addons" value="${esc(a.label)}" style="width:auto">${addonText(a)} +${peso(a.price)}</label>`).join('');
    $('#ql').textContent = s.askCopies ? `Number of ${n}s per copy` : `Number of ${n}s`; $('#cl').hidden = !s.askCopies; $('#qc').style.gridTemplateColumns = s.askCopies ? '' : '1fr'; if (!s.askCopies) f.copies.value = 1; $('#ch').innerHTML = (s.choices || []).map((c, i) => `<label>${esc(c.label)}<select name="ch${i}">${c.values.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>`).join(''); fillSub(); };
  const RO = pendingReorder; pendingReorder = null; let cart = RO ? RO.items : [], fresh = -1; const cartTotal = () => Math.round(cart.reduce((a, it) => a + it.total, 0) * 100) / 100;
  const upd = () => { const d = read(), s = cs(), v = findV(s, d.group, d.opt, d.sub); $('#gc').hidden = d.pay !== 'gcash';
    $('#cart').innerHTML = cart.map((it, i) => `<li><span>${itemLine(it)}</span><button type="button" class="btn ghost sm" data-rm="${i}" aria-label="Remove item ${i + 1}">Remove</button></li>`).join('');
    $('#cur').textContent = v ? `This item: ${peso(calc(d))} (${peso((+v.price) + addOn(s, d.addons))}/${unitOf(s)})` : '';
    $('#sm').innerHTML = (cart.length ? cart.map((it, i) => `<div class="env-slip${i === fresh ? ' new' : ''}"><dt>${esc(sName(it))}<br><small>${esc(it.item)} · Qty ${+it.qty}${it.copies > 1 ? ' × ' + +it.copies : ''}</small></dt><dd>${peso(it.total)}</dd></div>`).join('') : v ? `<div class="env-slip draft"><dt>${esc(sName(d))}<br><small>${esc(itemOf(s, d))} · Qty ${+d.qty || 0}${d.copies > 1 ? ' × ' + +d.copies : ''}</small></dt><dd>${peso(calc(d))}</dd></div>` : '<dt>No items added yet</dt><dd></dd>') + `<dt>Payment</dt><dd>${d.pay === 'gcash' ? 'GCash' : 'Cash on pickup'}</dd>`;
    $('#tt').textContent = peso(cart.length ? cartTotal() : calc(d)); /* with nothing added, the item being filled in is what gets ordered */
    const pz = paperOf([d.sub, d.group, d.opt].join(' ')); $('#pv').hidden = !pz;
    if (pz) { const sh = $('#pvs'); sh.style.setProperty('--ar', (pz[2] / pz[3]).toFixed(3)); sh.classList.toggle('color', /colou?r|full/i.test(d.opt + ' ' + d.group) && !/black|b\s*&\s*w|grayscale/i.test(d.opt + ' ' + d.group)); $('#pvl').textContent = `${pz[1]} · ${pz[2]} × ${pz[3]} mm`; } };
  const mkItem = () => { const d = read(), s = cs(), er = [];
    if (!findV(s, d.group, d.opt, d.sub)) er.push('Choose an option.');
    if (!(d.qty >= 1 && d.qty <= 500 && Number.isInteger(+d.qty))) er.push('Quantity must be a whole number from 1 to 500.');
    if (!(d.copies >= 1 && d.copies <= 500 && Number.isInteger(+d.copies))) er.push('Copies must be a whole number from 1 to 500.');
    return er.length ? {er} : {it: {sid: +d.sid, group: d.group, sub: d.sub || '', opt: d.opt, item: itemOf(s, d), addons: d.addons, qty: +d.qty, copies: +d.copies, total: calc(d)}}; };
  const addItem = () => { const r = mkItem(); $('#errs1').innerHTML = (r.er || []).map(x => `<li>${esc(x)}</li>`).join(''); if (r.er) return;
    cart.push(r.it); f.qty.value = 1; if (cs().askCopies) f.copies.value = 1; f.querySelectorAll('[name=addons]').forEach(c => c.checked = false); fresh = cart.length - 1; upd(); fresh = -1; toast('Item added. Add another or continue below.'); };

  let ups = [], rcpt = null;
  const showUps = () => { $('#envf').innerHTML = ups.map(x => `<li>${esc(x.name)}</li>`).join(''); $('#upl').innerHTML = ups.map((x, i) => `<li><span>${esc(x.name)} <small>${kb(x.size)}</small></span><button type="button" class="btn ghost sm" data-ru="${i}" aria-label="Remove ${esc(x.name)}">Remove</button></li>`).join('');
    $('#rcl').innerHTML = rcpt ? `<li><span>${esc(rcpt.name)} <small>${kb(rcpt.size)}</small></span><button type="button" class="btn ghost sm" data-rr="1">Remove</button></li>` : ''; };
  const pick = inp => { const er = [];
    [...inp.files].forEach(x => { const m = inp.name === 'rcpt' ? checkFile(x, 'receipt') : checkFile(x, 'file') || (ups.length >= MAX_FILES ? `You can upload up to ${MAX_FILES} files per order.` : '') || (ups.some(y => y.name === x.name && y.size === x.size) ? `${x.name} is already added.` : '');
      if (m) er.push(m); else if (inp.name === 'rcpt') rcpt = x; else ups.push(x); });
    inp.value = ''; $('#uperr').innerHTML = er.map(x => `<li>${esc(x)}</li>`).join(''); showUps(); };
  f.onchange = e => { if (e.target.type === 'file') return pick(e.target);
    if (e.target.name === 'sid') fillS(); else if (e.target.name === 'group') fillSub(); else if (e.target.name === 'sub') fillO(); upd(); }; f.oninput = e => { if (e.target.type !== 'file') upd(); };
  f.onclick = e => { if (e.target.id === 'addI') addItem(); const b = e.target.closest('[data-rm]'); if (b) { cart.splice(+b.dataset.rm, 1); upd(); }
    const ru = e.target.closest('[data-ru]'); if (ru) { ups.splice(+ru.dataset.ru, 1); showUps(); } if (e.target.closest('[data-rr]')) { rcpt = null; showUps(); } };
  fillS();
  /* choices from the hero quote sheet */
  const Q = pendingQuote; pendingQuote = null;
  if (Q && (!sid || +sid === Q.sid) && findV(S.find(s => s.id === Q.sid), Q.group, Q.opt, Q.sub)) { f.sid.value = Q.sid; fillS(); f.group.value = Q.group; fillSub(); f.sub.value = Q.sub; fillO(); f.opt.value = Q.opt; f.qty.value = Q.qty; f.copies.value = Q.copies; }
  upd();
  const applyCap = c => { const n = capNote(c); $('#capn').innerHTML = n; $('#osub').disabled = !!n; };
  applyCap(localCap()); sb.rpc('order_capacity').then(r => { if (!r.error && r.data && f.isConnected) applyCap(r.data); });
  f.fbname.value = u.fbName || ''; if (u.prefPay) f.querySelector(`[name=pay][value="${u.prefPay}"]`).checked = true; upd();
  if (RO) { f.fbname.value = RO.fbname || u.fbName || ''; f.notes.value = RO.notes || '';
    f.querySelector('h2').insertAdjacentHTML('afterend', `<p class="note">Items from <b>${esc(RO.from)}</b> are in your order below.${RO.skipped.length ? ' Not available any more: ' + RO.skipped.map(esc).join(', ') + '.' : ''}${RO.priceChanged ? ' Prices have changed since then, so please check the total.' : ''} Review it, send your files, and choose how to pay.</p>`); }
  f.onsubmit = e => {
    e.preventDefault(); const d = read(), er = [], files = (d.fnames || '').split(',').map(x => x.trim()).filter(Boolean); let items = cart.slice();
    if (!items.length) { const r = mkItem(); if (r.er) er.push(...r.er); else items = [r.it]; }
    if (items.some(it => svcOf(it.sid)?.needsFile !== false) && !ups.length && !d.fbsend) { er.push('Upload your file(s), or open "Send your files on Facebook instead" and tick the box.'); $('#fbalt').open = true; }
    if (d.pay === 'gcash' && !/^\d{10,13}$/.test(d.ref.trim())) er.push('Enter the 10–13 digit GCash reference number.');
    $('#errs').innerHTML = er.map(x => `<li>${esc(x)}</li>`).join(''); if (er.length) return;
    const total = Math.round(items.reduce((a, it) => a + it.total, 0) * 100) / 100;
    ask('Review your order', `<dl class="review">${items.map(it => `<dt>${esc(sName(it))}: ${esc(it.item)}${it.addons.length ? ' + ' + it.addons.map(esc).join(', ') : ''} · Qty ${+it.qty}${it.copies > 1 ? ' × ' + +it.copies + ' copies' : ''}</dt><dd>${peso(it.total)}</dd>`).join('')}<dt>Files</dt><dd class="wrap">${ups.length ? 'Upload: ' + ups.map(x => esc(x.name)).join(', ') : 'Sent via Facebook' + (files.length ? ': ' + files.map(esc).join(', ') : '')}</dd><dt>Payment</dt><dd>${d.pay === 'gcash' ? 'GCash (ref ' + esc(d.ref) + ')' + (rcpt ? ' + receipt' : '') : 'Cash on pickup'}</dd><dt><b>Total</b></dt><dd><b>${peso(total)}</b></dd></dl><p class="note">${ups.length ? 'Your files upload right after you confirm. Please keep this page open until it finishes.' : 'You will get your order number after confirming. Then send your file(s) to our Facebook page and include that number.'} We start printing once we have your files. ${FEE}</p>`, 'Confirm order', async () => {
      const r = await sb.rpc('place_order', {p_items: items.map(({sid, group, sub, opt, item, addons, qty, copies}) => ({sid, group, sub, opt, item, addons, qty, copies})), p_files: files, p_fbname: (d.fbname || '').trim(), p_notes: d.notes.trim(), p_pay: d.pay, p_ref: d.pay === 'gcash' ? d.ref.trim() : ''});
      if (r.error) { toast(r.error.message || 'Could not place the order.', 'bad'); return false; }
      const id = r.data, list = [...ups.map(file => ({file, kind: 'file'})), ...(rcpt && d.pay === 'gcash' ? [{file: rcpt, kind: 'receipt'}] : [])]; let fail = [];
      if (list.length) { $('#dlgB').insertAdjacentHTML('beforeend', '<p class="note" id="upst" aria-live="polite"></p>');
        fail = await uploadAll(id, list, (n, t, name) => { const el = $('#upst'); if (el) el.textContent = `Order ${id} placed. Uploading ${n} of ${t}: ${name}…`; }); }
      if ((d.fbname || '').trim()) db.me.fbName = d.fbname.trim(); db.me.prefPay = d.pay;
      await loadOrders(); toast('Order ' + id + ' placed'); goTo('#dashboard');
      setTimeout(() => ask('Order ' + id + ' placed', receivedStamp(id) + (fail.length ? `<p class="err">These didn't upload: ${fail.map(esc).join(', ')}.</p><p>In My account, press <b>Add files</b> next to order <b>${esc(id)}</b> to try again, or send them on our Facebook page with the order number.</p>${fbUrl() ? `<p>${fbA('Open Facebook page ↗', 'btn ghost sm')}</p>` : ''}` : ups.length ? `<p>We received your ${ups.length === 1 ? 'file' : ups.length + ' files'}. We'll start printing soon. You can follow the status in My account.</p>` : fbPrompt(id))), 80);
    });
  };
};
const normId = n => { const t = String(n || '').trim().toUpperCase(), m = t.match(/^(?:PQ)?[-\s]?(\d{4,})$/); return m ? 'PQ-' + m[1] : t; };
let trackV = '', pendingReorder = null, pendingQuote = null;
const localCap = () => ({paused: db.settings.paused === true, message: db.settings.pauseMsg || '', remaining: null});
const capNote = c => c?.paused ? `<p class="note warn-note"><b>We're not taking new online orders right now.</b> ${esc(c.message || 'Please check back later, or message us on Facebook.')}</p>` : c?.remaining === 0 ? `<p class="note warn-note"><b>We've reached today's limit for online orders.</b> Please order again tomorrow, or message us on Facebook.</p>` : '';
const pauseNote = () => capNote(localCap());
const closedNote = () => { const o = shopState(), shut = o && !o.open;
  return (shut ? `<p class="note"><b>${o.why ? "We're closed today: " + esc(o.why) + '.' : "We're closed right now."}</b> You can still place your order and we'll process it when we open. ${esc(o.text.replace(/^Closed[^·]*· o/, 'O'))}.</p>` : '') + (o?.why ? '' : closureNote()); };
views.track = id => {
  const q = normId(id);
  app.innerHTML = `<div class="wrap auth"><h2>Track your order</h2><p>Enter your order number (for example PQ-1004) and the full mobile number or the email used on the order. No account needed.</p><form id="tf" class="card stack"><label>Order number<input name="n" value="${esc(q)}" placeholder="PQ-1004" autocomplete="off" required></label><label>Mobile number or email used on the order${cur() ? ' (optional for your own orders)' : ''}<input name="v" value="${esc(trackV)}" placeholder="09XXXXXXXXX or name@gmail.com" autocomplete="off"></label><ul class="errs err" id="terr"></ul><button class="btn">Check status</button></form><div id="tr" style="margin-top:20px" aria-live="polite"></div></div>`;
  const show = async n => { const box = $('#tr');
    if (!cur() && !kindOf(trackV)) return box.innerHTML = '<p class="note">Enter the full mobile number or the email used on this order, then press Check status.</p>';
    box.innerHTML = '<p class="empty">Checking…</p>';
    const r = await sb.rpc('track_order', {p_id: n, p_v: trackV}), o = r.data; if (!box.isConnected) return;
    if (r.error) return box.innerHTML = `<p class="err">Something went wrong. Please try again.</p>`;
    if (o?.locked) return box.innerHTML = `<p class="err">Too many incorrect tries for this order. Please wait about ${+o.retryMin || 15} minute(s) and try again, or message us on our Facebook page.</p>`;
    if (!o) return box.innerHTML = `<p class="err">We couldn't find an order matching those details. Check the order number and the mobile number or email, then try again.</p>`;
    const i = STATUS.indexOf(o.status);
    const off = o.status === 'Cancelled', pick = off ? 'Cancelled' : o.status === 'Completed' ? 'Picked up' : pickupText(o) || '–';
    box.innerHTML = `<article class="stub"><div class="card stack stub-main"><div class="row between"><h3 style="margin:0">Order status</h3>${badge(o.status)}</div>${o.status === 'Cancelled' ? '' : plates(o.status)}
${o.status === 'Ready for pickup' ? `<p class="ready"><b>Your order is ready for pickup.</b><br>${esc(db.settings.address)}<br>${esc(db.settings.hours)}${paid(o) ? '' : o.pay === 'cop' ? `<br>Please bring ${peso(o.total)}.` : ''}</p>` : ''}
${o.status === 'Pending' && o.filesVia === 'facebook' ? `<p class="note">Haven't sent your files yet? Log in and use <b>Add files</b> in My account, or message them to our Facebook page with order number <b>${esc(o.id)}</b>. ${fbA('Open Facebook page ↗')}</p>` : ''}
${etaNote(o)}${itemsOf(o).map(it => `<p style="margin:0">${itemLine(it)}</p>`).join('')}<small>Placed ${fmt(o.date)}${o.updated ? ' · Last update ' + fmt(o.updated) : ''}</small></div>
<div class="card stub-tear"><small>${off ? 'Order' : 'Claim stub'}</small><b class="stub-id">${esc(o.id)}</b><dl><div><dt>Total</dt><dd>${peso(o.total)}</dd></div><div><dt>Payment</dt><dd>${badge(o.payStatus)}</dd></div><div><dt>Pickup</dt><dd>${esc(pick)}</dd></div></dl>${off || o.status === 'Completed' ? '' : '<small>Take a screenshot to show at the counter.</small>'}</div></article>`; };
  $('#tf').onsubmit = e => { e.preventDefault(); trackV = e.target.v.value.trim(); const n = normId(e.target.n.value);
    if ((trackV && !kindOf(trackV)) || (!trackV && !cur())) { $('#terr').innerHTML = '<li>Enter the full mobile number (09XXXXXXXXX) or the email used on the order.</li>'; return; } $('#terr').innerHTML = ''; if (location.hash === '#track/' + n) show(n); else location.hash = '#track/' + n; };
  if (q) show(q);
};
/* Privacy notice (Data Privacy Act of 2012, RA 10173) and Terms. Plain-language starting points: the owner should review them. */
const LEGAL_DATE = '30 November 2026';
const legal = (title, body) => { app.innerHTML = `<div class="wrap sec legal"><h2>${title}</h2><p class="hint">Last updated ${LEGAL_DATE}</p>${body}</div>`; };
views.privacy = () => { const s = db.settings, shop = esc(s.name || 'Printique');
  legal('Privacy Notice', `<p>${shop} respects your privacy and follows the Data Privacy Act of 2012 (Republic Act No. 10173). This notice explains what we collect, why, and your rights.</p>
<h3>What we collect</h3><ul><li>Your name, email address and (if you give it) mobile number, when you create an account.</li><li>Your Facebook name (optional), so we can find you on Messenger.</li><li>Your orders: items, instructions, totals and status.</li><li>Files you upload for printing.</li><li>For GCash payments: the reference number and, if you attach it, a screenshot of the receipt.</li></ul>
<h3>Why we use it</h3><ul><li>To print and prepare your order, tell you when it's ready, and confirm your payment.</li><li>To answer your questions and handle cancellations or refunds.</li><li>To keep our sales records.</li></ul><p>We don't sell your information or use it for advertising.</p>
<h3>Who can see it</h3><p>Only the shop staff. Your data is stored with our database and file storage provider (Supabase), and order emails are sent through our email provider. They handle it only so the website can work.</p>
<h3>How long we keep it</h3><ul><li><b>Print files:</b> deleted automatically 14 days after your order is completed or cancelled.</li><li><b>Orders and GCash receipts:</b> kept for our business records.</li><li><b>Your account:</b> until you ask us to delete it.</li></ul>
<h3>Your rights</h3><p>You can ask to see, correct or delete your information, or object to how we use it. Contact us at ${esc(s.email) || 'our email'}${s.phone ? ' or ' + esc(s.phone) : ''}${s.facebook ? ', or message ' + esc(s.facebook) + ' on Facebook' : ''}. If you're not satisfied, you can file a complaint with the National Privacy Commission (privacy.gov.ph).</p>
<h3>Keeping it safe</h3><p>Uploaded files and receipts are private: only you and the shop can open them. Passwords are handled by our login provider and are never visible to us.</p>
<p><a href="#terms">Read our Terms</a></p>`); };
views.terms = () => { const s = db.settings, shop = esc(s.name || 'Printique');
  legal('Terms of Service', `<p>By placing an order with ${shop}, you agree to these terms.</p>
<h3>Orders and prices</h3><p>Prices are shown on our website. Your total is shown before you confirm and is checked by our system. Estimated pickup dates are estimates, not guarantees.</p>
<h3>Your files</h3><ul><li>We print your files as you send them. Please check spelling, layout, size and colors before ordering.</li><li>${esc(FEE)} ${esc(s.editFee || '')}</li><li>You must have the right to print what you send. We may refuse files that are illegal, offensive or copied without permission.</li></ul>
<h3>Payment</h3><p>Pay by GCash or cash on pickup. GCash orders are started once we confirm the payment in our GCash account. A wrong or reused reference number may delay or cancel the order.</p>
<h3>Cancellations</h3><p>You can cancel online while your order is still <b>Pending</b>. Once printing starts, message us on Facebook. We may cancel orders with no files or payment after a few days.</p>
<h3>Refunds</h3><ul><li>If an order is cancelled before printing, a GCash payment is refunded to the number it came from.</li><li>If we make a printing mistake, we'll reprint it or refund you.</li><li>Mistakes that were in your file, or changes after printing, are not refunded.</li></ul>
<h3>Pickup</h3><p>Orders are pickup only, at ${esc(s.address) || 'our shop'} (${esc(s.hours) || 'during opening hours'}). Please collect your order soon after we tell you it's ready. If an order is left for a long time, we'll contact you; unpaid orders that are not claimed may be cancelled.</p>
<h3>Changes</h3><p>We may update these terms. The version on this page applies to new orders.</p>
<p><a href="#privacy">Read our Privacy Notice</a></p>`); };
views.faq = () => {
  const act = db.services.filter(x => x.active), st = db.settings, Q = [
    ['Which file types can I send?', `<p>We accept ${FILE_EXT.map(e => e.toUpperCase()).join(', ')}. PDF is the safest choice because the layout stays exactly as you made it.</p>`],
    ['How do I send my files?', `<p>Upload them on the order form (up to ${MAX_FILES} files, 25 MB each). Forgot one? Open My account and press <b>Add files</b> while the order is still Pending. You can also send them to our Facebook page with your order number. ${fbA('Open our Facebook page ↗')}</p><p>We delete uploaded print files 14 days after your order is completed.</p>`],
    ['How long does an order take?', `<p>These are our usual times. We start once we have your files. Each order shows an estimated pickup date based on them.</p><ul>${act.map(x => `<li>${esc(x.name)}: ${esc(x.eta)}</li>`).join('')}</ul>`],
    ['Is there a fee for editing my file?', `<p>${esc(FEE)} ${esc(st.editFee || '')}</p>`],
    ['Can I order different things at once?', '<p>Yes. On the order page, add each item to your order, for example documents and stickers, then place one order for all of them.</p>'],
    ['How do I pay?', `<p>Send the total by GCash to ${esc(st.gcash)}, enter the reference number, and attach a screenshot of the receipt if you can, or choose cash on pickup. We start GCash orders once the payment is confirmed.</p>`],
    ['Where and when do I pick up?', `<p>${esc(st.address)}<br>${esc(st.hours)}. Pickup only.</p>`],
    ['Can I cancel my order?', '<p>Yes, while your order is still <b>Pending</b>. Log in, go to My account, and press Cancel next to the order. Once we start printing, it can no longer be cancelled online, so please message us on Facebook.</p>'],
    ['How do I check my order?', '<p>Use <a href="#track">Track order</a> and enter your order number with your full mobile number or the email used on the order. No account needed. We will also email you, and message you on Facebook, when it is ready.</p>'],
    ['What do you do with my information?', '<p>We only use it to process your orders. Read our <a href="#privacy">Privacy Notice</a> and <a href="#terms">Terms</a>.</p>']];
  app.innerHTML = `<div class="wrap sec"><h2>Frequently asked questions</h2><div class="faq-list">${Q.map(([q, a]) => `<details class="card faq"><summary>${q}</summary><div class="ans">${a}</div></details>`).join('')}</div></div>`;
};
const ordersTable = (list, admin) => list.length ? `<div class="scroll"><table><thead><tr><th>Order</th><th>Date &amp; time</th>${admin ? '<th>Customer</th>' : ''}<th>Service</th><th>Total</th><th>Payment</th><th>Status</th><th>Est. pickup</th><th></th></tr></thead><tbody>${list.slice().reverse().map(o => `<tr><td>${esc(o.id)}</td><td class="w">${fmt(o.date)}</td>${admin ? `<td class="w">${esc(custName(o))}</td>` : ''}<td class="w">${esc(svcNames(o))}${o.uploads.length ? `<br><small>${upFiles(o).length ? upFiles(o).length + ' file' + (upFiles(o).length > 1 ? 's' : '') : ''}${upFiles(o).length && upReceipts(o).length ? ' + ' : ''}${upReceipts(o).length ? 'receipt' : ''}</small>` : ''}</td><td>${peso(o.total)}</td><td>${badge(o.payStatus)}</td>
<td>${admin ? `<select data-status="${esc(o.id)}" aria-label="Status">${STATUS.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select>${o.cancelledBy === 'customer' ? '<br><small class="err">Cancelled by customer</small>' : ''}${needsRefund(o) ? `<br><span class="badge b-warn">${paid(o) ? 'Refund needed' : 'Check GCash payment'}</span>` : o.refunded ? '<br><span class="badge b-ok">Refunded</span>' : ''}` : badge(o.status)}</td><td class="w">${esc(pickupText(o)) || '–'}</td><td class="row"><button class="btn ghost sm" data-act="order" data-id="${esc(o.id)}">Details</button>${!admin ? `<button class="btn ghost sm" data-act="reorder" data-id="${esc(o.id)}">Order again</button>` : ''}${!admin && o.status === 'Pending' ? `<button class="btn sm" data-act="addFiles" data-id="${esc(o.id)}">Add files</button><button class="btn ghost sm" data-act="cancelOrder" data-id="${esc(o.id)}">Cancel</button>` : ''}${admin && o.status === 'Ready for pickup' ? `<button class="btn sm" data-act="notify" data-id="${esc(o.id)}">${o.notified ? 'Notify again' : 'Notify'}</button>` : ''}${admin && needsRefund(o) ? `<button class="btn sm" data-act="refund" data-id="${esc(o.id)}">Mark refunded</button>` : ''}${admin ? `<button class="btn ghost sm" data-act="delOrder" data-id="${esc(o.id)}">Delete</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">No orders yet.</p>';
views.dashboard = () => {
  const u = cur(); if (!u || u.role === 'admin') { location.hash = u ? '#admin' : '#login'; return; }
  const mine = db.orders.filter(o => o.uid === u.id);
  app.innerHTML = `<div class="wrap sec"><div class="row between"><h2>Hello, ${esc(u.name.split(' ')[0])}</h2><div class="row"><button type="button" class="btn ghost" data-act="refresh">Refresh</button><a class="btn" href="#order">New order</a></div></div>
  <div class="stats"><div class="card stat"><b>${mine.length}</b><span>Total orders</span></div><div class="card stat"><b>${mine.filter(o => !['Completed', 'Cancelled'].includes(o.status)).length}</b><span>In progress</span></div><div class="card stat"><b>${peso(mine.filter(counts).reduce((a, o) => a + o.total, 0))}</b><span>Paid so far</span></div></div>
  ${mine.filter(o => o.status === 'Ready for pickup').map(o => `<p class="ready"><b>${esc(o.id)} is ready for pickup!</b> ${esc(db.settings.address)} · ${esc(db.settings.hours)}</p>`).join('')}
  <h3>Order history</h3><div class="card">${ordersTable(mine)}</div>
  <h3 style="margin-top:32px">My account</h3>${profileForm(u)}</div>`;
  bindProfile(u, views.dashboard);
};
const profileForm = u => `<form id="pf" class="card stack" novalidate style="max-width:520px"><label>Full name<input name="name" value="${esc(u.name)}"></label><label>Email (cannot be changed here)<input value="${esc(u.email)}" readonly aria-readonly="true"></label><label>Mobile number<input name="phone" value="${esc(u.phone)}" placeholder="09XXXXXXXXX"></label>
${u.role === 'admin' ? '' : `<label>Facebook name (filled in on new orders)<input name="fbname" maxlength="80" value="${esc(u.fbName)}"></label><label>Usual payment method<select name="ppay"><option value="">Ask me each time</option><option value="gcash" ${u.prefPay === 'gcash' ? 'selected' : ''}>GCash</option><option value="cop" ${u.prefPay === 'cop' ? 'selected' : ''}>Cash on pickup</option></select></label>`}
<fieldset class="stack"><legend>Change password (optional)</legend>${pwField('Current password (needed to change your password)', 'cur', 'current-password')}${pwField('New password', 'pw', 'new-password')}${pwField('Confirm new password', 'pw2', 'new-password')}</fieldset>
<ul class="errs err" id="errs"></ul><button class="btn">Save changes</button></form>`;
const bindProfile = (u, again) => $('#pf').onsubmit = e => {
  e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), er = [], ph = f.phone.trim();
  if (!f.name.trim()) er.push('Enter your name.');
  if (ph && kindOf(ph) !== 'phone') er.push('Enter a valid mobile number (09XXXXXXXXX).');
  if (f.pw && !f.cur) er.push('Enter your current password to change your password.');
  if (f.pw && f.pw.length < 8) er.push('New password needs at least 8 characters.');
  if (f.pw && f.pw !== f.pw2) er.push('New passwords do not match.');
  $('#errs').innerHTML = er.map(x => `<li>${esc(x)}</li>`).join(''); if (er.length) return;
  sure('Save changes?', 'Update your account details' + (f.pw ? ' and password' : '') + '?', 'Save', async () => {
    if (f.pw) {
      const c = await sb.auth.signInWithPassword({email: u.email, password: f.cur}); if (c.error) { toast('Current password is incorrect.', 'bad'); return false; }
      if (dbErr(await sb.auth.updateUser({password: f.pw}))) return false;
    }
    if (dbErr(await sb.from('profiles').update({name: f.name.trim(), phone: nphone(ph)}).eq('id', u.id))) return false;
    Object.assign(u, {name: f.name.trim(), phone: nphone(ph)});
    if (u.role !== 'admin' && ((f.fbname || '').trim() !== u.fbName || (f.ppay || '') !== u.prefPay)) {
      if (dbErr(await sb.rpc('save_preferences', {p_fb_name: (f.fbname || '').trim(), p_pay: f.ppay || null}))) return false;
      Object.assign(u, {fbName: (f.fbname || '').trim(), prefPay: f.ppay || ''}); }
    nav(); toast('Account updated'); again(); });
};
const bars = m => { const mx = Math.max(1, ...Object.values(m)); return `<div class="bars">${Object.entries(m).map(([k, v]) => `<div><span>${esc(k)}</span><i style="--w:${v / mx * 100}%"></i><b>${peso(v)}</b></div>`).join('') || '<p class="empty">No paid orders yet.</p>'}</div>`; };
const adminTabs = {
  account: () => `<h3>My account</h3>${profileForm(cur())}`,
  overview: () => { const O = filtered(), rev = O.filter(counts).reduce((a, o) => a + o.total, 0),
    sel = (k, label, list) => `<label>${label}<select data-f="${k}"><option value="">All</option>${list.map(([v, t]) => `<option value="${esc(v)}" ${String(F[k]) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    return `<div class="row between"><h3>Overview</h3><div class="row"><button type="button" class="btn sm" data-act="walkin">Add walk-in order</button><button type="button" class="btn ${db.settings.paused === true ? '' : 'ghost '}sm" data-act="togglePause">${db.settings.paused === true ? 'Resume online orders' : 'Pause online orders'}</button><button type="button" class="btn ghost sm" data-act="printSlips">Print slips</button><button type="button" class="btn ghost sm" data-act="refresh">Refresh</button><time id="clock" class="clock">${nowStr()}</time></div></div>
${db.settings.paused === true ? '<p class="note warn-note"><b>Online orders are paused.</b> Customers can browse but not order. Walk-in orders still work.</p>' : ''}
<div class="stats"><div class="card stat"><b>${peso(rev)}</b><span>Verified sales</span></div><div class="card stat"><b>${O.length}</b><span>Orders shown</span></div><div class="card stat"><b>${O.filter(o => o.payStatus === 'Awaiting verification').length}</b><span>Payments to verify</span></div><div class="card stat"><b>${db.users.filter(u => u.role === 'customer').length}</b><span>Customers</span></div><div class="card stat"><b>${db.orders.filter(needsRefund).length}</b><span>Refunds to check</span></div></div>
${followUps()}<div class="card filters">${sel('status', 'Status', STATUS.map(x => [x, x]))}${sel('pay', 'Payment', ['Awaiting verification', 'Verified', 'Rejected', 'Pay at pickup', 'Paid', 'Cancelled'].map(x => [x, x]))}${sel('sid', 'Service', db.services.map(x => [x.id, x.name]))}
<label>Period<select data-f="per">${[['all', 'All time'], ['today', 'Today'], ['7d', 'Last 7 days'], ['month', 'This month']].map(([v, t]) => `<option value="${v}" ${F.per === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
<label>From (date &amp; time)<input type="datetime-local" data-f="from" value="${F.from}"></label><label>To (date &amp; time)<input type="datetime-local" data-f="to" value="${F.to}"></label><button type="button" class="btn ghost sm" data-act="resetF">Reset filters</button></div>
<h3>Orders (${O.length} of ${db.orders.length})</h3><div class="card">${ordersTable(O.slice(-20), 1)}</div>`; },
  services: () => `<div class="row between"><h3>Services</h3><button class="btn sm" data-act="svcForm">Add service</button></div><div class="card scroll"><table><thead><tr><th>Name</th><th>Options</th><th>Starting price</th><th>Ready in</th><th>Visible</th><th></th></tr></thead><tbody>${db.services.map(s => `<tr><td>${esc(s.name)}</td><td>${vars(s).length}</td><td>${peso(minP(s))} / ${esc(unitOf(s))}</td><td>${esc(s.eta)}</td><td>${s.active ? 'Yes' : 'Hidden'}</td><td class="row"><button class="btn ghost sm" data-act="svcForm" data-id="${s.id}">Edit</button><button class="btn ghost sm" data-act="svcDel" data-id="${s.id}">Delete</button></td></tr>`).join('')}</tbody></table></div>`,
  orders: () => `<div class="row between"><h3>Orders</h3><div class="row"><button class="btn sm" data-act="walkin">Add walk-in order</button>${db.orders.length ? '<button class="btn ghost sm" data-act="clearOrders">Delete all orders</button>' : ''}</div></div><div class="card">${ordersTable(db.orders, 1)}</div>`,
  customers: () => `<h3>Customers</h3><div class="card scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Mobile</th><th>Orders</th><th>Spent</th></tr></thead><tbody>${db.users.filter(u => u.role === 'customer').map(u => { const o = db.orders.filter(x => x.uid === u.id); return `<tr><td>${esc(u.name)}</td><td>${esc(u.email) || '–'}</td><td>${esc(u.phone) || '–'}</td><td>${o.length}</td><td>${peso(o.filter(counts).reduce((a, x) => a + x.total, 0))}</td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">No customers yet.</td></tr>'}</tbody></table></div>`,
  payments: () => { const P = db.orders; return `<h3>Payments</h3><div class="card scroll"><table><thead><tr><th>Order</th><th>Method</th><th>Reference</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>${P.map(o => `<tr><td>${esc(o.id)}</td><td>${o.pay === 'gcash' ? 'GCash' : 'Cash on pickup'}</td><td>${esc(o.ref) || '–'}</td><td>${peso(o.total)}</td><td>${badge(o.payStatus)}</td><td class="row">${o.payStatus === 'Awaiting verification' ? `<button class="btn sm" data-act="verify" data-id="${esc(o.id)}">Verify</button><button class="btn ghost sm" data-act="reject" data-id="${esc(o.id)}">Reject</button>` : o.pay === 'cop' && o.payStatus === 'Pay at pickup' ? `<button class="btn sm" data-act="cash" data-id="${esc(o.id)}">Mark paid</button>` : ''}${upReceipts(o).length ? `<button class="btn ghost sm" data-act="receipt" data-id="${esc(o.id)}">View receipt</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`; },
  reports: () => { const by = {}, pm = {}, ch = {}; db.orders.filter(counts).forEach(o => { itemsOf(o).forEach(it => { const n = sName(it); by[n] = (by[n] || 0) + it.total; }); const p = o.pay === 'gcash' ? 'GCash' : 'Cash'; pm[p] = (pm[p] || 0) + o.total; const c = isWalkin(o) ? 'Walk-in' : 'Online'; ch[c] = (ch[c] || 0) + o.total; });
    return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))"><div class="card"><h3>Sales by service</h3>${bars(by)}</div><div class="card"><h3>Sales by payment method</h3>${bars(pm)}</div><div class="card"><h3>Sales by channel</h3>${bars(ch)}</div></div>`; },
  settings: () => { const s = db.settings; return `<h3>Business information</h3><form id="sf" class="card stack" style="max-width:520px">${[['name', 'Shop name'], ['address', 'Address'], ['phone', 'Phone'], ['hours', 'Opening hours (format: Mon–Sat, 8:00 AM – 6:00 PM)'], ['gcash', 'GCash number'], ['email', 'Email'], ['facebook', 'Facebook page name'], ['fbUrl', 'Facebook page link (customers send files here)'], ['editFee', 'File editing fee (shown in FAQ)']].map(([k, l]) => `<label>${l}<input name="${k}" value="${esc(s[k])}" required></label>`).join('')}<button class="btn">Save settings</button></form>${ordersPanel()}${closedPanel()}`; }
};
const followUps = () => { const U = unclaimedList(), S = staleList(), ready = o => { const n = daysText(readySince(o)); return n === 'today' ? 'Ready today' : 'Ready for ' + n; };
  return (U.length ? `<div class="card fu"><div class="row between"><h3>Unclaimed orders (${U.length})</h3><small>Ready for pickup ${setN('unclaimedDays', 3)}+ days. Follow up or clear the shelf.</small></div><div class="scroll"><table><tbody>${U.map(o => `<tr><td>${esc(o.id)}</td><td class="w">${esc(custName(o))}</td><td>${peso(o.total)}<br>${badge(o.payStatus)}</td><td class="w">${esc(ready(o))}${o.notified ? '<br><small>Notified ' + esc(fmt(o.notified)) + '</small>' : ''}${o.emailed ? '<br><small>Emailed ' + esc(fmt(o.emailed)) + '</small>' : ''}</td><td class="row"><button class="btn sm" data-act="notify" data-id="${esc(o.id)}">Notify again</button><button class="btn ghost sm" data-act="complete" data-id="${esc(o.id)}">Mark claimed</button><button class="btn ghost sm" data-act="order" data-id="${esc(o.id)}">Details</button></td></tr>`).join('')}</tbody></table></div></div>` : '')
  + (S.length ? `<div class="card fu"><div class="row between"><h3>Stale orders (${S.length})</h3><div class="row"><small>Pending ${setN('staleDays', 5)}+ days with no files uploaded and no payment.</small><button class="btn ghost sm" data-act="staleAll">Cancel all ${S.length}</button></div></div><div class="scroll"><table><tbody>${S.map(o => `<tr><td>${esc(o.id)}</td><td class="w">${esc(custName(o))}${o.fbname ? '<br><small>FB: ' + esc(o.fbname) + '</small>' : ''}</td><td>${peso(o.total)}<br>${badge(o.payStatus)}</td><td class="w">Placed ${esc(daysText(o.date))} ago</td><td class="row"><button class="btn ghost sm" data-act="order" data-id="${esc(o.id)}">Details</button><button class="btn ghost sm" data-act="staleCancel" data-id="${esc(o.id)}">Cancel</button></td></tr>`).join('')}</tbody></table></div></div>` : ''); };
const ordersPanel = () => { const s = db.settings;
  return `<h3 style="margin-top:32px">Online orders</h3><form id="opf" class="card stack" style="max-width:520px" novalidate>
<label class="row"><input type="checkbox" name="accept" style="width:auto" ${s.paused === true ? '' : 'checked'}><span>Accept new online orders<br><small class="hint">Untick when you're swamped. Walk-in orders still work.</small></span></label>
<label>Message shown while paused (optional)<input name="pauseMsg" maxlength="160" value="${esc(s.pauseMsg)}" placeholder="e.g. Back on Monday! Message us on Facebook for rush jobs."></label>
<label>Max online orders per day (blank = no limit)<input name="dailyCap" type="number" min="1" max="999" step="1" value="${esc(s.dailyCap)}"></label>
<div class="cols"><label>Flag as unclaimed after (days ready)<input name="unclaimedDays" type="number" min="1" max="60" value="${setN('unclaimedDays', 3)}"></label><label>Flag as stale after (days pending)<input name="staleDays" type="number" min="1" max="60" value="${setN('staleDays', 5)}"></label></div>
<label class="row"><input type="checkbox" name="emailReset" style="width:auto" ${s.emailReset === true ? 'checked' : ''}><span>Customers can reset their own password by email<br><small class="hint">Turn on only after email (SMTP) and the redirect URL are set up in Supabase (see supabase/README.md).</small></span></label>
<button class="btn">Save</button></form>`; };
const saveSettings = async v => { const data = {...db.settings, ...v}; if (dbErr(await sb.from('settings').upsert({id: 1, data}))) return false; db.settings = data; nav(); return true; };
const bindOrdersPanel = () => { const opf = $('#opf'); if (!opf) return; opf.onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(opf)), cap = f.dailyCap.trim(), n = (x, d) => Math.min(60, Math.max(1, parseInt(x, 10) || d));
  if (cap && !(/^\d+$/.test(cap) && +cap >= 1)) return toast('The daily limit must be a whole number, or blank for no limit', 'bad');
  const v = {paused: !f.accept, pauseMsg: f.pauseMsg.trim(), dailyCap: cap, unclaimedDays: n(f.unclaimedDays, 3), staleDays: n(f.staleDays, 5), emailReset: !!f.emailReset};
  sure('Save online order settings?', v.paused ? 'New online orders will be <b>paused</b>.' : 'Online orders stay open' + (cap ? `, up to <b>${+cap}</b> per day` : '') + '.', 'Save', async () => { if (!await saveSettings(v)) return false; toast('Saved'); views.admin(); }); }; };
views.admin = t => {
  const u = cur(); if (!u || u.role !== 'admin') { toast('Admin access only', 'warn'); return location.hash = '#login'; }
  if (t && adminTabs[t]) tab = t;
  app.innerHTML = `<div class="wrap sec adm"><aside><h2>Admin</h2><div class="tabs" role="tablist">${[...Object.keys(adminTabs).filter(k => k !== 'account'), 'account'].map(k => `<button role="tab" aria-selected="${k === tab}" data-act="tab" data-id="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></aside><section class="adm-main">${adminTabs[tab]()}</section></div>`;
  if ($('#pf')) bindProfile(u, () => views.admin());
  bindClosed(); bindOrdersPanel();
  const sf = $('#sf'); if (sf) sf.onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(sf)); if (Object.values(f).some(v => !v.trim())) return toast('Fill in every field', 'bad'); if (!/^https?:\/\/\S+$/i.test(f.fbUrl.trim())) return toast('Facebook link must start with https://', 'bad'); sure('Save settings?', 'Update your business information?', 'Save', async () => { if (dbErr(await sb.from('settings').upsert({id: 1, data: {...db.settings, ...f}}))) return false; db.settings = {...db.settings, ...f}; nav(); toast('Settings saved'); }); };
};

/* ---------- actions ---------- */
const setPay = (id, v, msg) => sure('Are you sure?', `Mark the payment for ${esc(id)} as <b>${esc(v)}</b>?`, 'Yes, confirm', async () => { if (await patchOrder(id, {pay_status: v})) { toast(msg); views.admin(); } });
const vrow = (v = {}) => `<div class="rowf v"><input name="vg" placeholder="e.g. Glossy" aria-label="Group" value="${esc(v.group)}"><input name="vs" placeholder="e.g. Mini (2.1×3.4 in)" aria-label="Sub-group" value="${esc(v.sub)}"><input name="vl" placeholder="Size, e.g. 4R (4×6 in)" aria-label="Size or option" value="${esc(v.label)}"><input name="vp" type="number" min="0" step="0.5" placeholder="₱" aria-label="Price" value="${v.price ?? ''}"><button type="button" class="btn ghost sm" data-act="rmRow" aria-label="Remove">×</button></div>`;
const crow = (c = {}) => `<div class="rowf c"><input name="cl" placeholder="Heading, e.g. Size" aria-label="Choice heading" value="${esc(c.label)}"><input name="cv" placeholder="Mini (2.1×3.4 in), Classic (3.5×4.2 in)" aria-label="Values" value="${esc((c.values || []).join(', '))}"><button type="button" class="btn ghost sm" data-act="rmRow" aria-label="Remove">×</button></div>`;
const arow = (a = {}) => `<div class="rowf a"><input name="al" placeholder="Add-on, e.g. Matte finish" aria-label="Add-on" value="${esc(a.label)}"><input name="ap" type="number" min="0" step="0.5" placeholder="₱" aria-label="Price" value="${a.price ?? ''}"><button type="button" class="btn ghost sm" data-act="rmRow" aria-label="Remove">×</button></div>`;
const sure = (title, msg, label, fn) => { ask(title, `<p>${msg}</p>`, label, fn); return false; };
const enterAs = async () => { await loadAll(); if (!db.me) { toast('Could not load your account. Please try again.', 'bad'); return; } nav(); toast(`Welcome, ${db.me.name.split(' ')[0] || 'back'}!`); goTo(db.me.role === 'admin' ? '#admin' : pendingQuote ? '#order/' + pendingQuote.sid : '#dashboard'); };
const closedPanel = () => { const t = todayIso(), l = (db.settings.closed || []).filter(c => (c.to || c.from) >= t).sort((a, b) => a.from < b.from ? -1 : 1);
  return `<h3 style="margin-top:32px">Closed days</h3><div class="card stack" style="max-width:520px"><p style="margin:0">Holidays or days off. On these dates the "Open now" badge shows closed and pickup estimates skip the day.</p>
<ul class="flist">${l.map(c => `<li><span><b>${rangeText(c, 1)}</b>${c.reason ? ' · ' + esc(c.reason) : ''}</span><button type="button" class="btn ghost sm" data-act="rmClosed" data-id="${esc(c.from)}|${esc(c.to || c.from)}">Remove</button></li>`).join('')}</ul>
<form id="cf" class="stack" novalidate><div class="rowf cl"><label>From<input type="date" name="from" min="${t}"></label><label>To (optional)<input type="date" name="to" min="${t}"></label><label>Reason (optional)<input name="reason" maxlength="60" placeholder="e.g. Christmas Day"></label></div><button class="btn sm" style="justify-self:start">Add closed day</button></form></div>`; };
const saveClosed = async list => { if (dbErr(await sb.from('settings').upsert({id: 1, data: {...db.settings, closed: list}}))) return false; db.settings.closed = list; nav(); return true; };
const bindClosed = () => { const cf = $('#cf'); if (!cf) return; cf.onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(cf)), to = f.to || f.from, t = todayIso();
  if (!f.from) return toast('Pick the first closed date', 'bad'); if (to < f.from) return toast('The end date is before the start date', 'bad');
  if ((Date.parse(to) - Date.parse(f.from)) / DAY_MS > 365) return toast('A closed period can be at most one year', 'bad');
  const list = [...(db.settings.closed || []).filter(c => (c.to || c.from) >= t), {from: f.from, to, reason: f.reason.trim()}].sort((a, b) => a.from < b.from ? -1 : 1);
  if (await saveClosed(list)) { toast('Closed day added'); views.admin(); } }; };
const acts = {
  rmClosed: async id => { const [a, b] = id.split('|'); if (await saveClosed((db.settings.closed || []).filter(c => !(c.from === a && (c.to || c.from) === b)))) { toast('Closed day removed'); views.admin(); } },
  walkin: () => { const S = db.services.filter(s => vars(s).length); if (!S.length) return toast('Add a service first.', 'warn');
    let cart = []; const tot = () => Math.round(cart.reduce((a, it) => a + it.total, 0) * 100) / 100;
    ask('Add walk-in order', `<div class="stack" id="wi"><p class="note" style="margin:0">For orders taken at the counter. They count in your sales reports like online orders.</p>
<label>Customer name (optional)<input name="cname" maxlength="80" placeholder="e.g. Aling Rosa"></label>
<fieldset class="stack"><legend>Items</legend><label>Service<select name="sid">${S.map(s => `<option value="${s.id}">${esc(s.name)}${s.active ? '' : ' (hidden)'}</option>`).join('')}</select></label>
<label id="wgl"><span id="wgn"></span><select name="group"></select></label><label id="wsl"><span id="wsn"></span><select name="sub"></select></label><label>Option<select name="opt"></select></label><div id="wch" class="stack"></div><div id="wao" class="stack"></div>
<div class="cols"><label><span id="wql"></span><input type="number" name="qty" min="1" max="500" value="1"></label><label id="wcl">Copies<input type="number" name="copies" min="1" max="500" value="1"></label></div>
<div class="row"><button type="button" class="btn ghost sm" id="wadd">+ Add item</button><small id="wcur"></small></div><ul class="errs err" id="werr"></ul><ul class="flist cart" id="wcart"></ul></fieldset>
<div class="row between"><b>Total</b><b id="wtot"></b></div>
<div class="cols"><label>Payment<select name="pay"><option value="cash">Cash, paid now</option><option value="gcash">GCash, received</option><option value="later">Not paid yet (pay at pickup)</option></select></label><label>Status<select name="status">${STATUS.filter(x => x !== 'Cancelled').map(x => `<option ${x === 'Completed' ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
<label id="wrl" hidden>GCash reference no. (optional)<input name="ref" inputmode="numeric" maxlength="13"></label>
<label>Date &amp; time<input type="datetime-local" name="when" value="${localNow()}"></label><label>Notes (optional)<input name="notes" maxlength="300"></label></div>`, 'Save walk-in order', async () => {
      const d = rd(); if (!cart.length) { $('#werr').innerHTML = '<li>Add at least one item first.</li>'; return false; }
      const P = {cash: ['cop', 'Paid'], gcash: ['gcash', 'Verified'], later: ['cop', 'Pay at pickup']}[d.pay];
      if (d.pay === 'later' && d.status === 'Completed') { toast('A completed order should be marked as paid.', 'bad'); return false; }
      if (d.pay === 'gcash' && d.ref.trim() && !/^\d{10,13}$/.test(d.ref.trim())) { toast('GCash reference must be 10–13 digits, or leave it blank.', 'bad'); return false; }
      const when = d.when ? new Date(d.when) : new Date(); if (isNaN(when)) { toast('Enter a valid date and time.', 'bad'); return false; }
      /* 'WI-NEW' is replaced with the next WI-xxxx number by a database trigger (supabase/004_walkin_ids.sql) */
      const row = {id: 'WI-NEW', user_id: db.me.id, items: cart.map(({sid, group, sub, opt, item, addons, qty, copies, total}) => ({sid, group, sub, opt, item, addons, qty, copies, total})), files: [], fbname: d.cname.trim(), notes: d.notes.trim(), pay: P[0], ref: d.pay === 'gcash' ? d.ref.trim() : '', pay_status: P[1], status: d.status, total: tot(), created_at: when.toISOString(), updated_at: nowIso()};
      const r = await sb.from('orders').insert(row).select('id');
      if (dbErr(r)) return false; if (!r.data?.length) { toast('Could not save the order.', 'bad'); return false; }
      await loadOrders(); toast('Walk-in order ' + r.data[0].id + ' added'); views.admin(); });
    const F2 = $('#dlgForm'), w = $('#wi'), rd = () => { const fd = new FormData(F2); return {...Object.fromEntries(fd), addons: fd.getAll('addons')}; }, cs = () => svcOf(F2.sid.value);
    const fillO = () => { F2.opt.innerHTML = vars(cs()).filter(v => (v.group || '') === F2.group.value && (v.sub || '') === F2.sub.value).map(v => `<option value="${esc(v.label)}">${esc(v.label)} – ${peso(v.price)}</option>`).join(''); };
    const fillSub = () => { const sv = cs(), l = [...new Set(vars(sv).filter(v => (v.group || '') === F2.group.value).map(v => v.sub || ''))];
      F2.sub.innerHTML = l.map(x => `<option value="${esc(x)}">${esc(x || 'Standard')}</option>`).join(''); $('#wsl').hidden = !l.some(Boolean); $('#wsn').textContent = sv.subLabel || 'Size'; fillO(); };
    const fillS = () => { const sv = cs(), g = gs(sv), n = unitOf(sv);
      F2.group.innerHTML = g.map(x => `<option value="${esc(x)}">${esc(x || 'Standard')}</option>`).join(''); $('#wgl').hidden = !g.some(Boolean); $('#wgn').textContent = sv.groupLabel || 'Type';
      $('#wao').innerHTML = (sv.addons || []).map(a => `<label class="row"><input type="checkbox" name="addons" value="${esc(a.label)}" style="width:auto">${addonText(a)} +${peso(a.price)}</label>`).join('');
      $('#wql').textContent = sv.askCopies ? `Number of ${n}s per copy` : `Number of ${n}s`; $('#wcl').hidden = !sv.askCopies; if (!sv.askCopies) F2.copies.value = 1;
      $('#wch').innerHTML = (sv.choices || []).map((c, i) => `<label>${esc(c.label)}<select name="ch${i}">${c.values.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>`).join(''); fillSub(); };
    const upd = () => { const d = rd(), sv = cs(), v = findV(sv, d.group, d.opt, d.sub); $('#wrl').hidden = d.pay !== 'gcash';
      $('#wcart').innerHTML = cart.map((it, i) => `<li><span>${itemLine(it)}</span><button type="button" class="btn ghost sm" data-rm="${i}" aria-label="Remove item ${i + 1}">Remove</button></li>`).join('');
      $('#wcur').textContent = v ? `This item: ${peso(calc(d))}` : ''; $('#wtot').textContent = peso(tot()); };
    w.onchange = e => { const n = e.target.name; if (n === 'sid') fillS(); else if (n === 'group') fillSub(); else if (n === 'sub') fillO(); upd(); }; w.oninput = upd;
    w.onclick = e => { if (e.target.id === 'wadd') { const d = rd(), sv = cs(), er = [];
        if (!findV(sv, d.group, d.opt, d.sub)) er.push('Choose an option.');
        if (!(d.qty >= 1 && d.qty <= 500 && Number.isInteger(+d.qty))) er.push('Quantity must be a whole number from 1 to 500.');
        if (!(d.copies >= 1 && d.copies <= 500 && Number.isInteger(+d.copies))) er.push('Copies must be a whole number from 1 to 500.');
        $('#werr').innerHTML = er.map(x => `<li>${esc(x)}</li>`).join(''); if (er.length) return;
        cart.push({sid: +d.sid, group: d.group, sub: d.sub || '', opt: d.opt, item: itemOf(sv, d), addons: d.addons, qty: +d.qty, copies: +d.copies, total: calc(d)});
        F2.qty.value = 1; if (sv.askCopies) F2.copies.value = 1; w.querySelectorAll('[name=addons]').forEach(c => c.checked = false); upd(); }
      const b = e.target.closest('[data-rm]'); if (b) { cart.splice(+b.dataset.rm, 1); upd(); } };
    fillS(); upd(); },
  reorder: id => { const u = cur(), o = db.orders.find(x => x.id === id); if (!u || !o || o.uid !== u.id) return;
    const items = [], skipped = [];
    itemsOf(o).forEach(it => { const s = svcOf(it.sid);
      if (!s?.active || !findV(s, it.group, it.opt, it.sub)) return skipped.push(sName(it));
      const n = {sid: it.sid, group: it.group || '', sub: it.sub || '', opt: it.opt, item: it.item, addons: (it.addons || []).filter(a => (s.addons || []).some(x => x.label === a)), qty: it.qty, copies: it.copies || 1};
      items.push({...n, total: calc(n)}); });
    if (!items.length) return toast('Those items are not available any more. Please start a new order.', 'warn');
    const oldT = itemsOf(o).reduce((a, it) => a + (+it.total || 0), 0), newT = items.reduce((a, it) => a + it.total, 0);
    pendingReorder = {items, skipped, from: id, fbname: o.fbname, notes: o.notes, priceChanged: !skipped.length && Math.abs(oldT - newT) > .005};
    const d = $('#dlg'); if (d.open) d.close(); goTo('#order'); },
  cancelOrder: id => { const u = cur(), o = db.orders.find(x => x.id === id);
    if (!u || !o || o.uid !== u.id) return;
    if (o.status !== 'Pending') return toast('This order can no longer be cancelled because we already started on it. Please message us on Facebook.', 'warn');
    ask('Cancel order ' + id + '?', `<p>Order ${esc(id)} (${peso(o.total)}) will be cancelled. This can't be undone.</p>${o.pay === 'gcash' ? '<p class="note">If you already sent your GCash payment, please message us on our Facebook page so we can arrange your refund.</p>' : ''}<label>Reason (optional)<textarea name="reason" rows="2" maxlength="200" placeholder="Why are you cancelling?"></textarea></label>`, 'Yes, cancel order', async f => {
      const r = await sb.rpc('cancel_order', {p_id: id, p_reason: (f.get('reason') || '').trim()});
      await loadOrders();
      if (r.error) { toast(r.error.message || 'Could not cancel the order.', 'bad'); return views.dashboard(); }
      toast('Order ' + id + ' cancelled'); views.dashboard(); }); },
  refund: id => sure('Mark as refunded?', `Confirm that you have refunded the customer for ${esc(id)}?`, 'Yes, refunded', async () => { if (await patchOrder(id, {refunded: nowIso()})) { toast(id + ' marked as refunded'); views.admin(); } }),
  delOrder: id => ask('Delete order?', `<p>Order ${esc(id)} will be removed from the list and from sales totals. This can't be undone.</p>`, 'Delete order', async () => { const r = await sb.from('orders').delete().eq('id', id).select('id'); if (dbErr(r)) return; await loadOrders(); toast('Order deleted'); views.admin(); }),
  clearOrders: () => ask('Delete all orders?', `<p>All ${db.orders.length} orders will be removed, and sales reports will reset to zero. This can't be undone.</p>`, 'Delete all', async () => { const r = await sb.from('orders').delete().gte('created_at', '1970-01-01').select('id'); if (dbErr(r)) return; await loadOrders(); toast('All orders deleted'); views.admin(); }),
  resetF: () => { F = {status: '', pay: '', sid: '', per: 'all', from: '', to: ''}; views.admin(); },
  eye: (_, b) => { const i = b.parentElement.querySelector('input'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.setAttribute('aria-pressed', show); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); b.firstElementChild.innerHTML = show ? EYE_OFF : EYE; },
  refresh: async () => { await loadOrders(); rerender(); toast('Refreshed'); },
  logout: () => sure('Log out?', 'You will need to log in again to place or track orders.', 'Log out', async () => { db.me = null; await sb.auth.signOut(); await loadAll(); nav(); toast('Logged out'); goTo('#home'); }),
  tab: id => views.admin(id),
  addV: () => $('#vrows').insertAdjacentHTML('beforeend', vrow()),
  addC: () => $('#crows').insertAdjacentHTML('beforeend', crow()),
  addA: () => $('#arows').insertAdjacentHTML('beforeend', arow()),
  rmRow: (_, b) => b.closest('.rowf').remove(),
  svcForm: id => { const s = id ? svcOf(id) : {name: '', desc: '', eta: '', unit: '', icon: 'star', active: true, needsFile: true, askCopies: false, variants: [{}], addons: []};
    ask(id ? 'Edit service' : 'Add service', `<div class="stack"><label>Name<input name="name" value="${esc(s.name)}" placeholder="e.g. Photo printing"></label><label>Description<textarea name="desc" rows="2">${esc(s.desc)}</textarea></label>
<div class="cols"><label>Sold per (unit)<input name="unit" value="${esc(s.unit)}" placeholder="page, photo, piece, sticker…"></label><label>Ready in<input name="eta" value="${esc(s.eta)}" placeholder="Same day"></label></div>
<div class="cols"><label>Group question<input name="gl" value="${esc(s.groupLabel)}" placeholder="Material, Color…"></label><label>Sub-group question<input name="sl" value="${esc(s.subLabel)}" placeholder="Size…"></label></div>
<fieldset class="stack"><legend>Options and prices</legend><small>Each row is one priced choice. Use Group (like Glossy or Matte) and Sub-group (like a size) to organize them. The Option is the last choice, such as “5 pcs”.</small><div class="rowf head v"><b>Group (optional)</b><b>Sub-group (optional)</b><b>Size / option</b><b>Price (₱)</b><span></span></div><div id="vrows">${(s.variants.length ? s.variants : [{}]).map(vrow).join('')}</div><button type="button" class="btn ghost sm" data-act="addV">Add option</button></fieldset>
<fieldset class="stack"><legend>Add-ons (optional, price added per unit)</legend><div id="arows">${(s.addons || []).filter(a => !a.rush).map(arow).join('')}</div><button type="button" class="btn ghost sm" data-act="addA">Add add-on</button></fieldset>
<fieldset class="stack"><legend>Rush option (optional)</legend><small>Customers can tick Rush for an extra fee per unit. Their estimated pickup then uses the rush time. Leave blank for no rush.</small><div class="cols"><label>Rush fee (₱ per unit)<input name="rf" type="number" min="0" step="0.5" value="${rushOf(s)?.price ?? ''}"></label><label>Rush ready in<input name="re" value="${esc(rushOf(s)?.eta)}" placeholder="Same day"></label></div></fieldset>
<fieldset class="stack"><legend>Extra choices (optional, no price change)</legend><small>For things like Size. Customers pick one value. Separate the values with commas.</small><div id="crows">${(s.choices || []).map(crow).join('')}</div><button type="button" class="btn ghost sm" data-act="addC">Add choice</button></fieldset>
<label>Icon<select name="icon">${Object.keys(ICONS).map(k => `<option ${k === s.icon ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
 <label class="row"><input type="checkbox" name="ac" style="width:auto" ${s.askCopies ? 'checked' : ''}>Ask for copies (how many full copies of the whole order to print)</label>
<label class="row"><input type="checkbox" name="needsFile" style="width:auto" ${s.needsFile !== false ? 'checked' : ''}>Customers must upload a file</label><label class="row"><input type="checkbox" name="active" style="width:auto" ${s.active ? 'checked' : ''}>Visible to customers</label></div>`, 'Save service', f => {
      const variants = [], addons = [], vg = f.getAll('vg'), vp = f.getAll('vp'), al = f.getAll('al'), ap = f.getAll('ap');
      f.getAll('vl').forEach((l, i) => { if (l.trim() && +vp[i] > 0) variants.push({group: vg[i].trim(), sub: (f.getAll('vs')[i] || '').trim(), label: l.trim(), price: +vp[i]}); });
      al.forEach((l, i) => { if (l.trim() && +ap[i] > 0 && l.trim().toLowerCase() !== 'rush') addons.push({label: l.trim(), price: +ap[i]}); });
      const rf = +f.get('rf'), re = (f.get('re') || '').trim(); if (rf > 0) { if (!re) { toast('Enter when rush orders are ready, e.g. Same day', 'bad'); return false; } addons.unshift({label: 'Rush', price: rf, rush: true, eta: re}); }
      if (!f.get('name').trim() || !variants.length) { toast('Enter a name and at least one option with a price above zero', 'bad'); return false; }
      const v = {name: f.get('name').trim(), desc: f.get('desc').trim(), unit: f.get('unit').trim() || 'piece', eta: f.get('eta').trim() || '–', groupLabel: f.get('gl').trim() || 'Type', subLabel: f.get('sl').trim() || 'Size', choices: f.getAll('cl').map((l, i) => ({label: l.trim(), values: (f.getAll('cv')[i] || '').split(',').map(x => x.trim()).filter(Boolean)})).filter(c => c.label && c.values.length), icon: f.get('icon'), active: f.get('active') === 'on', needsFile: f.get('needsFile') === 'on', askCopies: f.get('ac') === 'on', variants, addons};
      return sure(id ? 'Save changes?' : 'Add this service?', `${id ? 'Update' : 'Add'} <b>${esc(v.name)}</b> with ${variants.length} option(s)?`, 'Save service', async () => { const row = fromService(v), r = id ? await sb.from('services').update(row).eq('id', id).select('id') : await sb.from('services').insert(row).select('id'); if (dbErr(r)) return; if (!r.data?.length) { toast('Could not save the service.', 'bad'); return; } await loadServices(); toast('Service saved'); views.admin(); }); }); },
  svcDel: id => ask('Delete service?', `<p>${esc(svcOf(id).name)} will be removed from the catalog. Past orders keep their totals.</p>`, 'Delete', async () => { const r = await sb.from('services').delete().eq('id', id).select('id'); if (dbErr(r)) return; await loadServices(); toast('Service deleted'); views.admin(); }),
  order: id => { const o = db.orders.find(x => x.id === id), i = STATUS.indexOf(o.status), adm = cur()?.role === 'admin';
    ask('Order ' + o.id, `${o.status === 'Cancelled' ? '' : plates(o.status)}<p>${badge(o.status)} ${badge(o.payStatus)}${o.notified ? ' <span class="badge">Notified</span>' : ''}${o.emailed ? ' <span class="badge">Emailed</span>' : ''}<br><small>Placed ${fmt(o.date)}${o.updated ? ' · Last update ' + fmt(o.updated) : ''}</small></p>${etaNote(o)}${itemsOf(o).map(it => `<p>${itemLine(it)}</p>`).join('')}${o.cancelledBy === 'customer' ? `<p class="note">Cancelled by customer${o.cancelReason ? ': ' + esc(o.cancelReason) : ''}</p>` : o.status === 'Cancelled' && o.cancelReason ? `<p class="note">Cancelled: ${esc(o.cancelReason)}</p>` : ''}${adm && needsRefund(o) ? `<p class="note">${paid(o) ? 'Payment was received: refund needed.' : 'GCash payment not verified yet: check your GCash for this reference, then Reject it or mark it refunded.'}</p>` : ''}${o.refunded ? `<p class="note">Refunded ${fmt(o.refunded)}</p>` : ''}<p><b>Order total: ${peso(o.total)}</b></p>${isWalkin(o) ? '' : uploadsHtml(o) + (o.files.length ? `<p>Files to send on Facebook: ${o.files.map(esc).join(', ')}</p>` : '') + (!o.uploads.length && !o.files.length && !o.filesDeleted ? '<p>No files uploaded yet.</p>' : '') + (!upFiles(o).length && !o.filesDeleted && o.status === 'Pending' ? `<p class="note">${adm ? 'Files may arrive on your Facebook page' : 'You can also send files via our Facebook page'}. Order number <b>${esc(o.id)}</b>.${fbUrl() ? ` ${fbA('Open Facebook page ↗')}` : ''}</p>` : '')}${o.fbname ? `<p>${isWalkin(o) ? 'Customer' : 'Facebook name'}: ${esc(o.fbname)}</p>` : ''}${o.notes ? `<p>Notes: ${esc(o.notes)}</p>` : ''}${isWalkin(o) ? `<p class="note"><b>Walk-in order</b> taken at the counter. ${o.pay === 'gcash' ? 'Paid by GCash' + (o.ref ? ', ref ' + esc(o.ref) : '') : 'Cash'}.</p>` : `<p class="note">${o.pay === 'gcash' ? `GCash ref ${esc(o.ref)} → ${esc(db.settings.gcash)}` : 'Pay at the counter when you pick up.'}<br>Pickup: ${esc(db.settings.address)}, ${esc(db.settings.hours)}.</p>`}${!adm && o.uid === cur()?.id && o.status === 'Pending' ? `<p class="row"><button type="button" class="btn sm" data-act="addFiles" data-id="${esc(o.id)}">Add files</button><button type="button" class="btn danger sm" data-act="cancelOrder" data-id="${esc(o.id)}">Cancel this order</button></p>` : ''}${adm ? `<p><button type="button" class="btn ghost sm" data-act="printSlip" data-id="${esc(o.id)}">Print slip</button></p>` : ''}${!adm && o.uid === cur()?.id ? `<p><button type="button" class="btn sm" data-act="reorder" data-id="${esc(o.id)}">Order again</button></p>` : ''}${adm && o.status === 'Ready for pickup' ? `<p><button type="button" class="btn sm" data-act="notify" data-id="${esc(o.id)}">${o.notified ? 'Notify again' : 'Notify customer'}</button></p>` : ''}`); fillLinks($('#dlgB')); },
  notify: id => { const o = db.orders.find(x => x.id === id), name = (o.fbname || '').split(' ')[0], base = location.href.split('#')[0];
    const msg = `Hi${name ? ' ' + name : ''}! Your ${db.settings.name} order ${o.id} is ready for pickup.\n${paid(o) ? 'Payment received.' : o.pay === 'cop' ? 'Please pay ' + peso(o.total) + ' at pickup.' : 'Your GCash payment is still being verified.'}\nPickup: ${db.settings.address}\nHours: ${db.settings.hours}\nOrder status: ${base}#track/${o.id}`;
    ask('Notify ' + o.id, `<p>${o.fbname ? `Customer's Facebook name: <b>${esc(o.fbname)}</b>. ` : 'No Facebook name on this order. '}Copy the message, then reply in their Messenger thread on your Facebook page.</p><label>Message<textarea id="nmsg" rows="7">${esc(msg)}</textarea></label><div class="row" style="margin-top:10px"><button type="button" class="btn ghost sm" data-act="copyMsg">Copy message</button>${fbA('Open Facebook page ↗', 'btn ghost sm')}</div>${o.emailed && (!o.readyAt || Date.parse(o.emailed) >= Date.parse(o.readyAt)) ? `<p class="note">The customer was emailed automatically on ${esc(fmt(o.emailed))}.</p>` : ''}<p class="note">Facebook messages can't be sent automatically. Press "Mark as notified" once you have sent it.</p>`, 'Mark as notified', async () => { if (await patchOrder(o.id, {notified: nowIso()})) { toast(o.id + ' marked as notified'); views.admin(); } }); },
  copyMsg: () => { const t = $('#nmsg'); t.select(); (navigator.clipboard?.writeText(t.value) || Promise.reject()).then(() => toast('Message copied'), () => { document.execCommand('copy'); toast('Message copied'); }); },
  verify: id => setPay(id, 'Verified', 'Payment verified'),
  reject: id => setPay(id, 'Rejected', 'Payment rejected'),
  cash: id => setPay(id, 'Paid', 'Marked as paid'),
  complete: id => changeStatus(id, 'Completed'),
  printSlip: id => { const o = db.orders.find(x => x.id === id); if (o) printSlips([o]); },
  printSlips: () => { const L = filtered().filter(o => ['Pending', 'Printing'].includes(o.status));
    if (!L.length) return toast('No Pending or Printing orders match the current filters.', 'warn');
    sure('Print job slips?', `Print slips for <b>${L.length}</b> Pending/Printing order${L.length > 1 ? 's' : ''} matching the current filters?`, 'Print', () => printSlips(L)); },
  togglePause: () => { const p = db.settings.paused === true;
    sure(p ? 'Resume online orders?' : 'Pause online orders?', p ? 'Customers will be able to place orders again.' : 'Customers will see a notice and can\'t place new orders until you resume. Walk-in orders still work.', p ? 'Resume' : 'Pause', async () => { if (!await saveSettings({paused: !p})) return false; toast(p ? 'Online orders resumed' : 'Online orders paused'); views.admin(); }); },
  staleCancel: id => sure('Cancel ' + id + '?', 'No files or payment arrived for this order. Cancel it?', 'Cancel order', async () => {
    if (await patchOrder(id, {status: 'Cancelled', cancel_reason: STALE_REASON})) { toast(id + ' cancelled'); views.admin(); } }),
  staleAll: () => { const L = staleList(); if (!L.length) return;
    sure('Cancel ' + L.length + ' stale orders?', `${L.map(o => esc(o.id)).join(', ')} will be cancelled. This can't be undone.`, 'Cancel all', async () => {
      const r = await sb.from('orders').update({status: 'Cancelled', cancel_reason: STALE_REASON, updated_at: nowIso()}).in('id', L.map(o => o.id)).select('id');
      if (dbErr(r)) return false; await loadOrders(); toast(`${r.data?.length || 0} orders cancelled`); views.admin(); }); },
  receipt: id => { const o = db.orders.find(x => x.id === id); if (!o) return; const wait = o.payStatus === 'Awaiting verification';
    ask('GCash receipt · ' + o.id, `<p>Reference <b>${esc(o.ref) || '–'}</b> · <b>${peso(o.total)}</b> · to ${esc(db.settings.gcash)} · ${badge(o.payStatus)}</p>${upReceipts(o).map(u => `<p><img class="rimg" alt="GCash receipt for ${esc(o.id)}" data-path="${esc(u.path)}" data-b="receipts" hidden><br><a class="btn ghost sm" data-path="${esc(u.path)}" data-b="receipts" target="_blank" rel="noopener noreferrer">Open full size</a></p>`).join('')}<p class="note">Check that the amount, reference number and date match your GCash history before verifying.</p>`,
      wait ? 'Verify payment' : '', wait ? async () => { if (await patchOrder(o.id, {pay_status: 'Verified'})) { toast('Payment verified'); views.admin(); } } : null);
    fillLinks($('#dlgB')); },
  addFiles: id => { const o = db.orders.find(x => x.id === id), u = cur(); if (!o || !u || o.uid !== u.id) return;
    if (o.status !== 'Pending') return toast('Files can only be added while the order is Pending. Please message us on Facebook.', 'warn');
    const st = {ups: [], rcpt: null}, gc = o.pay === 'gcash';
    ask('Add files to ' + o.id, `<div class="stack" id="afx"><label>Print file(s) <small class="hint">Up to ${MAX_FILES} files, 25 MB each.</small><input type="file" name="up" multiple accept="${FILE_EXT.map(x => '.' + x).join(',')}"></label>${gc ? '<label>GCash receipt screenshot (optional)<input type="file" name="rcpt" accept="image/*"></label>' : ''}<ul class="errs err" id="afer"></ul><ul class="flist" id="afl"></ul><p class="note" id="upst" aria-live="polite" hidden></p></div>`, 'Upload', async () => {
      const list = [...st.ups.map(file => ({file, kind: 'file'})), ...(st.rcpt ? [{file: st.rcpt, kind: 'receipt'}] : [])];
      if (!list.length) { $('#afer').innerHTML = '<li>Choose at least one file.</li>'; return false; }
      const el = $('#upst'); el.hidden = false; const fail = await uploadAll(o.id, list, (n, t, name) => { el.textContent = `Uploading ${n} of ${t}: ${name}…`; });
      await loadOrders(); rerender();
      if (fail.length) { $('#afer').innerHTML = `<li>These didn't upload: ${fail.map(esc).join(', ')}. Please try again, or send them on Facebook.</li>`; st.ups = st.ups.filter(x => fail.includes(x.name)); st.rcpt = st.rcpt && fail.includes(st.rcpt.name) ? st.rcpt : null; show(); return false; }
      toast(list.length === 1 ? 'File uploaded' : list.length + ' files uploaded'); });
    const box = $('#afx'), show = () => { $('#afl').innerHTML = st.ups.map((x, i) => `<li><span>${esc(x.name)} <small>${kb(x.size)}</small></span><button type="button" class="btn ghost sm" data-ru="${i}">Remove</button></li>`).join('') + (st.rcpt ? `<li><span>Receipt: ${esc(st.rcpt.name)} <small>${kb(st.rcpt.size)}</small></span><button type="button" class="btn ghost sm" data-rr="1">Remove</button></li>` : ''); };
    box.onchange = e => { const inp = e.target, er = []; if (inp.type !== 'file') return;
      [...inp.files].forEach(x => { const m = inp.name === 'rcpt' ? checkFile(x, 'receipt') : checkFile(x, 'file') || (st.ups.length >= MAX_FILES ? `You can add up to ${MAX_FILES} files at a time.` : ''); if (m) er.push(m); else if (inp.name === 'rcpt') st.rcpt = x; else st.ups.push(x); });
      inp.value = ''; $('#afer').innerHTML = er.map(x => `<li>${esc(x)}</li>`).join(''); show(); };
    box.onclick = e => { const r = e.target.closest('[data-ru]'); if (r) { st.ups.splice(+r.dataset.ru, 1); show(); } if (e.target.closest('[data-rr]')) { st.rcpt = null; show(); } }; }
};
const STALE_REASON = 'No files or payment received';
/* status change with the GCash rule: unverified GCash orders stay Pending (the database enforces this too) */
const changeStatus = (id, nv) => { const o = db.orders.find(x => x.id === id); if (!o || o.status === nv) return;
  if (gcashBlocked(o, nv)) return ask('Verify the GCash payment first', `<p>${esc(o.id)} is paid by GCash (ref <b>${esc(o.ref) || '–'}</b>, ${peso(o.total)}) and the payment is <b>${esc(o.payStatus)}</b>.</p><p>Check your GCash history${upReceipts(o).length ? ' and the receipt photo' : ''}, verify the payment, then start printing. This prevents printing orders that were never paid.</p>`, 'Go to Payments', () => { views.admin('payments'); });
  return sure('Change order status?', `Change ${esc(id)} from <b>${esc(o.status)}</b> to <b>${esc(nv)}</b>?`, 'Change status', async () => { const fields = {status: nv}; if (nv === 'Completed' && o.pay === 'cop') fields.pay_status = 'Paid'; if (await patchOrder(id, fields)) { toast(`${id}: ${nv}`); views.admin(); if (nv === 'Ready for pickup') setTimeout(() => acts.notify(id), 80); } }); };
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) acts[b.dataset.act]?.(b.dataset.id, b); if (e.target.id === 'burger') { const l = $('#links').classList.toggle('open'); e.target.setAttribute('aria-expanded', l); } else if (e.target.closest('#links')) $('#links').classList.remove('open'); });
document.addEventListener('change', e => { if (e.target.dataset.f) { F[e.target.dataset.f] = e.target.value; return views.admin(); } const id = e.target.dataset.status; if (!id) return; const o = db.orders.find(x => x.id === id); const nv = e.target.value; e.target.value = o.status; return changeStatus(id, nv); });

/* ---------- router ---------- */
function route() { const [p, a] = (location.hash.slice(1) || 'home').split('/'); nav(); document.body.classList.toggle('wide', p === 'admin'); document.querySelectorAll('#links a').forEach(l => l.classList.toggle('on', l.getAttribute('href') === '#' + p)); (views[p] || views.home)(a); window.scrollTo({top: 0, behavior: 'instant'}); app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter'); }
addEventListener('hashchange', route);
/* DEV: only the home hero differs in markup between themes; other pages restyle through CSS alone */
addEventListener('themechange', () => { if (booted && ['', 'home'].includes(location.hash.slice(1).split('/')[0])) route(); });
addEventListener('unhandledrejection', e => { console.error(e.reason); toast('Something went wrong. Please try again.', 'bad'); });
sb?.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') { recovery = true; if (booted) goTo('#reset'); } if (ev === 'SIGNED_OUT' && db.me) { db.me = null; db.orders = []; db.users = []; nav(); toast('You were logged out. Please log in again.', 'warn'); goTo('#login'); } });
(async function boot() {
  if (!sb) { app.innerHTML = '<div class="wrap sec"><p class="err">The Supabase library could not load. Check your internet connection and refresh the page.</p></div>'; return; }
  app.innerHTML = '<p class="empty">Loading…</p>';
  try { await loadAll(); } catch (err) { console.error(err); app.innerHTML = `<div class="wrap sec"><p class="err">We could not connect to the shop database. Please refresh the page.</p><p class="note"><b>Details for the shop owner:</b> ${esc(err?.message || err?.code || String(err))}${err?.hint ? '<br>' + esc(err.hint) : ''}</p></div>`; return; }
  const base = location.href.split('#')[0];
  if (linkErr) { recovery = false; history.replaceState(null, '', base + '#forgot'); route(); toast('That reset link has expired or was already used. Please request a new one.', 'warn'); }
  else { if (recovery) history.replaceState(null, '', base + '#reset'); route(); }
  booted = true;
})();
/* keep order lists fresh: refresh every minute while the page is idle */
setInterval(async () => { if (!db.me || document.hidden || document.querySelector('dialog[open]') || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return; await loadOrders(); rerender(); }, 60000);
setInterval(openBadge, 60000);
setInterval(() => { const c = $('#clock'); if (c) c.textContent = nowStr(); }, 30000);