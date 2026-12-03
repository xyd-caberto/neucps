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

  const searchToggle = document.getElementById('searchToggle');
  const searchPanel = document.getElementById('siteSearchPanel');
  const searchInput = document.getElementById('headerSearchInput');

  const setNav = (open) => {
    nav.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    header.classList.toggle('nav-is-open', open);
    document.documentElement.classList.toggle('nav-locked', open);
    if (open) setSearch(false);
  };
  function setSearch(open) {
    if (!searchPanel || searchPanel.hidden === !open) return;
    searchPanel.hidden = !open;
    searchToggle.setAttribute('aria-expanded', String(open));
    if (open) { setNav(false); closeAll(); searchInput.focus(); }
  }
  // Without JavaScript the button is a plain link to the search page.
  searchToggle?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); setSearch(searchPanel.hidden); });
  searchToggle?.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); searchToggle.click(); } });
  searchPanel?.querySelector('form').addEventListener('submit', () => { setTimeout(() => setSearch(false)); });

  navToggle.addEventListener('click', () => setNav(!nav.classList.contains('is-open')));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) { setNav(false); closeAll(); } });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Closing a panel returns focus to the button that opened it.
    if (nav.classList.contains('is-open')) { setNav(false); navToggle.focus(); }
    if (searchPanel && !searchPanel.hidden) { setSearch(false); searchToggle.focus(); }
    closeAll();
  });
  document.addEventListener('click', (e) => {
    if (!header.contains(e.target)) { setNav(false); setSearch(false); }
    if (!e.target.closest('.has-dropdown')) closeAll();
  });
  /* The open mobile menu sits before its button in the page, so Tab is steered:
     button -> menu items -> on to the page (and back again with Shift). */
  header.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !nav.classList.contains('is-open')) return;
    const stops = [...nav.querySelectorAll('a[href], button')].filter((n) => getComputedStyle(n).visibility !== 'hidden');
    if (!stops.length) return;
    const at = document.activeElement;
    if (at === navToggle && !e.shiftKey) { e.preventDefault(); stops[0].focus(); }
    else if (at === stops[0] && e.shiftKey) { e.preventDefault(); navToggle.focus(); }
    else if (at === stops[stops.length - 1] && !e.shiftKey) { setNav(false); closeAll(); navToggle.focus(); } // Tab then continues after the button
  });
  // Tabbing past the open mobile menu closes it.
  header.addEventListener('focusout', (e) => { if (e.relatedTarget && !header.contains(e.relatedTarget)) { setNav(false); setSearch(false); } });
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

  /* ---------- Carousel ----------
     Slides can be replaced after load (js/home-cms.js), which announces 'cps:slides-changed'.
     Each slide may set its own time with data-duration (seconds). */
  const carousel = document.querySelector('.carousel');
  if (carousel) initCarousel(carousel); // homepage carousel
  window.cpsInitCarousel = initCarousel;

  function initCarousel(carousel, prefix = 'carousel') {
    // Control IDs are the prefix plus a part name: "carouselDots", "programCarouselDots".
    const dotsWrap = document.getElementById(prefix + 'Dots');
    const prevBtn = document.getElementById(prefix + 'Prev');
    const nextBtn = document.getElementById(prefix + 'Next');
    const pauseBtn = document.getElementById(prefix + 'Pause');
    const track = document.getElementById(prefix + 'Track');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let slides = [];
    let dots = [];
    let current = 0;
    let timer = null;
    // "stopped" is the visitor's choice; hover and focus only hold rotation for a while.
    let stopped = reduce.matches;
    let hovering = false;
    let focused = false;
    // Lets a routed page remove every listener and timer when it is replaced.
    const life = new AbortController();
    const on = (target, type, handler, options = {}) => target?.addEventListener(type, handler, { ...options, signal: life.signal });

    const seconds = (slide) => {
      const value = Number(slide?.dataset.duration || carousel.dataset.interval);
      return value >= 3 && value <= 60 ? value : 6;
    };
    function schedule() {
      clearTimeout(timer);
      const running = !stopped && slides.length > 1 && carousel.dataset.autoplay !== 'off';
      // Screen readers are told about slide changes only when the carousel is not moving by itself.
      track.setAttribute('aria-live', running && !hovering && !focused ? 'off' : 'polite');
      if (running && !hovering && !focused && !document.hidden) timer = setTimeout(() => goTo(current + 1), seconds(slides[current]) * 1000);
    }

    function goTo(index) {
      if (!slides.length) return;
      current = (index + slides.length) % slides.length;
      slides.forEach((s, i) => {
        const active = i === current;
        s.classList.toggle('is-active', active);
        s.setAttribute('aria-hidden', String(!active));
        s.inert = !active;
      });
      // Fetch the neighbouring pictures early, so a transition never reveals an empty slide.
      for (const step of [1, slides.length - 1]) slides[(current + step) % slides.length].querySelector('img[loading="lazy"]')?.setAttribute('loading', 'eager');
      dots.forEach((d, i) => { if (i === current) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
      // A slide with its own heading shows it in place of the shared one.
      const own = Boolean(slides[current].querySelector('.slide-text'));
      carousel.querySelector('.hero-overlay')?.classList.toggle('is-covered', own); // image-only carousels have none
      schedule();
    }

    function drawPause() {
      if (!pauseBtn) return;
      pauseBtn.hidden = slides.length < 2 || carousel.dataset.autoplay === 'off';
      pauseBtn.classList.toggle('is-paused', stopped);
      pauseBtn.setAttribute('aria-label', stopped ? 'Start automatic slide show' : 'Pause automatic slide show');
    }

    function refresh(start = 0) {
      slides = Array.from(carousel.querySelectorAll('.slide'));
      slides.forEach((s, i) => { s.setAttribute('aria-label', `${i + 1} of ${slides.length}`); });
      dots = slides.map((_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'carousel-dot';
        dot.setAttribute('aria-label', `Show slide ${i + 1} of ${slides.length}`);
        dot.addEventListener('click', () => goTo(i));
        return dot;
      });
      dotsWrap.replaceChildren(...dots);
      const single = slides.length < 2;
      for (const node of [prevBtn, nextBtn, dotsWrap]) node.hidden = single;
      carousel.querySelector('.carousel-controls').hidden = single;
      drawPause();
      goTo(start);
    }

    on(nextBtn, 'click', () => goTo(current + 1));
    on(prevBtn, 'click', () => goTo(current - 1));
    on(pauseBtn, 'click', () => { stopped = !stopped; drawPause(); schedule(); });

    on(carousel, 'pointerenter', (e) => { if (e.pointerType === 'mouse') { hovering = true; schedule(); } });
    on(carousel, 'pointerleave', () => { hovering = false; schedule(); });
    // Only keyboard focus holds the rotation; a mouse or finger press on a control does not.
    on(carousel, 'focusin', (e) => { focused = e.target.matches(':focus-visible') && e.target !== pauseBtn; schedule(); });
    on(carousel, 'focusout', (e) => { if (!carousel.contains(e.relatedTarget)) { focused = false; schedule(); } });

    on(carousel, 'keydown', (e) => {
      if (e.key === 'ArrowRight') goTo(current + 1);
      if (e.key === 'ArrowLeft') goTo(current - 1);
    });

    let touch = null;
    on(carousel, 'touchstart', (e) => { touch = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
    on(carousel, 'touchend', (e) => {
      if (!touch) return;
      const dx = e.changedTouches[0].clientX - touch[0];
      const dy = e.changedTouches[0].clientY - touch[1];
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) goTo(current + (dx < 0 ? 1 : -1));
      touch = null;
    });

    on(document, 'visibilitychange', schedule);
    on(reduce, 'change', () => { stopped = reduce.matches; drawPause(); schedule(); });
    on(document, 'cps:slides-changed', () => refresh());
    refresh();
    return { refresh, index: () => current, destroy: () => { life.abort(); clearTimeout(timer); } };
  }

  /* ---------- Footer year ---------- */
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();
