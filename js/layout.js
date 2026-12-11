/* =========================================================
   Shared layout: site header (with dropdown navigation) and
   footer, rendered from window.CPS_NAV on every page.
   Classic script – must run before script.js.
   ========================================================= */
(() => {
  'use strict';

  const FALLBACK = window.CPS_NAV || [];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LEGACY_APP_ROUTES = {
    'home': '/', 'about': '/about.html',
    'mission and vision': '/about.html#mission',
    'current board of advisors': '/about.html#board', 'timeline': '/about.html#timeline',
    'bulletin': '/bulletin.html', 'news': '/bulletin.html#news', 'announcements': '/bulletin.html#announcements', 'upcoming events': '/events',
    'publication': '/publication', 'research and publication': '/publication', 'about the journal': '/publication', 'kaningningan journal': '/publication',
    'research': '/research', 'insights': '/insights', 'features': '/features',
    'editorial board': '/publication/editorial-board', 'editorial policy': '/publication/editorial-policy',
    'volumes': '/publication/volumes', 'books': '/publication/books',
    'readings': '/insights',
    'videos': '/videos', 'rizal lecture series': '/videos/rizal-lecture-series',
    'kasaysayan at kulturang pilipino': '/videos/kasaysayan-at-kulturang-pilipino',
    'programs': '/programs', 'hamm': '/programs/hamm', 'level up': '/programs/level-up',
  };
  const safeHref = (v, label = '') => {
    const s = String(v ?? '').trim();
    if (!s) return '';
    if (/^(https?:\/\/|mailto:|tel:)/i.test(s)) return s;
    if (s === '/app' || s.startsWith('/app/') || s.startsWith('/app?') || s.startsWith('/app#')) {
      return LEGACY_APP_ROUTES[String(label).trim().toLowerCase()] || '/publication';
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith('//')) return '';
    const path = '/' + s.replace(/^\/+/, '');
    // Readings is now Insights, which has no categories.
    return /^\/readings(?:[/?#]|$)/.test(path) ? '/insights' : path;
  };
  const shown = (list) => (Array.isArray(list) ? list : []).filter((x) => x && !x.hidden && x.label);

  /* CMS menus: hidden and incomplete entries are dropped. Returns null if nothing usable. */
  function clean(menus) {
    menus = window.CPS_UPGRADE_MENUS ? window.CPS_UPGRADE_MENUS(menus) : menus;
    const out = shown(menus).map((g) => {
      const items = shown(g.items).map((i) => ({ label: i.label, href: safeHref(i.href, i.label) })).filter((i) => i.href);
      return { key: g.key || '', label: g.label, href: safeHref(g.href, g.label), items: items.length ? items : null };
    }).filter((g) => g.items || g.href);
    return out.length ? out : null;
  }
  const CACHE = 'cps-navigation';
  const cached = () => {
    try { return JSON.parse(localStorage.getItem(CACHE)); } catch { return null; }
  };
  const previewing = new URLSearchParams(location.search).has('preview');
  // The last menus seen are drawn first, so pages do not flash the built-in ones.
  const saved = previewing ? null : cached();
  let NAV = clean(saved?.menus) || FALLBACK;
  let footerLinks = saved?.footerLinks || [];
  const FILE_MODE = location.protocol === 'file:';
  const CHEVRON = '<svg class="nav-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* Opened straight from disk, root-absolute links can't work; make the static pages' links relative. */
  const url = (href) => (FILE_MODE ? (href.replace(/^\//, '') || 'index.html') : href);
  const pathOf = (href) => href.split('#')[0];

  /* ---------- Templates ---------- */
  function menuHTML() {
    return NAV.map((group) => {
      if (!group.items) {
        return `<li class="nav-item"><a href="${esc(url(group.href))}" class="nav-link" data-nav-key="${esc(group.key)}">${esc(group.label)}</a></li>`;
      }
      const links = group.items
        .map((it) => `<li><a class="dropdown-link" href="${esc(url(it.href))}">${esc(it.label)}</a></li>`)
        .join('');
      const key = esc(group.key);
      return `<li class="nav-item has-dropdown" data-nav-key="${key}">
            <button class="nav-link nav-trigger" type="button" aria-expanded="false" aria-haspopup="true" aria-controls="menu-${key}">${esc(group.label)} ${CHEVRON}</button>
            <ul class="dropdown" id="menu-${key}">${links}</ul>
          </li>`;
    }).join('\n          ');
  }

  const SEARCH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg>';

  function headerHTML() {
    return `<header class="site-header" id="top">
    <div class="container header-inner">
      <a class="brand" href="${url('/')}" aria-label="New Era University, Center for Philippine Studies – Home">
        <img src="${url('/assets/logo.jpg')}" alt="" class="brand-logo" width="60" height="80">
        <span class="brand-text">
          <span class="brand-eyebrow">New Era University</span>
          <span class="brand-title">Center for Philippine Studies</span>
        </span>
      </a>
      <nav class="primary-nav" id="primaryNav" aria-label="Primary">
        <ul class="nav-list">
          ${menuHTML()}
        </ul>
      </nav>
      <div class="header-tools">
        <a class="header-btn search-toggle" id="searchToggle" href="${url('/search')}" role="button" aria-expanded="false" aria-controls="siteSearchPanel" aria-label="Search the website">${SEARCH_ICON}</a>
        <button class="nav-toggle" id="navToggle" type="button" aria-expanded="false" aria-controls="primaryNav" aria-label="Toggle navigation menu">
          <span class="nav-toggle-bar"></span><span class="nav-toggle-bar"></span><span class="nav-toggle-bar"></span>
        </button>
      </div>
      ${document.body.dataset.nav === "admin" ? '<button class="admin-header-signout" id="adminHeaderSignOut" type="button">Sign out</button>' : ""}
    </div>
    <div class="search-panel" id="siteSearchPanel" hidden>
      <div class="container">
        <form class="search-form" action="${url('/search')}" method="get" role="search">
          <label class="visually-hidden" for="headerSearchInput">Search the website</label>
          <span class="search-icon">${SEARCH_ICON}</span>
          <input id="headerSearchInput" class="search-input" type="search" name="q" placeholder="Search articles, books, videos, news…" autocomplete="off" enterkeyhint="search" required>
          <button type="submit" class="search-submit"><span class="search-submit-text">Search</span><span class="search-submit-icon">${SEARCH_ICON}</span></button>
        </form>
      </div>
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
          <p class="footer-about">Research, publications, and programs on Philippine history, culture, and heritage.</p>
          <ul class="footer-social" aria-label="Social media" hidden></ul>
        </div>
      </div>
      <address class="footer-contact">
        <h2>Contact</h2>
        <!-- Defaults until contact details are saved in the admin -->
        <p>No. 9 Central Avenue, New Era, Quezon City, Philippines</p>
        <p><a href="mailto:cps@neu.edu.ph">cps@neu.edu.ph</a></p>
      </address>
    </div>
    <div class="footer-bottom">
      <div class="container">
        <p>&copy; <span id="year">${new Date().getFullYear()}</span> Center for Philippine Studies, New Era University. All rights reserved.</p>
      </div>
    </div>
  </footer>`;
  }

  /* Links chosen in the admin; otherwise the main sections of the menu. */
  function drawFooterLinks() {
    const host = document.querySelector('.footer-inner');
    if (!host) return;
    host.querySelector('.footer-links')?.remove();
    const usable = (list) => list.map((l) => ({ label: l.label, href: safeHref(l.href, l.label) })).filter((l) => l.href);
    let links = usable(shown(footerLinks));
    const chosen = links.length > 0;
    if (!chosen) links = usable(NAV.map((g) => ({ label: g.label, href: g.href || (g.items?.[0]?.href || '').split('#')[0] })));
    if (!links.length) return;
    const title = chosen ? 'Links' : 'Explore';
    const nav = document.createElement('nav');
    nav.className = `footer-links${chosen ? '' : ' footer-links--sections'}`;
    nav.setAttribute('aria-label', 'Footer');
    nav.innerHTML = `<h2>${title}</h2><ul>${links.map((l) => `<li><a href="${esc(url(l.href))}">${esc(l.label)}</a></li>`).join('')}</ul>`;
    host.querySelector('.footer-contact').before(nav);
  }

  /* Called by js/cms-site.js once the published menus arrive. */
  function setMenus(content, { remember = true } = {}) {
    NAV = clean(content?.menus) || FALLBACK;
    footerLinks = content?.footerLinks || [];
    if (remember) { try { localStorage.setItem(CACHE, JSON.stringify({ menus: content?.menus, footerLinks })); } catch { /* cache only */ } }
    const list = document.querySelector('.primary-nav .nav-list');
    if (list) { list.innerHTML = menuHTML(); setActive(); document.dispatchEvent(new CustomEvent('cps:nav-rendered')); }
    drawFooterLinks();
  }

  /* ---------- Active state ----------
     Static pages also set <body data-nav="about">. The host may serve /about.html as /about,
     so both spellings count as the same page. */
  const samePage = (p) => (String(p).replace(/index\.html$/, '').replace(/\.html$/, '').replace(/(.)\/+$/, '$1') || '/');
  let currentPath = '';

  function setActive(pathname) {
    if (pathname) currentPath = pathname;
    const path = samePage(currentPath || location.pathname);
    let currentKey = document.body.dataset.nav || '';
    let best = { len: -1, href: null, exact: false, key: '' };
    let anchored = null;

    NAV.forEach((group) => {
      (group.items || []).forEach((it) => {
        const [base, hash] = it.href.split('#');
        const p = samePage(base);
        const exact = path === p;
        if (p === '/' || !(exact || path.startsWith(`${p}/`))) return;
        if (hash !== undefined) {
          // An in-page link marks its menu; the item itself only when the address names it.
          currentKey = group.key;
          if (exact && location.hash === `#${hash}`) anchored = it.href;
        } else if (p.length > best.len) best = { len: p.length, href: it.href, exact, key: group.key };
      });
    });
    if (best.href) currentKey = best.key;
    // Top-level links and section index pages (/news, /events, /videos, /programs)
    NAV.forEach((g) => { const base = g.href && samePage(g.href.split('#')[0]); if (base && base !== '/' && g.href.startsWith('/') && (path === base || path.startsWith(`${base}/`))) currentKey = g.key; });

    document.querySelectorAll('.dropdown-link').forEach((a) => {
      a.removeAttribute('aria-current');
      a.classList.remove('is-current');
      const href = a.getAttribute('href');
      if (anchored && href === url(anchored)) a.setAttribute('aria-current', 'location');
      else if (best.href && href === url(best.href)) {
        if (best.exact) a.setAttribute('aria-current', 'page'); else a.classList.add('is-current');
      }
    });
    document.querySelectorAll('.nav-trigger').forEach((b) => b.classList.toggle('active', b.closest('.nav-item').dataset.navKey === currentKey));
    document.querySelectorAll('a.nav-link[data-nav-key]').forEach((a) => {
      const on = a.dataset.navKey === 'home' ? path === '/' : a.dataset.navKey === currentKey;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  window.addEventListener('hashchange', () => setActive());

  /* ---------- Render ---------- */
  function renderHeader() {
    const host = document.getElementById('siteHeader');
    if (!host) return;
    host.outerHTML = headerHTML();
    if (FILE_MODE) {
      const note = document.createElement('p');
      note.className = 'file-notice';
      note.textContent = 'Preview mode: the Research and Publication, Videos, Programs and Events pages need the local server (run "node server.js", then open http://localhost:3000).';
      document.getElementById('top').before(note);
    }
    setActive();
  }
  function renderFooter() {
    const host = document.getElementById('siteFooter');
    if (host) {
      host.outerHTML = footerHTML();
      drawFooterLinks();

      // Keep the administrator entry discreet and show it only on the homepage.
      if (document.body.dataset.nav === 'home') {
        const footerBottom = document.querySelector('.footer-bottom .container');
        if (footerBottom) {
          const adminLink = document.createElement('a');
          adminLink.className = 'admin-entry';
          adminLink.href = url('/admin/');
          adminLink.setAttribute('aria-label', 'Administrator login');
          adminLink.title = 'Administrator login';
          adminLink.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3 4.5 6v5.2c0 4.5 3.1 8.2 7.5 9.8 4.4-1.6 7.5-5.3 7.5-9.8V6L12 3Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 11.5v-1a2.5 2.5 0 0 1 5 0v1m-5.5 0h6v4h-6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg><span>Admin</span>';
          adminLink.style.cssText = 'display:inline-flex;align-items:center;gap:.35rem;margin-left:1rem;padding:.25rem .55rem;border:1px solid rgba(255,255,255,.28);border-radius:999px;color:rgba(255,255,255,.78);font-size:.78rem;line-height:1.2;text-decoration:none;vertical-align:middle;transition:color .2s ease,border-color .2s ease;';
          const icon = adminLink.querySelector('svg');
          icon.style.cssText = 'width:14px;height:14px;flex:none;';
          adminLink.addEventListener('mouseenter', () => { adminLink.style.color = '#ffffff'; adminLink.style.borderColor = 'rgba(255,255,255,.7)'; });
          adminLink.addEventListener('mouseleave', () => { adminLink.style.color = 'rgba(255,255,255,.78)'; adminLink.style.borderColor = 'rgba(255,255,255,.28)'; });
          footerBottom.querySelector('p')?.append(' ', adminLink);
        }
      }
    }
  }

  window.CPS_LAYOUT = { setActive, renderHeader, renderFooter, setMenus };
  renderHeader();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderFooter);
  else renderFooter();
})();
