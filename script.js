/* =========================================================
   Center for Philippine Studies – Landing page behavior
   Vanilla JavaScript (ES6+), no dependencies
   ========================================================= */
(() => {
  'use strict';

  /* ---------- Header: mobile nav + scroll shadow ---------- */
  const header = document.querySelector('.site-header');
  const nav = document.getElementById('primaryNav');
  const navToggle = document.getElementById('navToggle');

  const setNav = (open) => {
    nav.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
  };

  navToggle.addEventListener('click', () => setNav(!nav.classList.contains('is-open')));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) { setNav(false); closeAll(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { setNav(false); closeAll(); } });
  document.addEventListener('click', (e) => {
    if (!header.contains(e.target)) setNav(false);
    if (!e.target.closest('.has-dropdown')) closeAll();
  });
  window.matchMedia('(min-width: 1181px)').addEventListener('change', () => { setNav(false); closeAll(); });

  /* ---------- Header: dropdown menus ----------
     Desktop: open on hover or click (a click on a hover-opened menu "pins" it open).
     Mobile: tap to expand/collapse as an accordion. */
  let dropdownItems = [];
  const hoverMQ = window.matchMedia('(min-width: 1181px) and (hover: hover)');
  const closeTimers = new WeakMap();
  let usingKeyboard = false;

  function openItem(item, pinned = false) {
    clearTimeout(closeTimers.get(item));
    dropdownItems.forEach((other) => { if (other !== item) closeItem(other); });
    item.classList.add('is-open');
    item.querySelector('.nav-trigger').setAttribute('aria-expanded', 'true');
    if (pinned) item.dataset.pinned = 'true';
  }
  function closeItem(item) {
    clearTimeout(closeTimers.get(item));
    item.classList.remove('is-open');
    delete item.dataset.pinned;
    item.querySelector('.nav-trigger').setAttribute('aria-expanded', 'false');
  }
  function closeAll() { dropdownItems.forEach(closeItem); }

  document.addEventListener('keydown', () => { usingKeyboard = true; }, true);
  document.addEventListener('pointerdown', () => { usingKeyboard = false; }, true);

  const bindDropdown = (item) => {
    const btn = item.querySelector('.nav-trigger');

    btn.addEventListener('click', () => {
      if (!item.classList.contains('is-open')) openItem(item, true);
      else if (hoverMQ.matches && item.dataset.pinned !== 'true') item.dataset.pinned = 'true';
      else closeItem(item);
    });
    item.addEventListener('mouseenter', () => { if (hoverMQ.matches) openItem(item, item.dataset.pinned === 'true'); });
    item.addEventListener('mouseleave', () => {
      if (hoverMQ.matches && item.dataset.pinned !== 'true') closeTimers.set(item, setTimeout(() => closeItem(item), 150));
    });
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && item.classList.contains('is-open')) { closeItem(item); btn.focus(); e.stopPropagation(); }
      if (e.key === 'ArrowDown' && e.target === btn) { e.preventDefault(); openItem(item, true); setTimeout(() => item.querySelector('.dropdown-link').focus(), 30); }
    });
    // Keyboard users tabbing out of the menu close it
    item.addEventListener('focusout', (e) => { if (usingKeyboard && !item.contains(e.relatedTarget)) closeItem(item); });
  };
  const bindMenus = () => {
    dropdownItems = Array.from(nav.querySelectorAll('.has-dropdown'));
    dropdownItems.forEach(bindDropdown);
  };
  bindMenus();
  document.addEventListener('cps:nav-rendered', bindMenus);

  const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Image placeholders ----------
     Any <img data-placeholder="..."> whose file is missing is replaced by a
     clearly labelled placeholder block (no stock photos or generated images). */
  const applyPlaceholder = (img) => {
    const host = img.parentElement;
    if (!host || host.classList.contains('is-placeholder')) return;
    host.classList.add('is-placeholder');
    img.style.display = 'none';
    const label = document.createElement('span');
    label.className = 'placeholder-label';
    label.textContent = img.dataset.placeholder || 'Image placeholder';
    host.prepend(label);
  };
  document.querySelectorAll('img[data-placeholder]').forEach((img) => {
    img.addEventListener('error', () => applyPlaceholder(img));
    if (img.complete && img.naturalWidth === 0) applyPlaceholder(img);
  });

  /* ---------- Logo fallback ----------
     If an <img data-fallback-text> file is missing, show its text instead. */
  document.querySelectorAll('img[data-fallback-text]').forEach((img) => {
    const swap = () => {
      const el = document.createElement('p');
      el.className = img.dataset.fallbackClass || '';
      el.textContent = img.dataset.fallbackText;
      img.replaceWith(el);
    };
    img.addEventListener('error', swap);
    if (img.complete && img.naturalWidth === 0) swap();
  });

  /* ---------- Carousel ---------- */
  const carousel = document.querySelector('.carousel');
  if (carousel) initCarousel(carousel); // only present on the home page

  function initCarousel(carousel) {
  const slides = Array.from(carousel.querySelectorAll('.slide'));
  const dotsWrap = document.getElementById('carouselDots');
  const prevBtn = document.getElementById('carouselPrev');
  const nextBtn = document.getElementById('carouselNext');
  const INTERVAL = 6000;

  let current = 0;
  let timer = null;
  let paused = false;

  const dots = slides.map((_, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'carousel-dot';
    dot.setAttribute('role', 'tab');
    dot.setAttribute('aria-label', `Go to slide ${i + 1}`);
    dot.addEventListener('click', () => { goTo(i); restart(); });
    dotsWrap.appendChild(dot);
    return dot;
  });

  function goTo(index) {
    current = (index + slides.length) % slides.length;
    slides.forEach((s, i) => {
      const active = i === current;
      s.classList.toggle('is-active', active);
      s.setAttribute('aria-hidden', String(!active));
    });
    dots.forEach((d, i) => d.setAttribute('aria-selected', String(i === current)));
  }

  const next = () => goTo(current + 1);
  const prev = () => goTo(current - 1);

  function start() {
    stop();
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    timer = setInterval(next, INTERVAL);
  }
  function stop() { clearInterval(timer); timer = null; }
  function restart() { start(); }

  nextBtn.addEventListener('click', () => { next(); restart(); });
  prevBtn.addEventListener('click', () => { prev(); restart(); });

  // Pause on hover/focus so users can read; resume afterwards
  carousel.addEventListener('mouseenter', () => { paused = true; stop(); });
  carousel.addEventListener('mouseleave', () => { paused = false; start(); });
  carousel.addEventListener('focusin', () => { paused = true; stop(); });
  carousel.addEventListener('focusout', () => { paused = false; start(); });

  // Keyboard arrows when the carousel has focus
  carousel.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { next(); restart(); }
    if (e.key === 'ArrowLeft') { prev(); restart(); }
  });

  // Touch swipe
  let touchX = null;
  carousel.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  carousel.addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) { dx < 0 ? next() : prev(); restart(); }
    touchX = null;
  });

  // Don't rotate while the tab is hidden
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  goTo(0);
  start();
  }

  /* ---------- Search: live-filters the Bulletin and Event cards ---------- */
  const searchForm = document.getElementById('searchForm');
  if (searchForm) {
    const input = document.getElementById('siteSearch');
    const clearBtn = document.getElementById('searchClear');
    const status = document.getElementById('searchStatus');
    const groups = [
      { list: document.querySelector('.bulletin-grid'), empty: document.getElementById('bulletinEmpty') },
      { list: document.querySelector('.events-list'), empty: document.getElementById('eventsEmpty') },
    ].filter((g) => g.list);

    // Case- and accent-insensitive text of each card (image placeholders excluded)
    const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const getCards = () => groups.flatMap((g) =>
      Array.from(g.list.querySelectorAll('.card')).map((el) => ({
        el, group: g, text: normalize(el.querySelector('.card-body')?.textContent || el.textContent),
      }))
    );

    function runSearch() {
      const raw = input.value.trim();
      const terms = normalize(raw).split(/\s+/).filter(Boolean);
      let total = 0;

      cards.forEach((c) => {
        const match = terms.every((t) => c.text.includes(t));
        c.el.hidden = !match;
        if (match) total += 1;
      });
      groups.forEach((g) => {
        const visible = Array.from(g.list.children).some((el) => !el.hidden);
        if (g.empty) g.empty.hidden = visible || !terms.length;
      });

      clearBtn.hidden = !input.value;
      if (!terms.length) status.textContent = '';
      else if (total) status.textContent = `${total} result${total === 1 ? '' : 's'} for “${raw}”`;
      else status.textContent = `No results for “${raw}”. Try a different keyword.`;
      return total;
    }

    input.addEventListener('input', runSearch);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && input.value) { input.value = ''; runSearch(); }
    });
    clearBtn.addEventListener('click', () => { input.value = ''; runSearch(); input.focus(); });

    document.addEventListener('cps:homepage-content-loaded', runSearch);

    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!runSearch()) return;
      const first = getCards().find((c) => !c.el.hidden);
      if (first && input.value.trim()) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        first.el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      }
    });
  }

  /* ---------- Footer year ---------- */
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();
