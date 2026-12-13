/* A small "Back to top" button that appears on long pages after scrolling. */
(() => {
  'use strict';
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'to-top'; button.setAttribute('aria-label', 'Back to top'); button.hidden = false;
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  button.tabIndex = -1;
  button.addEventListener('click', () => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    document.getElementById('main')?.focus?.({ preventScroll: true });
  });
  document.body.append(button);
  let ticking = false;
  const update = () => {
    ticking = false;
    const show = scrollY > Math.max(700, innerHeight) && document.documentElement.scrollHeight > innerHeight * 2;
    button.classList.toggle('is-shown', show); button.tabIndex = show ? 0 : -1;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
})();
