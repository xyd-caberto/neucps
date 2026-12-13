/* Fades cards and sections in as they scroll into view. Content is visible without JavaScript,
   when motion is reduced, and for anything already on screen when it is drawn. */
(() => {
  'use strict';
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const SELECTOR = '.card, .intro-inner, .section-head, .event, .list-row, .post-card';
  const seen = new WeakSet();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  const scan = (root = document) => root.querySelectorAll(SELECTOR).forEach((n) => {
    if (seen.has(n)) return; seen.add(n);
    const r = n.getBoundingClientRect();
    if (r.top < innerHeight && r.bottom > 0) return; // already visible: leave alone
    n.classList.add('js-reveal'); io.observe(n);
  });
  scan();
  // Cards are drawn after the CMS answers, and the router redraws pages.
  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; scan(); }); })
    .observe(document.body, { childList: true, subtree: true });
})();
