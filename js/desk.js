/* Desk theme: the light on the desk, and a dev-only panel to preview it.
   Loaded in <head> so the last known light is on before the first paint. */
(function () {
  const PROD_HOST = 'printique.gragasinmilchaseiah.workers.dev', dev = location.hostname !== PROD_HOST;
  const root = document.documentElement, LIGHTS = ['morning', 'afternoon', 'lamp'];
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  /* ---------- light: app.js calls desk.light() from openBadge(), using the shop's hours in Philippine time ---------- */
  let auto = get('pq-light'), force = dev ? get('pq-light-dev') : '';
  const show = () => { root.dataset.light = [force, auto].find(l => LIGHTS.includes(l)) || 'morning'; };
  window.desk = {light: l => { if (l !== auto) put('pq-light', auto = l); show(); }};
  show();

  /* ---------- dev-only panel ---------- */
  if (dev) addEventListener('DOMContentLoaded', () => {
    const p = document.createElement('div'); p.id = 'themeSw'; p.setAttribute('role', 'group'); p.setAttribute('aria-label', 'Desk preview (dev only)');
    const draw = () => { p.innerHTML = '<span>Light</span>' + [['', 'Auto'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['lamp', 'Lamp']].map(([v, n]) => `<button type="button" data-l="${v}" aria-pressed="${force === v}">${n}</button>`).join(''); };
    p.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      put('pq-light-dev', force = b.dataset.l); show(); draw(); };
    draw(); document.body.append(p);
  });
})();
