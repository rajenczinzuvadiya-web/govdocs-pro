// 🖱 કાર્ડ માઉસ તરફ થોડું નમે + માઉસની જગ્યાએ આછો પ્રકાશ (યુઝર 07/12/26, KruPa Digital Hub જેવું).
// ફક્ત માઉસવાળું કમ્પ્યુટર; "ઓછી હલચલ" સેટિંગમાં બંધ. આખા પેજ માટે એક જ listener. CSS: app.css ".tcard, .lift".
// જૂના ફોન (Chrome 70+): ?. અને ?? નહીં.
export function initTilt() {
  if (!window.matchMedia) return;
  const ok = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let current = null;
  let frame = 0;
  const reset = (el) => {
    if (!el) return;
    el.style.removeProperty('--lift-rx');
    el.style.removeProperty('--lift-ry');
  };
  document.addEventListener('pointermove', (e) => {
    if (!ok.matches || e.pointerType !== 'mouse') return;
    const t = e.target;
    const el = t && t.closest ? t.closest('.tcard, .lift') : null;
    if (el !== current) {
      reset(current);
      current = el;
    }
    if (!el) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      const k = Math.min(5, 900 / Math.max(r.width, 180));
      el.style.setProperty('--lift-rx', ((0.5 - y) * k).toFixed(2) + 'deg');
      el.style.setProperty('--lift-ry', ((x - 0.5) * k).toFixed(2) + 'deg');
      el.style.setProperty('--lift-x', (x * 100).toFixed(1) + '%');
      el.style.setProperty('--lift-y', (y * 100).toFixed(1) + '%');
    });
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => {
    reset(current);
    current = null;
  });
}
