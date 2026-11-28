/* Printique – frontend prototype. All data lives in localStorage (demo only). */
const KEY = 'printique_demo_v6';
let db = JSON.parse(localStorage.getItem(KEY) || 'null') || structuredClone(SEED);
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
db.orders.forEach(o => { if (o.date && !o.date.includes('T')) { const sd = SEED.orders.find(x => x.id === o.id); if (sd && sd.date.startsWith(o.date)) o.date = sd.date; } });
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
if (!db.m9) { const k = db.services.findIndex(x => x.id === 5); if (k >= 0 && !db.services[k].subLabel) db.services[k] = structuredClone(SEED.services[4]); db.m9 = 1; save(); }
if (!db.m11) { if (/\(edit in Admin/.test(db.settings.address)) db.settings.address = 'Baliuag, Bulacan'; db.m11 = 1; save(); }
if (!db.m12) { if (!db.settings.fbUrl) db.settings.fbUrl = SEED.settings.fbUrl; db.m12 = 1; save(); }
if (!db.m13) { if (!db.settings.editFee) db.settings.editFee = SEED.settings.editFee; db.m13 = 1; save(); }
if (!db.m10) { db.services.forEach(x => { if (x.askCopies === undefined) x.askCopies = x.id <= 3; }); db.m10 = 1; save(); }
const p5 = db.services.find(x => x.id === 5); if (!db.m8) { if (p5 && !p5.choices) p5.choices = structuredClone(SEED.services[4].choices); db.m8 = 1; save(); }
if (!db.m7) { [5, 6].forEach(id => { const n = SEED.services.find(x => x.id === id), i = db.services.findIndex(x => x.id === id); if (i >= 0) db.services[i] = structuredClone(n); });
  db.services.forEach(x => { if (!x.groupLabel) x.groupLabel = x.id <= 3 ? 'Color' : 'Type'; }); db.m7 = 1; save(); }
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const peso = n => '₱' + Number(n).toLocaleString('en-PH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const itemsOf = o => o.items || [{sid: o.sid, group: o.group || '', sub: o.sub || '', opt: o.opt, item: o.item, addons: o.addons || [], qty: o.qty, copies: o.copies || 1, total: o.total}];
const sName = it => svcOf(it.sid)?.name || 'Removed service';
const itemLine = it => `<b>${esc(sName(it))}</b> · ${esc(it.item)}${it.addons?.length ? ' + ' + it.addons.map(esc).join(', ') : ''}<br>Qty ${it.qty}${it.copies > 1 ? ' × ' + it.copies + ' copies' : ''} · <b>${peso(it.total)}</b>`;
const svcNames = o => { const n = [...new Set(itemsOf(o).map(sName))]; return n[0] + (n.length > 1 ? ` +${n.length - 1} more` : ''); };
const fbUrl = () => /^https?:\/\//i.test(db.settings.fbUrl || '') ? db.settings.fbUrl : '';
const fbA = (t, cls = '') => fbUrl() ? `<a ${cls ? `class="${cls}" ` : ''}href="${esc(fbUrl())}" target="_blank" rel="noopener noreferrer">${t}</a>` : t.replace(/ ↗$/, '');
const cur = () => db.users.find(u => u.id === db.session);
const svcOf = id => db.services.find(s => s.id === +id);
const paid = o => o.payStatus === 'Verified' || o.payStatus === 'Paid';
const counts = o => paid(o) && o.status !== 'Cancelled';
const needsRefund = o => o.status === 'Cancelled' && !o.refunded && o.pay === 'gcash' && o.payStatus !== 'Rejected';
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
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS.doc}</svg>`;
const badge = t => `<span class="badge ${/Verified|Paid|Completed|Ready/.test(t) ? 'b-ok' : /Cancel|Reject/.test(t) ? 'b-bad' : /Await|Pending|Pay at/.test(t) ? 'b-warn' : ''}">${esc(t)}</span>`;

function toast(msg, type = '') {
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 3500);
}
function ask(title, html, ok, cb) {
  const d = $('#dlg'), f = $('#dlgForm');
  $('#dlgT').textContent = title; $('#dlgB').innerHTML = html;
  $('#dlgOk').textContent = ok || ''; $('#dlgOk').hidden = !cb; $('#dlgCancel').textContent = cb ? 'Cancel' : 'Close';
  f.onsubmit = e => { e.preventDefault(); if (!cb || cb(new FormData(f)) !== false) d.close(); };
  $('#dlgCancel').onclick = () => d.close(); if (!d.open) d.showModal();
}
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function shopState() {
  const h = db.settings.hours || '', dm = h.match(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s*(?:[–—-]|to)\s*(mon|tue|wed|thu|fri|sat|sun)/i),
    tm = h.match(/(\d{1,2})(?::(\d{2}))?\s*([ap]m)\s*(?:[–—-]|to)\s*(\d{1,2})(?::(\d{2}))?\s*([ap]m)/i);
  if (!tm) return null;
  const mins = (hh, mm, ap) => (+hh % 12 + (/p/i.test(ap) ? 12 : 0)) * 60 + (+mm || 0), a = mins(tm[1], tm[2], tm[3]), b = mins(tm[4], tm[5], tm[6]);
  let days = [0, 1, 2, 3, 4, 5, 6];
  if (dm) { days = []; const e = DAYS.indexOf(dm[2].toLowerCase()); for (let d = DAYS.indexOf(dm[1].toLowerCase()); ; d = (d + 1) % 7) { days.push(d); if (d === e) break; } }
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: 'Asia/Manila', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false}).formatToParts(new Date()).map(x => [x.type, x.value]));
  const day = DAYS.indexOf(p.weekday.slice(0, 3).toLowerCase()), now = (+p.hour % 24) * 60 + +p.minute, t = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m >= 720 ? 'PM' : 'AM'}`;
  if (days.includes(day) && now >= a && now < b) return {open: true, text: `Open now · closes ${t(b)}`};
  for (let k = 0; k <= 7; k++) { const d = (day + k) % 7; if (days.includes(d) && (k > 0 || now < a)) return {open: false, text: `Closed · opens ${k === 0 ? 'today' : k === 1 ? 'tomorrow' : DAYN[d]} ${t(a)}`}; }
  return {open: false, text: 'Closed'};
}
function openBadge() { const el = $('#openb'), o = shopState(); if (!el) return; el.hidden = !o; if (o) { el.textContent = o.text; el.className = 'badge ob ' + (o.open ? 'b-ok' : 'b-bad'); } }
function nav() {
  const u = cur(), home = u && (u.role === 'admin' ? 'admin' : 'dashboard');
  $('#links').innerHTML = '<a href="#home">Home</a><a href="#services">Services</a><a href="#track">Track order</a><a href="#faq">FAQ</a>' + (u
    ? `<a href="#order">Order</a><a href="#${home}">${u.role === 'admin' ? 'Admin' : 'My account'}</a><button class="btn ghost sm" data-act="logout">Log out</button>`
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
  return `<table class="ptab"><thead><tr><th>${esc(s.subLabel || 'Size')}</th>${labs.map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>${subs.map(sb => `<tr><th>${esc(sb || 'Standard')}</th>${labs.map(l => { const v = findV(s, g, l, sb); return `<td>${v ? pp(v.price) : '–'}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`; };
const plist = s => `<div class="plist">${gs(s).map(g => `<div>${g ? `<b>${esc(g)}</b>` : ''}${pgroup(s, g)}</div>`).join('')}${(s.addons || []).length ? `<small>Add-ons: ${s.addons.map(a => `${esc(a.label)} +${peso(a.price)}`).join(', ')}</small>` : ''}${(s.choices || []).map(c => `<small>${esc(c.label)}: ${c.values.map(esc).join(', ')}</small>`).join('<br>')}</div>`;
const FILE_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'ppt', 'pptx', 'pub', 'txt', 'rtf', 'odt', 'ods', 'odp', 'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'tif', 'tiff', 'heic'];
const FEE = 'A fee applies for editing and formatting files that are not ready to print.';

/* ---------- views ---------- */
const views = {};
views.home = () => {
  const s = db.settings, seen = new Set(), list = db.services.filter(x => x.active).filter(x => { const k = x.name.split(':')[0]; return !seen.has(k) && seen.add(k); }).slice(0, 4);
  app.innerHTML = `<div class="wrap hero2"><div><p class="eyebrow">Your Online Printing Partner · Pickup only</p><h1 class="reg" data-t="Print it right.">Print it right.</h1>
  <p class="lead">Print it. Love it. Share it!</p>
  <div class="row"><a class="btn" href="#order">Start an order</a><a class="btn ghost" href="#services">See prices</a><a class="btn ghost" href="#track">Track an order</a></div></div>
  <div class="sheet" aria-hidden="true"><div class="ticket"><div class="cmyk"><i></i><i></i><i></i><i></i></div><small>ORDER SUMMARY</small><b>Docs printing: text only</b>
  <ul><li>A4 · Black &amp; white<span>₱3.00/page</span></li><li>10 pages × 1 copy<span></span></li><li>Pickup · Cash or GCash<span></span></li></ul><div class="tot"><span>Total</span><b>₱30.00</b></div></div></div></div>
  <div class="wrap"><div class="card facts"><span><b>Pickup only</b>${esc(s.address)}</span><span><b>Open</b>${esc(s.hours)}</span><span><b>Contact</b>${esc(s.email)}</span><span><b>Pay with</b>GCash or cash on pickup</span></div></div>
  <div class="wrap"><section class="sec"><div class="row between"><h2>Popular services</h2><a class="more" href="#services">View all services →</a></div><div class="grid four">${list.map(x => svcCard(x)).join('')}</div></section></div>
  <section class="band"><div class="wrap"><h2>How an order works</h2><ol class="steps"><li><h3>Order</h3>Pick your service, then send your files on our Facebook page.</li><li><h3>Customize</h3>Pick your size, color and quantity.</li><li><h3>Pay</h3>Send GCash or choose cash on pickup.</li><li><h3>Pick up</h3>Collect it when the status says Ready.</li></ol></div></section>
  <div class="wrap"><div class="card cta"><div><h2>Ready to print?</h2><p>Create an account, place your order, send your file on our Facebook page, and we'll have it ready for pickup.</p></div><a class="btn" href="#login/new">Create an account</a></div></div>`;
};
const svcCard = (s, full) => `<article class="card svc">${ic(s.icon)}<h3>${esc(s.name)}</h3><p>${esc(s.desc)}</p>${full ? plist(s) : `<div class="price">From ${peso(minP(s))}<small> per ${esc(unitOf(s))}</small></div>`}<small>Ready in: ${esc(s.eta)}</small>
<div class="row"><a class="btn sm" href="#order/${s.id}">Order this</a></div></article>`;
views.services = () => {
  const list = db.services.filter(s => s.active);
  app.innerHTML = `<div class="wrap sec"><h2>Printing services</h2><p>Pick a service, choose your options in the order form, and the total updates instantly.</p>
  ${list.length ? `<div class="grid wide">${list.map(s => svcCard(s, 1)).join('')}</div><p class="note" style="margin-top:20px"><b>Note:</b> ${FEE}</p>` : '<p class="empty">No services are available right now.</p>'}</div>`;
};
const kindOf = v => /^\S+@\S+\.\S+$/.test(v) ? 'email' : /^(09\d{9}|\+639\d{9})$/.test(v.replace(/[\s-]/g, '')) ? 'phone' : '';
const nphone = v => { v = String(v || '').replace(/[\s-]/g, ''); return v.startsWith('+63') ? '0' + v.slice(3) : v; };
const findUser = id => db.users.find(u => (u.email && u.email === id.toLowerCase()) || (u.phone && nphone(u.phone) === nphone(id)));
views.login = mode => {
  const reg = mode === 'new';
  app.innerHTML = `<div class="card auth stack"><h2>${reg ? 'Create your account' : 'Log in'}</h2>
  <form id="af" class="stack" novalidate>${reg ? '<label>Full name<input name="name" autocomplete="name"></label>' : ''}
  <label>Email or mobile number<input name="id" autocomplete="username" placeholder="name@gmail.com or 09XXXXXXXXX"></label>
  <label>Password<input name="pw" type="password" autocomplete="${reg ? 'new' : 'current'}-password"></label>
  <ul class="errs err" id="errs"></ul><button class="btn">${reg ? 'Create account' : 'Log in'}</button></form>
  <a href="#login${reg ? '' : '/new'}">${reg ? 'Already registered? Log in' : 'New here? Create an account'}</a></div>`;
  $('#af').onsubmit = e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), id = f.id.trim(), k = kindOf(id), er = [];
    if (!k) er.push('Enter a valid email (name@gmail.com) or mobile number (09XXXXXXXXX).');
    if (reg) {
      if (!f.name.trim()) er.push('Enter your full name.');
      if (f.pw.length < 6) er.push('Password needs at least 6 characters.');
      if (k && findUser(id)) er.push(`That ${k === 'email' ? 'email' : 'mobile number'} is already registered.`);
    } else if (k) { const u = findUser(id); if (!u || u.pw !== f.pw) er.push('Email/mobile number or password is incorrect.'); else if (u.disabled) er.push('This account is disabled. Please contact the shop.'); }
    $('#errs').innerHTML = er.map(x => `<li>${x}</li>`).join(''); if (er.length) return;
    if (!reg) return enterAs(findUser(id));
    startVerify({name: f.name, pw: f.pw, kind: k, id});
  };
};
const nextId = () => Math.max(1000, ...db.orders.map(o => +o.id.slice(3))) + 1;
const fbPrompt = id => `<p><b>Last step:</b> send your file(s) to our Facebook page and include your order number <b>${esc(id)}</b>.</p>${fbUrl() ? `<p><a class="btn" href="${esc(fbUrl())}" target="_blank" rel="noopener noreferrer">Go to Facebook page ↗</a></p>` : '<p class="note">Facebook link not set yet. Contact the shop.</p>'}<p class="note">We start printing once your files arrive.</p>`;
views.order = sid => {
  const u = cur();
  if (!u) { toast('Log in to place an order', 'warn'); return location.hash = '#login'; }
  if (u.role === 'admin') { toast('Admins manage orders from the admin page', 'warn'); return location.hash = '#admin'; }
  const S = db.services.filter(s => s.active && vars(s).length);
  if (!S.length) { app.innerHTML = '<p class="empty">No services are available right now.</p>'; return; }
  app.innerHTML = `<div class="wrap two"><form id="of" class="card stack" novalidate><h2>New order</h2>${closedNote()}<h3 class="stp" data-n="1">Add items to your order</h3>
  <label>Service<select name="sid">${S.map(s => `<option value="${s.id}" ${s.id == sid ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
  <label id="gl"><span id="gln">Type</span><select name="group"></select></label>
  <label id="sl"><span id="sln">Size</span><select name="sub"></select></label><label>Option<select name="opt"></select></label><div id="ch" class="stack"></div>
  <fieldset id="ao" class="stack" style="border:1px solid var(--line);border-radius:10px" hidden></fieldset>
  <div class="cols" id="qc"><label><span id="ql"></span><input type="number" name="qty" min="1" max="500" value="1"></label><label id="cl">Copies<input type="number" name="copies" min="1" max="500" value="1"></label></div>
  <div class="row"><button type="button" class="btn ghost" id="addI">+ Add to order</button><small id="cur"></small></div><ul class="errs err" id="errs1"></ul><ul class="flist cart" id="cart"></ul>
  <h3 class="stp" data-n="2">Send your files</h3>
  <div class="note stack"><p style="margin:0">Files are not uploaded on this website. After you place your order, send your file(s) to our Facebook page and include your order number.</p>${fbUrl() ? `<a class="btn sm" style="justify-self:start" href="${esc(fbUrl())}" target="_blank" rel="noopener noreferrer">Open our Facebook page ↗</a>` : ''}</div>
  <label class="row"><input type="checkbox" name="fbsend" style="width:auto">I will send my file(s) to the Facebook page after placing this order</label>
  <label>File name(s) you will send (optional)<input name="fnames" maxlength="200" placeholder="e.g. thesis-draft.pdf, cover.docx"></label>
  <h3 class="stp" data-n="3">Instructions</h3>
  <label>Special instructions<textarea name="notes" rows="3" maxlength="300" placeholder="Size details, cropping, stapling…"></textarea></label>
  <label>Your Facebook name (optional)<input name="fbname" maxlength="80" placeholder="So we can find you when your order is ready"></label>
  <h3 class="stp" data-n="4">Payment</h3><div class="opts" role="radiogroup" aria-label="Payment"><label><input type="radio" name="pay" value="gcash" checked>GCash</label><label><input type="radio" name="pay" value="cop">Cash on pickup</label></div>
  <div id="gc" class="note">Send the total to GCash <b>${esc(db.settings.gcash)}</b>, then enter the reference number.<label>GCash reference no.<input name="ref" inputmode="numeric" maxlength="13" placeholder="10–13 digits"></label></div>
  <p class="note">${FEE}</p><ul class="errs err" id="errs"></ul><button class="btn">Review order</button></form>
  <aside class="card sum"><h3>Order summary</h3><dl id="sm"></dl><div class="total"><span>Total</span><span id="tt"></span></div><small>Pickup only. ${esc(db.settings.address)}</small></aside></div>`;
  const f = $('#of'), read = () => { const fd = new FormData(f); return {...Object.fromEntries(fd), addons: fd.getAll('addons')}; }, cs = () => svcOf(f.sid.value);
  const fillO = () => { f.opt.innerHTML = vars(cs()).filter(v => (v.group || '') === f.group.value && (v.sub || '') === f.sub.value).map(v => `<option value="${esc(v.label)}">${esc(v.label)} – ${peso(v.price)}</option>`).join(''); };
  const fillSub = () => { const s = cs(), l = [...new Set(vars(s).filter(v => (v.group || '') === f.group.value).map(v => v.sub || ''))];
    f.sub.innerHTML = l.map(x => `<option value="${esc(x)}">${esc(x || 'Standard')}</option>`).join(''); $('#sl').hidden = !l.some(Boolean); $('#sln').textContent = s.subLabel || 'Size'; fillO(); };
  const fillS = () => { const s = cs(), g = gs(s), n = unitOf(s);
    f.group.innerHTML = g.map(x => `<option value="${esc(x)}">${esc(x || 'Standard')}</option>`).join(''); $('#gl').hidden = !g.some(Boolean); $('#gln').textContent = s.groupLabel || 'Type';
    $('#ao').hidden = !(s.addons || []).length;
    $('#ao').innerHTML = `<legend>Add-ons (per ${esc(n)})</legend>` + (s.addons || []).map(a => `<label class="row"><input type="checkbox" name="addons" value="${esc(a.label)}" style="width:auto">${esc(a.label)} +${peso(a.price)}</label>`).join('');
    $('#ql').textContent = s.askCopies ? `Number of ${n}s per copy` : `Number of ${n}s`; $('#cl').hidden = !s.askCopies; $('#qc').style.gridTemplateColumns = s.askCopies ? '' : '1fr'; if (!s.askCopies) f.copies.value = 1; $('#ch').innerHTML = (s.choices || []).map((c, i) => `<label>${esc(c.label)}<select name="ch${i}">${c.values.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>`).join(''); fillSub(); };
  let cart = []; const cartTotal = () => Math.round(cart.reduce((a, it) => a + it.total, 0) * 100) / 100;
  const upd = () => { const d = read(), s = cs(), v = findV(s, d.group, d.opt, d.sub); $('#gc').hidden = d.pay !== 'gcash';
    $('#cart').innerHTML = cart.map((it, i) => `<li><span>${itemLine(it)}</span><button type="button" class="btn ghost sm" data-rm="${i}" aria-label="Remove item ${i + 1}">Remove</button></li>`).join('');
    $('#cur').textContent = v ? `This item: ${peso(calc(d))} (${peso((+v.price) + addOn(s, d.addons))}/${unitOf(s)})` : '';
    $('#sm').innerHTML = (cart.length ? cart.map(it => `<dt>${esc(sName(it))}<br><small>${esc(it.item)} · Qty ${it.qty}${it.copies > 1 ? ' × ' + it.copies : ''}</small></dt><dd>${peso(it.total)}</dd>`).join('') : '<dt>No items added yet</dt><dd></dd>') + `<dt>Payment</dt><dd>${d.pay === 'gcash' ? 'GCash' : 'Cash on pickup'}</dd>`;
    $('#tt').textContent = peso(cartTotal()); };
  const mkItem = () => { const d = read(), s = cs(), er = [];
    if (!findV(s, d.group, d.opt, d.sub)) er.push('Choose an option.');
    if (!(d.qty >= 1 && d.qty <= 500 && Number.isInteger(+d.qty))) er.push('Quantity must be a whole number from 1 to 500.');
    if (!(d.copies >= 1 && d.copies <= 500 && Number.isInteger(+d.copies))) er.push('Copies must be a whole number from 1 to 500.');
    return er.length ? {er} : {it: {sid: +d.sid, group: d.group, sub: d.sub || '', opt: d.opt, item: itemOf(s, d), addons: d.addons, qty: +d.qty, copies: +d.copies, total: calc(d)}}; };
  const addItem = () => { const r = mkItem(); $('#errs1').innerHTML = (r.er || []).map(x => `<li>${esc(x)}</li>`).join(''); if (r.er) return;
    cart.push(r.it); f.qty.value = 1; if (cs().askCopies) f.copies.value = 1; f.querySelectorAll('[name=addons]').forEach(c => c.checked = false); upd(); toast('Item added. Add another or continue below.'); };

  f.onchange = e => {
    if (e.target.name === 'sid') fillS(); else if (e.target.name === 'group') fillSub(); else if (e.target.name === 'sub') fillO(); upd(); }; f.oninput = upd; f.onclick = e => { if (e.target.id === 'addI') addItem(); const b = e.target.closest('[data-rm]'); if (b) { cart.splice(+b.dataset.rm, 1); upd(); } }; fillS(); upd();
  f.onsubmit = e => {
    e.preventDefault(); const d = read(), er = [], files = (d.fnames || '').split(',').map(x => x.trim()).filter(Boolean); let items = cart.slice();
    if (!items.length) { const r = mkItem(); if (r.er) er.push(...r.er); else items = [r.it]; }
    if (items.some(it => svcOf(it.sid)?.needsFile !== false) && !d.fbsend) er.push('Tick the box to confirm you will send your files on our Facebook page.');
    if (d.pay === 'gcash' && !/^\d{10,13}$/.test(d.ref.trim())) er.push('Enter the 10–13 digit GCash reference number.'); else if (d.pay === 'gcash' && db.orders.some(x => x.ref && x.ref === d.ref.trim())) er.push('That GCash reference number was already used on another order. Please check the number or message the shop.');
    $('#errs').innerHTML = er.map(x => `<li>${esc(x)}</li>`).join(''); if (er.length) return;
    const total = Math.round(items.reduce((a, it) => a + it.total, 0) * 100) / 100;
    ask('Review your order', `<dl class="review">${items.map(it => `<dt>${esc(sName(it))}: ${esc(it.item)}${it.addons.length ? ' + ' + it.addons.map(esc).join(', ') : ''} · Qty ${it.qty}${it.copies > 1 ? ' × ' + it.copies + ' copies' : ''}</dt><dd>${peso(it.total)}</dd>`).join('')}<dt>Files</dt><dd class="wrap">Sent via Facebook${files.length ? ': ' + files.map(esc).join(', ') : ''}</dd><dt>Payment</dt><dd>${d.pay === 'gcash' ? 'GCash (ref ' + esc(d.ref) + ')' : 'Cash on pickup'}</dd><dt><b>Total</b></dt><dd><b>${peso(total)}</b></dd></dl><p class="note">Your order number will be <b>PQ-${nextId()}</b>. After confirming, send your file(s) to our Facebook page and include this number. We start printing once we receive them. ${FEE}</p>`, 'Confirm order', () => {
      const n = nextId();
      db.orders.push({id: 'PQ-' + n, uid: u.id, sid: items[0].sid, items, files, filesVia: 'facebook', fbname: (d.fbname || '').trim(), notes: d.notes.trim(), pay: d.pay, ref: d.pay === 'gcash' ? d.ref.trim() : '', payStatus: d.pay === 'gcash' ? 'Awaiting verification' : 'Pay at pickup', status: 'Pending', total, date: localNow()});
      save(); toast('Order PQ-' + n + ' placed'); location.hash = '#dashboard';
      setTimeout(() => ask('Order PQ-' + n + ' placed', fbPrompt('PQ-' + n)), 80);
    });
  };
};
const normId = n => { const t = String(n || '').trim().toUpperCase(), m = t.match(/^(?:PQ)?[-\s]?(\d{4,})$/); return m ? 'PQ-' + m[1] : t; };
let trackV = '';
const closedNote = () => { const o = shopState(); return o && !o.open ? `<p class="note"><b>We're closed right now.</b> You can still place your order and we'll process it when we open. ${esc(o.text.replace(/^Closed · o/, 'O'))}.</p>` : ''; };
const canTrack = (o, v) => { const u = cur(); if (u && (u.role === 'admin' || u.id === o.uid)) return true;
  const w = db.users.find(x => x.id === o.uid); v = String(v || '').trim(); if (!w || !v) return false;
  if (/^\d{4}$/.test(v)) return !!w.phone && nphone(w.phone).endsWith(v);
  if (kindOf(v) === 'email') return !!w.email && w.email === v.toLowerCase();
  if (kindOf(v) === 'phone') return !!w.phone && nphone(w.phone) === nphone(v);
  return false; };
views.track = id => {
  const q = normId(id);
  app.innerHTML = `<div class="wrap auth"><h2>Track your order</h2><p>Enter your order number (for example PQ-1004) and the mobile number (last 4 digits) or email used on the order. No account needed.</p><form id="tf" class="card stack"><label>Order number<input name="n" value="${esc(q)}" placeholder="PQ-1004" autocomplete="off" required></label><label>Mobile number (last 4 digits) or email${cur() ? ' (optional while logged in)' : ''}<input name="v" value="${esc(trackV)}" placeholder="e.g. 4567 or name@gmail.com" autocomplete="off"></label><button class="btn">Check status</button></form><div id="tr" style="margin-top:20px" aria-live="polite"></div></div>`;
  const show = n => { const o0 = db.orders.find(x => x.id === n), o = o0 && canTrack(o0, trackV) ? o0 : null, box = $('#tr');
    if (!o) return box.innerHTML = `<p class="err">We couldn't find an order matching those details. Check the order number and the mobile number or email, then try again.</p>`;
    const i = STATUS.indexOf(o.status);
    box.innerHTML = `<div class="card stack"><div class="row between"><h3 style="margin:0">${esc(o.id)}</h3>${badge(o.status)}</div>${o.status === 'Cancelled' ? '' : `<div><div class="track" aria-hidden="true">${STATUS.slice(0, 4).map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div><div class="tlabels"><span>Pending</span><span>Printing</span><span>Ready</span><span>Done</span></div></div>`}
${o.status === 'Ready for pickup' ? `<p class="ready"><b>Your order is ready for pickup.</b><br>${esc(db.settings.address)}<br>${esc(db.settings.hours)}${paid(o) ? '' : o.pay === 'cop' ? `<br>Please bring ${peso(o.total)}.` : ''}</p>` : ''}
${o.status === 'Pending' && o.filesVia === 'facebook' ? `<p class="note">Have you sent your files? Message them to our Facebook page with order number <b>${esc(o.id)}</b>. ${fbA('Open Facebook page ↗')}</p>` : ''}
${itemsOf(o).map(it => `<p style="margin:0">${itemLine(it)}</p>`).join('')}<p style="margin:0"><b>Total ${peso(o.total)}</b> · ${badge(o.payStatus)}</p><small>Placed ${fmt(o.date)}${o.updated ? ' · Last update ' + fmt(o.updated) : ''}</small></div>`; };
  $('#tf').onsubmit = e => { e.preventDefault(); trackV = e.target.v.value.trim(); const n = normId(e.target.n.value); if (location.hash === '#track/' + n) show(n); else location.hash = '#track/' + n; };
  if (q) show(q);
};
views.faq = () => {
  const act = db.services.filter(x => x.active), st = db.settings, Q = [
    ['Which file types can I send?', `<p>We accept ${FILE_EXT.map(e => e.toUpperCase()).join(', ')}. PDF is the safest choice because the layout stays exactly as you made it.</p>`],
    ['How do I send my files?', `<p>Files are not uploaded on this website. Place your order, then send your file(s) to our Facebook page and include your order number. ${fbA('Open our Facebook page ↗')}</p>`],
    ['How long does an order take?', `<p>These are our usual times. We start once your files arrive on Facebook.</p><ul>${act.map(x => `<li>${esc(x.name)}: ${esc(x.eta)}</li>`).join('')}</ul>`],
    ['Is there a fee for editing my file?', `<p>${esc(FEE)} ${esc(st.editFee || '')}</p>`],
    ['Can I order different things at once?', '<p>Yes. On the order page, add each item to your order, for example documents and stickers, then place one order for all of them.</p>'],
    ['How do I pay?', `<p>Send the total by GCash to ${esc(st.gcash)} and enter the reference number, or choose cash on pickup.</p>`],
    ['Where and when do I pick up?', `<p>${esc(st.address)}<br>${esc(st.hours)}. Pickup only.</p>`],
    ['Can I cancel my order?', '<p>Yes, while your order is still <b>Pending</b>. Log in, go to My account, and press Cancel next to the order. Once we start printing, it can no longer be cancelled online, so please message us on Facebook.</p>'],
    ['How do I check my order?', '<p>Use <a href="#track">Track order</a> and enter your order number with the last 4 digits of your mobile number (or your email). No account needed. We will also message you on Facebook when it is ready.</p>']];
  app.innerHTML = `<div class="wrap sec"><h2>Frequently asked questions</h2><div class="faq-list">${Q.map(([q, a]) => `<details class="card faq"><summary>${q}</summary><div class="ans">${a}</div></details>`).join('')}</div></div>`;
};
const ordersTable = (list, admin) => list.length ? `<div class="scroll"><table><thead><tr><th>Order</th><th>Date &amp; time</th>${admin ? '<th>Customer</th>' : ''}<th>Service</th><th>Total</th><th>Payment</th><th>Status</th><th></th></tr></thead><tbody>${list.slice().reverse().map(o => `<tr><td>${o.id}</td><td class="w">${fmt(o.date)}</td>${admin ? `<td class="w">${esc(db.users.find(u => u.id === o.uid)?.name || 'Deleted account')}</td>` : ''}<td class="w">${esc(svcNames(o))}</td><td>${peso(o.total)}</td><td>${badge(o.payStatus)}</td>
<td>${admin ? `<select data-status="${o.id}" aria-label="Status">${STATUS.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select>${o.cancelledBy === 'customer' ? '<br><small class="err">Cancelled by customer</small>' : ''}${needsRefund(o) ? `<br><span class="badge b-warn">${paid(o) ? 'Refund needed' : 'Check GCash payment'}</span>` : o.refunded ? '<br><span class="badge b-ok">Refunded</span>' : ''}` : badge(o.status)}</td><td class="row"><button class="btn ghost sm" data-act="order" data-id="${o.id}">Details</button>${!admin && o.status === 'Pending' ? `<button class="btn ghost sm" data-act="cancelOrder" data-id="${o.id}">Cancel</button>` : ''}${admin && o.status === 'Ready for pickup' ? `<button class="btn sm" data-act="notify" data-id="${o.id}">${o.notified ? 'Notify again' : 'Notify'}</button>` : ''}${admin && needsRefund(o) ? `<button class="btn sm" data-act="refund" data-id="${o.id}">Mark refunded</button>` : ''}${admin ? `<button class="btn ghost sm" data-act="delOrder" data-id="${o.id}">Delete</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">No orders yet.</p>';
views.dashboard = () => {
  const u = cur(); if (!u || u.role === 'admin') { location.hash = u ? '#admin' : '#login'; return; }
  const mine = db.orders.filter(o => o.uid === u.id);
  app.innerHTML = `<div class="wrap sec"><div class="row between"><h2>Hello, ${esc(u.name.split(' ')[0])}</h2><a class="btn" href="#order">New order</a></div>
  <div class="stats"><div class="card stat"><b>${mine.length}</b><span>Total orders</span></div><div class="card stat"><b>${mine.filter(o => !['Completed', 'Cancelled'].includes(o.status)).length}</b><span>In progress</span></div><div class="card stat"><b>${peso(mine.filter(counts).reduce((a, o) => a + o.total, 0))}</b><span>Paid so far</span></div></div>
  ${mine.filter(o => o.status === 'Ready for pickup').map(o => `<p class="ready"><b>${o.id} is ready for pickup!</b> ${esc(db.settings.address)} · ${esc(db.settings.hours)}</p>`).join('')}
  <h3>Order history</h3><div class="card">${ordersTable(mine)}</div>
  <h3 style="margin-top:32px">My account</h3>${profileForm(u)}</div>`;
  bindProfile(u, views.dashboard);
};
const profileForm = u => `<form id="pf" class="card stack" novalidate style="max-width:520px"><label>Full name<input name="name" value="${esc(u.name)}"></label><label>Email<input name="email" type="email" value="${esc(u.email)}" autocomplete="email" placeholder="name@gmail.com"></label><label>Mobile number<input name="phone" value="${esc(u.phone)}" placeholder="09XXXXXXXXX"></label>
<fieldset class="stack"><legend>Password (optional)</legend><label>Current password (needed to change your email or password)<input name="cur" type="password" autocomplete="current-password"></label><label>New password<input name="pw" type="password" autocomplete="new-password"></label><label>Confirm new password<input name="pw2" type="password" autocomplete="new-password"></label></fieldset>
<ul class="errs err" id="errs"></ul><button class="btn">Save changes</button></form>`;
const bindProfile = (u, again) => $('#pf').onsubmit = e => {
  e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), er = [], em = f.email.trim().toLowerCase();
  if (!f.name.trim()) er.push('Enter your name.');
  const ph = f.phone.trim();
  if (!em && !ph) er.push('Keep at least an email or a mobile number.');
  if (em && !/^\S+@\S+\.\S+$/.test(em)) er.push('Enter a valid email address.'); else if (em && db.users.some(x => x.id !== u.id && x.email === em)) er.push('That email is already used by another account.');
  if (ph && kindOf(ph) !== 'phone') er.push('Enter a valid mobile number (09XXXXXXXXX).'); else if (ph && db.users.some(x => x.id !== u.id && x.phone && nphone(x.phone) === nphone(ph))) er.push('That mobile number is already used by another account.');
  if ((f.pw || em !== u.email || nphone(ph) !== nphone(u.phone)) && f.cur !== u.pw) er.push('Enter your current password to change your email, mobile number or password.');
  if (f.pw && f.pw.length < 6) er.push('New password needs at least 6 characters.');
  if (f.pw && f.pw !== f.pw2) er.push('New passwords do not match.');
  $('#errs').innerHTML = er.map(x => `<li>${x}</li>`).join(''); if (er.length) return;
  sure('Save changes?', 'Update your account details' + (f.pw ? ' and password' : '') + '?', 'Save', () => { Object.assign(u, {name: f.name.trim(), email: em, phone: nphone(ph)}); if (f.pw) u.pw = f.pw; save(); nav(); toast('Account updated'); again(); });
};
const bars = m => { const mx = Math.max(1, ...Object.values(m)); return `<div class="bars">${Object.entries(m).map(([k, v]) => `<div><span>${esc(k)}</span><i style="--w:${v / mx * 100}%"></i><b>${peso(v)}</b></div>`).join('') || '<p class="empty">No paid orders yet.</p>'}</div>`; };
const adminTabs = {
  account: () => `<h3>My account</h3>${profileForm(cur())}`,
  overview: () => { const O = filtered(), rev = O.filter(counts).reduce((a, o) => a + o.total, 0),
    sel = (k, label, list) => `<label>${label}<select data-f="${k}"><option value="">All</option>${list.map(([v, t]) => `<option value="${esc(v)}" ${String(F[k]) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    return `<div class="row between"><h3>Overview</h3><time id="clock" class="clock">${nowStr()}</time></div>
<div class="stats"><div class="card stat"><b>${peso(rev)}</b><span>Verified sales</span></div><div class="card stat"><b>${O.length}</b><span>Orders shown</span></div><div class="card stat"><b>${O.filter(o => o.payStatus === 'Awaiting verification').length}</b><span>Payments to verify</span></div><div class="card stat"><b>${db.users.filter(u => u.role === 'customer').length}</b><span>Customers</span></div><div class="card stat"><b>${db.orders.filter(needsRefund).length}</b><span>Refunds to check</span></div></div>
<div class="card filters">${sel('status', 'Status', STATUS.map(x => [x, x]))}${sel('pay', 'Payment', ['Awaiting verification', 'Verified', 'Rejected', 'Pay at pickup', 'Paid', 'Cancelled'].map(x => [x, x]))}${sel('sid', 'Service', db.services.map(x => [x.id, x.name]))}
<label>Period<select data-f="per">${[['all', 'All time'], ['today', 'Today'], ['7d', 'Last 7 days'], ['month', 'This month']].map(([v, t]) => `<option value="${v}" ${F.per === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
<label>From (date &amp; time)<input type="datetime-local" data-f="from" value="${F.from}"></label><label>To (date &amp; time)<input type="datetime-local" data-f="to" value="${F.to}"></label><button type="button" class="btn ghost sm" data-act="resetF">Reset filters</button></div>
<h3>Orders (${O.length} of ${db.orders.length})</h3><div class="card">${ordersTable(O.slice(-20), 1)}</div>`; },
  services: () => `<div class="row between"><h3>Services</h3><button class="btn sm" data-act="svcForm">Add service</button></div><div class="card scroll"><table><thead><tr><th>Name</th><th>Options</th><th>Starting price</th><th>Ready in</th><th>Visible</th><th></th></tr></thead><tbody>${db.services.map(s => `<tr><td>${esc(s.name)}</td><td>${vars(s).length}</td><td>${peso(minP(s))} / ${esc(unitOf(s))}</td><td>${esc(s.eta)}</td><td>${s.active ? 'Yes' : 'Hidden'}</td><td class="row"><button class="btn ghost sm" data-act="svcForm" data-id="${s.id}">Edit</button><button class="btn ghost sm" data-act="svcDel" data-id="${s.id}">Delete</button></td></tr>`).join('')}</tbody></table></div>`,
  orders: () => `<div class="row between"><h3>Orders</h3>${db.orders.length ? '<button class="btn ghost sm" data-act="clearOrders">Delete all orders</button>' : ''}</div><div class="card">${ordersTable(db.orders, 1)}</div>`,
  customers: () => `<h3>Customers</h3><div class="card scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Mobile</th><th>Orders</th><th>Spent</th></tr></thead><tbody>${db.users.filter(u => u.role === 'customer').map(u => { const o = db.orders.filter(x => x.uid === u.id); return `<tr><td>${esc(u.name)}</td><td>${esc(u.email) || '–'}</td><td>${esc(u.phone) || '–'}</td><td>${o.length}</td><td>${peso(o.filter(counts).reduce((a, x) => a + x.total, 0))}</td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">No customers yet.</td></tr>'}</tbody></table></div>`,
  payments: () => { const P = db.orders; return `<h3>Payments</h3><div class="card scroll"><table><thead><tr><th>Order</th><th>Method</th><th>Reference</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>${P.map(o => `<tr><td>${o.id}</td><td>${o.pay === 'gcash' ? 'GCash' : 'Cash on pickup'}</td><td>${esc(o.ref) || '–'}</td><td>${peso(o.total)}</td><td>${badge(o.payStatus)}</td><td class="row">${o.payStatus === 'Awaiting verification' ? `<button class="btn sm" data-act="verify" data-id="${o.id}">Verify</button><button class="btn ghost sm" data-act="reject" data-id="${o.id}">Reject</button>` : o.pay === 'cop' && o.payStatus === 'Pay at pickup' ? `<button class="btn sm" data-act="cash" data-id="${o.id}">Mark paid</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`; },
  reports: () => { const by = {}, pm = {}; db.orders.filter(counts).forEach(o => { itemsOf(o).forEach(it => { const n = sName(it); by[n] = (by[n] || 0) + it.total; }); const p = o.pay === 'gcash' ? 'GCash' : 'Cash'; pm[p] = (pm[p] || 0) + o.total; });
    return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))"><div class="card"><h3>Sales by service</h3>${bars(by)}</div><div class="card"><h3>Sales by payment method</h3>${bars(pm)}</div></div>`; },
  settings: () => { const s = db.settings; return `<h3>Business information</h3><form id="sf" class="card stack" style="max-width:520px">${[['name', 'Shop name'], ['address', 'Address'], ['phone', 'Phone'], ['hours', 'Opening hours (format: Mon–Sat, 8:00 AM – 6:00 PM)'], ['gcash', 'GCash number'], ['email', 'Email'], ['facebook', 'Facebook page name'], ['fbUrl', 'Facebook page link (customers send files here)'], ['editFee', 'File editing fee (shown in FAQ)']].map(([k, l]) => `<label>${l}<input name="${k}" value="${esc(s[k])}" required></label>`).join('')}<button class="btn">Save settings</button></form>`; }
};
views.admin = t => {
  const u = cur(); if (!u || u.role !== 'admin') { toast('Admin access only', 'warn'); return location.hash = '#login'; }
  if (t && adminTabs[t]) tab = t;
  app.innerHTML = `<div class="wrap sec adm"><aside><h2>Admin</h2><div class="tabs" role="tablist">${[...Object.keys(adminTabs).filter(k => k !== 'account'), 'account'].map(k => `<button role="tab" aria-selected="${k === tab}" data-act="tab" data-id="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></aside><section class="adm-main">${adminTabs[tab]()}</section></div>`;
  if ($('#pf')) bindProfile(u, () => views.admin());
  const sf = $('#sf'); if (sf) sf.onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(sf)); if (Object.values(f).some(v => !v.trim())) return toast('Fill in every field', 'bad'); if (!/^https?:\/\/\S+$/i.test(f.fbUrl.trim())) return toast('Facebook link must start with https://', 'bad'); sure('Save settings?', 'Update your business information?', 'Save', () => { db.settings = f; save(); nav(); toast('Settings saved'); }); };
};

/* ---------- actions ---------- */
const setPay = (id, v, msg) => sure('Are you sure?', `Mark the payment for ${id} as <b>${v}</b>?`, 'Yes, confirm', () => { const o = db.orders.find(x => x.id === id); o.payStatus = v; o.updated = localNow(); save(); toast(msg); views.admin(); });
const vrow = (v = {}) => `<div class="rowf v"><input name="vg" placeholder="e.g. Glossy" aria-label="Group" value="${esc(v.group)}"><input name="vs" placeholder="e.g. Mini (2.1×3.4 in)" aria-label="Sub-group" value="${esc(v.sub)}"><input name="vl" placeholder="Size, e.g. 4R (4×6 in)" aria-label="Size or option" value="${esc(v.label)}"><input name="vp" type="number" min="0" step="0.5" placeholder="₱" aria-label="Price" value="${v.price ?? ''}"><button type="button" class="btn ghost sm" data-act="rmRow" aria-label="Remove">×</button></div>`;
const crow = (c = {}) => `<div class="rowf c"><input name="cl" placeholder="Heading, e.g. Size" aria-label="Choice heading" value="${esc(c.label)}"><input name="cv" placeholder="Mini (2.1×3.4 in), Classic (3.5×4.2 in)" aria-label="Values" value="${esc((c.values || []).join(', '))}"><button type="button" class="btn ghost sm" data-act="rmRow" aria-label="Remove">×</button></div>`;
const arow = (a = {}) => `<div class="rowf a"><input name="al" placeholder="Add-on, e.g. Matte finish" aria-label="Add-on" value="${esc(a.label)}"><input name="ap" type="number" min="0" step="0.5" placeholder="₱" aria-label="Price" value="${a.price ?? ''}"><button type="button" class="btn ghost sm" data-act="rmRow" aria-label="Remove">×</button></div>`;
const sure = (title, msg, label, fn) => { ask(title, `<p>${msg}</p>`, label, () => { fn(); }); return false; };
const enterAs = u => { db.session = u.id; save(); nav(); toast(`Welcome, ${u.name.split(' ')[0]}!`); location.hash = u.role === 'admin' ? '#admin' : '#dashboard'; };
/* Sign-up verification (SIMULATED: the code is shown on screen; a real site sends it by SMS/email from a server) */
let otp = null, pending = null;
const sendCode = via => { otp = {code: String(Math.floor(100000 + Math.random() * 900000)), exp: Date.now() + 3e5, tries: 0, sent: Date.now(), via}; };
const startVerify = f => { pending = {name: f.name.trim(), pw: f.pw, email: f.kind === 'email' ? f.id.toLowerCase() : '', phone: f.kind === 'phone' ? nphone(f.id) : ''}; sendCode(f.kind); codeStep(); };
const codeStep = () => ask('Enter your verification code', `<p>We sent a 6-digit code to <b>${esc(otp.via === 'phone' ? pending.phone : pending.email)}</b>. It expires in 5 minutes.</p>
<div class="note"><b>Demo only:</b> this prototype can't send a real ${otp.via === 'phone' ? 'SMS' : 'email'}. Your code is <b class="code">${otp.code}</b></div>
<label>Verification code<input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 digits"></label><button type="button" class="btn ghost sm" data-act="resend">Resend code</button>`, 'Verify & create account', f => {
  const c = (f.get('code') || '').trim();
  if (Date.now() > otp.exp) { toast('Code expired. Tap Resend code.', 'bad'); return false; }
  if (otp.tries >= 5) { toast('Too many wrong tries. Tap Resend code for a new one.', 'bad'); return false; }
  if (c !== otp.code) { otp.tries++; toast(`Incorrect code. ${5 - otp.tries} tries left.`, 'bad'); return false; }
  const u = {id: Date.now(), name: pending.name, email: pending.email, phone: pending.phone, pw: pending.pw, role: 'customer', verified: otp.via};
  db.users.push(u); otp = pending = null; enterAs(u); });
$('#dlg').addEventListener('close', () => { otp = pending = null; });
const acts = {
  resend: () => { const w = 3e4 - (Date.now() - otp.sent); if (w > 0) return toast(`Please wait ${Math.ceil(w / 1000)}s before resending`, 'warn'); sendCode(otp.via); toast('New code sent'); codeStep(); },
  cancelOrder: id => { const u = cur(), o = db.orders.find(x => x.id === id);
    if (!u || !o || o.uid !== u.id) return;
    if (o.status !== 'Pending') return toast('This order can no longer be cancelled because we already started on it. Please message us on Facebook.', 'warn');
    ask('Cancel order ' + id + '?', `<p>Order ${esc(id)} (${peso(o.total)}) will be cancelled. This can't be undone.</p>${o.pay === 'gcash' ? '<p class="note">If you already sent your GCash payment, please message us on our Facebook page so we can arrange your refund.</p>' : ''}<label>Reason (optional)<textarea name="reason" rows="2" maxlength="200" placeholder="Why are you cancelling?"></textarea></label>`, 'Yes, cancel order', f => {
      const x = db.orders.find(y => y.id === id);
      if (!x || x.status !== 'Pending') { toast('This order can no longer be cancelled.', 'warn'); return views.dashboard(); }
      x.status = 'Cancelled'; x.cancelledBy = 'customer'; x.cancelReason = (f.get('reason') || '').trim(); if (x.pay === 'cop') x.payStatus = 'Cancelled'; x.updated = localNow(); save(); toast('Order ' + id + ' cancelled'); views.dashboard(); }); },
  refund: id => sure('Mark as refunded?', `Confirm that you have refunded the customer for ${esc(id)}?`, 'Yes, refunded', () => { const o = db.orders.find(x => x.id === id); o.refunded = localNow(); o.updated = localNow(); save(); toast(id + ' marked as refunded'); views.admin(); }),
  delOrder: id => ask('Delete order?', `<p>Order ${esc(id)} will be removed from the list and from sales totals. This can't be undone.</p>`, 'Delete order', () => { db.orders = db.orders.filter(o => o.id !== id); save(); toast('Order deleted'); views.admin(); }),
  clearOrders: () => ask('Delete all orders?', `<p>All ${db.orders.length} orders will be removed, and sales reports will reset to zero. This can't be undone.</p>`, 'Delete all', () => { db.orders = []; save(); toast('All orders deleted'); views.admin(); }),
  resetF: () => { F = {status: '', pay: '', sid: '', per: 'all', from: '', to: ''}; views.admin(); },
  logout: () => sure('Log out?', 'You will need to log in again to place or track orders.', 'Log out', () => { delete db.session; save(); nav(); toast('Logged out'); location.hash = '#home'; }),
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
<fieldset class="stack"><legend>Add-ons (optional, price added per unit)</legend><div id="arows">${(s.addons || []).map(arow).join('')}</div><button type="button" class="btn ghost sm" data-act="addA">Add add-on</button></fieldset>
<fieldset class="stack"><legend>Extra choices (optional, no price change)</legend><small>For things like Size. Customers pick one value. Separate the values with commas.</small><div id="crows">${(s.choices || []).map(crow).join('')}</div><button type="button" class="btn ghost sm" data-act="addC">Add choice</button></fieldset>
<label>Icon<select name="icon">${Object.keys(ICONS).map(k => `<option ${k === s.icon ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
 <label class="row"><input type="checkbox" name="ac" style="width:auto" ${s.askCopies ? 'checked' : ''}>Ask for copies (how many full copies of the whole order to print)</label>
<label class="row"><input type="checkbox" name="needsFile" style="width:auto" ${s.needsFile !== false ? 'checked' : ''}>Customers must upload a file</label><label class="row"><input type="checkbox" name="active" style="width:auto" ${s.active ? 'checked' : ''}>Visible to customers</label></div>`, 'Save service', f => {
      const variants = [], addons = [], vg = f.getAll('vg'), vp = f.getAll('vp'), al = f.getAll('al'), ap = f.getAll('ap');
      f.getAll('vl').forEach((l, i) => { if (l.trim() && +vp[i] > 0) variants.push({group: vg[i].trim(), sub: (f.getAll('vs')[i] || '').trim(), label: l.trim(), price: +vp[i]}); });
      al.forEach((l, i) => { if (l.trim() && +ap[i] > 0) addons.push({label: l.trim(), price: +ap[i]}); });
      if (!f.get('name').trim() || !variants.length) { toast('Enter a name and at least one option with a price above zero', 'bad'); return false; }
      const v = {name: f.get('name').trim(), desc: f.get('desc').trim(), unit: f.get('unit').trim() || 'piece', eta: f.get('eta').trim() || '–', groupLabel: f.get('gl').trim() || 'Type', subLabel: f.get('sl').trim() || 'Size', choices: f.getAll('cl').map((l, i) => ({label: l.trim(), values: (f.getAll('cv')[i] || '').split(',').map(x => x.trim()).filter(Boolean)})).filter(c => c.label && c.values.length), icon: f.get('icon'), active: f.get('active') === 'on', needsFile: f.get('needsFile') === 'on', askCopies: f.get('ac') === 'on', variants, addons};
      return sure(id ? 'Save changes?' : 'Add this service?', `${id ? 'Update' : 'Add'} <b>${esc(v.name)}</b> with ${variants.length} option(s)?`, 'Save service', () => { if (id) Object.assign(s, v); else db.services.push({id: Date.now(), ...v}); save(); toast('Service saved'); views.admin(); }); }); },
  svcDel: id => ask('Delete service?', `<p>${esc(svcOf(id).name)} will be removed from the catalog. Past orders keep their totals.</p>`, 'Delete', () => { db.services = db.services.filter(s => s.id !== +id); save(); toast('Service deleted'); views.admin(); }),
  order: id => { const o = db.orders.find(x => x.id === id), i = STATUS.indexOf(o.status), adm = cur()?.role === 'admin';
    ask('Order ' + o.id, `<div class="track" aria-hidden="true">${STATUS.slice(0, 4).map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div><p>${badge(o.status)} ${badge(o.payStatus)}${o.notified ? ' <span class="badge">Notified</span>' : ''}<br><small>Placed ${fmt(o.date)}${o.updated ? ' · Last update ' + fmt(o.updated) : ''}</small></p>${itemsOf(o).map(it => `<p>${itemLine(it)}</p>`).join('')}${o.cancelledBy === 'customer' ? `<p class="note">Cancelled by customer${o.cancelReason ? ': ' + esc(o.cancelReason) : ''}</p>` : ''}${adm && needsRefund(o) ? `<p class="note">${paid(o) ? 'Payment was received: refund needed.' : 'GCash payment not verified yet: check your GCash for this reference, then Reject it or mark it refunded.'}</p>` : ''}${o.refunded ? `<p class="note">Refunded ${fmt(o.refunded)}</p>` : ''}<p><b>Order total: ${peso(o.total)}</b></p><p>Files: ${o.files.length ? o.files.map(esc).join(', ') : 'none listed'}</p>${o.filesVia === 'facebook' ? `<p class="note">Files are sent via our Facebook page. Include order number <b>${esc(o.id)}</b>.${fbUrl() ? ` ${fbA('Open Facebook page ↗')}` : ''}</p>` : ''}${o.fbname ? `<p>Facebook name: ${esc(o.fbname)}</p>` : ''}${o.notes ? `<p>Notes: ${esc(o.notes)}</p>` : ''}<p class="note">${o.pay === 'gcash' ? `GCash ref ${esc(o.ref)} → ${esc(db.settings.gcash)}` : 'Pay at the counter when you pick up.'}<br>Pickup: ${esc(db.settings.address)}, ${esc(db.settings.hours)}.</p>${!adm && o.uid === cur()?.id && o.status === 'Pending' ? `<p><button type="button" class="btn danger sm" data-act="cancelOrder" data-id="${o.id}">Cancel this order</button></p>` : ''}${adm && o.status === 'Ready for pickup' ? `<p><button type="button" class="btn sm" data-act="notify" data-id="${o.id}">${o.notified ? 'Notify again' : 'Notify customer'}</button></p>` : ''}`); },
  notify: id => { const o = db.orders.find(x => x.id === id), name = (o.fbname || '').split(' ')[0], base = location.href.split('#')[0];
    const msg = `Hi${name ? ' ' + name : ''}! Your ${db.settings.name} order ${o.id} is ready for pickup.\n${paid(o) ? 'Payment received.' : o.pay === 'cop' ? 'Please pay ' + peso(o.total) + ' at pickup.' : 'Your GCash payment is still being verified.'}\nPickup: ${db.settings.address}\nHours: ${db.settings.hours}\nOrder status: ${base}#track/${o.id}`;
    ask('Notify ' + o.id, `<p>${o.fbname ? `Customer's Facebook name: <b>${esc(o.fbname)}</b>. ` : 'No Facebook name on this order. '}Copy the message, then reply in their Messenger thread on your Facebook page.</p><label>Message<textarea id="nmsg" rows="7">${esc(msg)}</textarea></label><div class="row" style="margin-top:10px"><button type="button" class="btn ghost sm" data-act="copyMsg">Copy message</button>${fbA('Open Facebook page ↗', 'btn ghost sm')}</div><p class="note">This prototype can't send Facebook messages by itself. Press "Mark as notified" once you have sent it.</p>`, 'Mark as notified', () => { o.notified = localNow(); save(); toast(o.id + ' marked as notified'); views.admin(); }); },
  copyMsg: () => { const t = $('#nmsg'); t.select(); (navigator.clipboard?.writeText(t.value) || Promise.reject()).then(() => toast('Message copied'), () => { document.execCommand('copy'); toast('Message copied'); }); },
  verify: id => setPay(id, 'Verified', 'Payment verified'),
  reject: id => setPay(id, 'Rejected', 'Payment rejected'),
  cash: id => setPay(id, 'Paid', 'Marked as paid')
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) acts[b.dataset.act]?.(b.dataset.id, b); if (e.target.id === 'burger') { const l = $('#links').classList.toggle('open'); e.target.setAttribute('aria-expanded', l); } else if (e.target.closest('#links')) $('#links').classList.remove('open'); });
document.addEventListener('change', e => { if (e.target.dataset.f) { F[e.target.dataset.f] = e.target.value; return views.admin(); } const id = e.target.dataset.status; if (!id) return; const o = db.orders.find(x => x.id === id); const nv = e.target.value; e.target.value = o.status; return sure('Change order status?', `Change ${id} from <b>${o.status}</b> to <b>${nv}</b>?`, 'Change status', () => { o.status = nv; o.updated = localNow(); if (nv === 'Completed' && o.pay === 'cop') o.payStatus = 'Paid'; save(); toast(`${id}: ${nv}`); views.admin(); if (nv === 'Ready for pickup') setTimeout(() => acts.notify(id), 80); }); });

/* ---------- router ---------- */
function route() { const [p, a] = (location.hash.slice(1) || 'home').split('/'); nav(); document.querySelectorAll('#links a').forEach(l => l.classList.toggle('on', l.getAttribute('href') === '#' + p)); (views[p] || views.home)(a); window.scrollTo({top: 0, behavior: 'instant'}); app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter'); }
addEventListener('hashchange', route); route();
setInterval(openBadge, 60000);
setInterval(() => { const c = $('#clock'); if (c) c.textContent = nowStr(); }, 30000);