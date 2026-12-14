/* Makes the "On this page" bar of a long page (opt in with data-page-nav on <body>) stay under the header
   while scrolling, highlight the section being read, and leave out sections hidden in the admin. */
(() => {
  'use strict';
  if (!document.body.hasAttribute('data-page-nav')) return;
  const bar = document.querySelector('main .subnav');
  if (!bar) return;
  const items = [...bar.querySelectorAll('li')].map((li) => ({ li, a: li.querySelector('a[href^="#"]') })).filter((x) => x.a)
    .map((x) => ({ ...x, target: document.getElementById(x.a.hash.slice(1)) })).filter((x) => x.target);
  if (items.length < 2) return;
  bar.classList.add('is-sticky');
  const scroller = bar.querySelector('ul');
  let io;
  const refresh = () => {
    io?.disconnect();
    const shown = items.filter((x) => { const on = x.target.offsetParent !== null; x.li.hidden = !on; return on; });
    io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        shown.forEach((x) => x.a.removeAttribute('aria-current'));
        const hit = shown.find((x) => x.target === e.target);
        if (hit) { hit.a.setAttribute('aria-current', 'true'); scroller?.scrollTo({ left: hit.a.offsetLeft - (scroller.clientWidth - hit.a.offsetWidth) / 2 }); }
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    shown.forEach((x) => io.observe(x.target));
  };
  bar.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]'); const hit = items.find((x) => x.a === a); if (!hit) return;
    e.preventDefault();
    hit.target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', a.hash);
  });
  let t = 0; const queue = () => { clearTimeout(t); t = setTimeout(refresh, 150); };
  refresh();
  new MutationObserver(queue).observe(document.getElementById('main') || document.body, { attributes: true, attributeFilter: ['class', 'hidden'], subtree: true });
  addEventListener('load', queue);
})();
