/* Pointer effects for the themes that use them (mouse/trackpad only, never with reduced motion):
   Darkroom: the red safelight follows the pointer (CSS reads --mx / --my).
   Blueprint: drafting guides follow the pointer, with a position readout in millimetres. */
(function () {
  const root = document.documentElement, fine = matchMedia('(hover:hover) and (pointer:fine)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const USES = ['darkroom', 'blueprint'];
  let raf = 0, x = 0, y = 0, coord = null;
  const mm = px => Math.round(px * 25.4 / 96);
  const paint = () => { raf = 0;
    root.style.setProperty('--mx', x + 'px'); root.style.setProperty('--my', y + 'px');
    if (coord) { coord.style.transform = `translate(${x + 16}px,${y + 16}px)`; coord.textContent = `x ${mm(x)} · y ${mm(y + scrollY)} mm`; } };
  addEventListener('pointermove', e => {
    if (!fine.matches || calm.matches || !USES.includes(root.dataset.theme) || e.pointerType !== 'mouse') return;
    x = e.clientX; y = e.clientY; root.classList.add('pointing'); if (!raf) raf = requestAnimationFrame(paint);
  }, {passive: true});
  document.addEventListener('pointerleave', () => root.classList.remove('pointing'));
  const sync = () => { const want = root.dataset.theme === 'blueprint' && fine.matches && !calm.matches;
    if (want && !coord) { coord = document.createElement('div'); coord.id = 'coord'; coord.setAttribute('aria-hidden', 'true'); document.body.append(coord); }
    else if (!want && coord) { coord.remove(); coord = null; }
    if (!USES.includes(root.dataset.theme)) root.classList.remove('pointing'); };
  addEventListener('DOMContentLoaded', sync); addEventListener('themechange', sync);
})();
