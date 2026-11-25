/* =========================================================
   Shared layout: site header (with dropdown navigation) and
   footer, rendered from window.CPS_NAV on every page.
   Classic script – must run before script.js.
   ========================================================= */
(() => {
  'use strict';

  const NAV = window.CPS_NAV || [];
  const FILE_MODE = location.protocol === 'file:';
  const CHEVRON = '<svg class="nav-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* Opened straight from disk, root-absolute links can't work; make the static pages' links relative. */
  const url = (href) => (FILE_MODE ? (href.replace(/^\//, '') || 'index.html') : href);
  const pathOf = (href) => href.split('#')[0];

  /* ---------- Templates ---------- */
  function headerHTML() {
    const items = NAV.map((group) => {
      if (!group.items) {
        return `<li class="nav-item"><a href="${url(group.href)}" class="nav-link" data-nav-key="${group.key}">${group.label}</a></li>`;
      }
      const links = group.items
        .map((it) => `<li><a class="dropdown-link" href="${url(it.href)}">${it.label}</a></li>`)
        .join('');
      return `<li class="nav-item has-dropdown" data-nav-key="${group.key}">
            <button class="nav-link nav-trigger" type="button" aria-expanded="false" aria-haspopup="true" aria-controls="menu-${group.key}">${group.label} ${CHEVRON}</button>
            <ul class="dropdown" id="menu-${group.key}">${links}</ul>
          </li>`;
    }).join('\n          ');

    return `<header class="site-header" id="top">
    <div class="container header-inner">
      <a class="brand" href="${url('/')}" aria-label="New Era University, Center for Philippine Studies – Home">
        <img src="${url('/assets/logo.jpg')}" alt="" class="brand-logo" width="60" height="80">
        <span class="brand-text">
          <span class="brand-eyebrow">New Era University</span>
          <span class="brand-title">Center for Philippine Studies</span>
        </span>
      </a>
      <button class="nav-toggle" id="navToggle" aria-expanded="false" aria-controls="primaryNav" aria-label="Toggle navigation menu">
        <span class="nav-toggle-bar"></span><span class="nav-toggle-bar"></span><span class="nav-toggle-bar"></span>
      </button>
      <nav class="primary-nav" id="primaryNav" aria-label="Primary">
        <ul class="nav-list">
          ${items}
        </ul>
      </nav>
    </div>
  </header>`;
  }

  function footerHTML() {
    return `<footer class="site-footer">
    <div class="container footer-inner">
      <div class="footer-brand">
        <img src="${url('/assets/logo.jpg')}" alt="Center for Philippine Studies logo" class="footer-logo" width="60" height="80" loading="lazy">
        <div>
          <p class="footer-name">Center for Philippine Studies</p>
          <p class="footer-sub">New Era University</p>
        </div>
      </div>
      <address class="footer-contact">
        <h2>Contact</h2>
        <!-- Replace with the Center's official contact details -->
        <p>No. 9 Central Avenue, New Era, Quezon City, Philippines</p>
        <p><a href="mailto:cps@neu.edu.ph">cps@neu.edu.ph</a></p>
        <p><a href="tel:+630000000000">+63 (00) 000-0000</a></p>
      </address>
    </div>
    <div class="footer-bottom">
      <div class="container">
        <p>&copy; <span id="year">${new Date().getFullYear()}</span> Center for Philippine Studies, New Era University. All rights reserved.</p>
      </div>
    </div>
  </footer>`;
  }

  /* ---------- Active state ----------
     Static pages set <body data-nav="about">. Routed pages call setActive(pathname). */
  function setActive(pathname) {
    const path = pathname || location.pathname;
    const bodyKey = document.body.dataset.nav || '';
    let currentKey = bodyKey;
    let best = { len: -1, link: null, exact: false };

    NAV.forEach((group) => {
      (group.items || []).forEach((it) => {
        if (it.href.includes('#')) return;
        const p = pathOf(it.href);
        const exact = path === p;
        if ((exact || path.startsWith(p + '/')) && p.length > best.len) best = { len: p.length, link: it.href, exact, key: group.key };
      });
    });
    if (best.link) currentKey = best.key;
    // Section index pages (/readings, /videos, /programs)
    NAV.forEach((g) => { if (g.href && g.href !== '/' && (path === g.href || path.startsWith(g.href + '/'))) currentKey = g.key; });

    document.querySelectorAll('.dropdown-link').forEach((a) => {
      a.removeAttribute('aria-current');
      a.classList.remove('is-current');
      if (best.link && a.getAttribute('href') === url(best.link)) {
        if (best.exact) a.setAttribute('aria-current', 'page'); else a.classList.add('is-current');
      }
    });
    document.querySelectorAll('.nav-trigger').forEach((b) => b.classList.toggle('active', b.closest('.nav-item').dataset.navKey === currentKey));
    document.querySelectorAll('a.nav-link[data-nav-key]').forEach((a) => {
      const on = a.dataset.navKey === 'home' ? (path === '/' || path === '/index.html') : a.dataset.navKey === currentKey;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  /* ---------- Render ---------- */
  function renderHeader() {
    const host = document.getElementById('siteHeader');
    if (!host) return;
    host.outerHTML = headerHTML();
    if (FILE_MODE) {
      const note = document.createElement('p');
      note.className = 'file-notice';
      note.textContent = 'Preview mode: the Publication, Readings, Videos and Programs pages need the local server (run "node server.js", then open http://localhost:3000).';
      document.getElementById('top').before(note);
    }
    setActive();
  }
  function renderFooter() {
    const host = document.getElementById('siteFooter');
    if (host) host.outerHTML = footerHTML();
  }

  window.CPS_LAYOUT = { setActive, renderHeader, renderFooter };
  renderHeader();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderFooter);
  else renderFooter();
})();
