/* DEV ONLY: five candidate looks (press, zine, desk, darkroom, blueprint) and a switcher to compare them.
   Before merging to main: keep the chosen theme, delete this file, its <script> tag, the other theme CSS files and
   their HERO_ART entries in app.js. Keep js/fx.js only if Darkroom or Blueprint wins. */
(function () {
  const THEMES = [['press', 'Press'], ['zine', 'Zine'], ['desk', 'Desk'], ['darkroom', 'Darkroom'], ['blueprint', 'Blueprint']];
  const PROD_HOST = 'printique.gragasinmilchaseiah.workers.dev';
  const ok = t => THEMES.some(x => x[0] === t);
  const root = document.documentElement;
  let saved = ''; try { saved = localStorage.getItem('pq-theme') || ''; } catch (e) {}
  const fromUrl = new URLSearchParams(location.search).get('theme');
  const set = t => {
    root.dataset.theme = t;
    try { localStorage.setItem('pq-theme', t); } catch (e) {}
    document.querySelectorAll('#themeSw button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t));
  };
  root.dataset.theme = ok(fromUrl) ? fromUrl : ok(saved) ? saved : 'press';
  if (ok(fromUrl)) try { localStorage.setItem('pq-theme', fromUrl); } catch (e) {}
  if (location.hostname === PROD_HOST) return;
  addEventListener('DOMContentLoaded', () => {
    const sw = document.createElement('div');
    sw.id = 'themeSw'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Design theme (dev only)');
    sw.innerHTML = '<span>Theme</span>' + THEMES.map(([t, n]) => `<button type="button" data-t="${t}" aria-pressed="${root.dataset.theme === t}">${n}</button>`).join('');
    sw.onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.t === root.dataset.theme) return;
      set(b.dataset.t);
      if (new URLSearchParams(location.search).has('theme')) history.replaceState(null, '', location.pathname + location.hash);
      dispatchEvent(new CustomEvent('themechange', {detail: b.dataset.t})); };
    document.body.append(sw);
  });
})();
