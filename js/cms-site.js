/* Applies CMS settings to the public site: per-image display, menus, site details,
   homepage sections, announcement bar, SEO, contact details, logos and the About page. If nothing has been saved, the HTML is left as is. */
(() => {
  'use strict';
  const phone = window.matchMedia('(max-width: 640px)');
  const applied = new Map();
  const safe = (v) => {
    const s = String(v ?? '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    return /^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith('//') ? '' : `/${s.replace(/^\/+/, '')}`;
  };
  const pct = (v) => (Number.isFinite(Number(v)) ? Math.min(100, Math.max(0, Number(v))) : 50);

  function paint(img, s) {
    const small = phone.matches;
    const useMobile = small && safe(s.mobileSrc);
    if (!img.dataset.desktopSrc) img.dataset.desktopSrc = img.getAttribute('src') || '';
    const wanted = useMobile ? safe(s.mobileSrc) : img.dataset.desktopSrc;
    // A list of sizes would override the phone image, so it is set aside while that is shown.
    if (useMobile && img.hasAttribute('srcset')) { img.dataset.desktopSet = img.getAttribute('srcset'); img.removeAttribute('srcset'); }
    else if (!useMobile && img.dataset.desktopSet) { img.setAttribute('srcset', img.dataset.desktopSet); delete img.dataset.desktopSet; }
    if (img.getAttribute('src') !== wanted) img.setAttribute('src', wanted);
    // "important" so a per-image choice beats the website-wide default rule.
    if (['cover', 'contain', 'scale-down'].includes(s.fit)) img.style.setProperty('object-fit', s.fit, 'important');
    if (s.x !== undefined || useMobile) img.style.setProperty('object-position', useMobile ? `${pct(s.mobileX)}% ${pct(s.mobileY)}%` : `${pct(s.x)}% ${pct(s.y)}%`, 'important');
    const frame = img.parentElement;
    if (!frame || frame.matches('.avatar') || img.matches('.slide-img, .brand-logo, .footer-logo, .hero-logo')) return;
    const ratio = /^\d+ \/ \d+$/.test(s.ratio || '') ? s.ratio : '';
    const width = !small && Number(s.width) >= 40 ? `${Number(s.width)}px` : '';
    const height = !small && Number(s.height) >= 40 ? `${Number(s.height)}px` : '';
    if (!ratio && !s.width && !s.height) return;
    Object.assign(frame.style, { aspectRatio: height ? 'auto' : ratio, maxWidth: width, height, minHeight: ratio || height ? '0' : '', flexBasis: height ? 'auto' : '', marginInline: width ? 'auto' : '', width: width ? '100%' : '' });
    // The chosen shape replaces any built-in height limit, so no blank strip is left under the picture.
    if (ratio || height) { img.style.width = '100%'; img.style.height = '100%'; img.style.maxHeight = 'none'; }
  }
  function applyImage(img, settings) {
    if (!settings || !Object.keys(settings).length) return;
    if (settings.alt) img.alt = settings.alt;
    applied.set(img, settings);
    paint(img, settings);
  }
  window.cpsApplyImage = applyImage;
  phone.addEventListener('change', () => applied.forEach((s, img) => (img.isConnected ? paint(img, s) : applied.delete(img))));

  /* ---------- Images that cannot load ----------
     This runs before other handlers. A broken phone image gives way to the main image. */
  window.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement)) return;
    const s = applied.get(img);
    const small = s && safe(s.mobileSrc);
    if (small && img.getAttribute('src') === small && img.dataset.desktopSrc && img.dataset.desktopSrc !== small) {
      event.stopPropagation();
      const next = { ...s, mobileSrc: '' };
      applied.set(img, next);
      img.style.removeProperty('object-position');
      paint(img, next);
      return;
    }
    // Pictures in article covers and content blocks: no broken-image icon.
    const frame = img.closest('.article-cover, .cms-banner__media, .cms-imagetext__media, .cms-blocks .card-media');
    if (!frame) return;
    if (!frame.closest('.cms-gallery')) { frame.remove(); return; }
    frame.classList.add('is-missing');
    if (img.alt) { frame.setAttribute('role', 'img'); frame.setAttribute('aria-label', img.alt); }
    img.remove();
  }, true);

  const scan = (node) => {
    if (node.nodeType !== 1) return;
    const found = node.matches('img[data-cms-image]') ? [node] : node.querySelectorAll('img[data-cms-image]');
    found.forEach((img) => { try { applyImage(img, JSON.parse(img.dataset.cmsImage)); } catch { /* ignore bad data */ } });
  };
  new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(scan))).observe(document.documentElement, { childList: true, subtree: true });

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  function picture(src, settings, cls, alt) {
    const frame = el('div', cls);
    const img = el('img'); img.src = safe(src); img.alt = settings?.alt || alt || ''; img.loading = 'lazy';
    if (settings) img.dataset.cmsImage = JSON.stringify(settings);
    frame.append(img);
    return frame;
  }

  function contact(c) {
    const social = document.querySelector('.footer-social');
    if (social) {
      const links = (Array.isArray(c.social) ? c.social : []).filter((s) => s?.label && /^https:\/\//i.test(String(s.href || '').trim()));
      social.replaceChildren(...links.map((s) => {
        const item = el('li'); const a = el('a', '', s.label);
        a.href = s.href.trim(); a.target = '_blank'; a.rel = 'noopener noreferrer';
        item.append(a); return item;
      }));
      social.hidden = !links.length;
    }
    const box = document.querySelector('.footer-contact');
    if (!box || !c.address) return;
    const nodes = [el('h2', '', 'Contact'), el('p', '', c.address)];
    for (const [value, href] of [[c.email, `mailto:${c.email}`], [c.phone, `tel:${String(c.phone).replace(/[^+\d]/g, '')}`]]) {
      if (!value) continue;
      const p = el('p'); const a = el('a', '', value); a.href = href; p.append(a); nodes.push(p);
    }
    box.replaceChildren(...nodes);
  }

  function branding(b) {
    for (const [value, settings, selector] of [[b.logo, b.logoSettings, '.brand-logo, .footer-logo'], [b.heroLogo, b.heroLogoSettings, '.hero-logo']]) {
      if (!safe(value)) continue;
      document.querySelectorAll(selector).forEach((img) => {
        const builtIn = img.getAttribute('src');
        img.addEventListener('error', () => { delete img.dataset.desktopSrc; applied.delete(img); img.src = builtIn; }, { once: true }); // a missing logo falls back to the original
        img.src = safe(value); delete img.dataset.desktopSrc; applyImage(img, settings);
      });
    }
  }

  /* Advisors without a usable photo show their initials, so the cards stay even. */
  const initials = (name) => String(name || '').replace(/\b(dr|prof|mr|mrs|ms|atty|engr|hon|rev|fr)\.?\s+/gi, '').split(/[\s,]+/).filter((w) => /^\p{L}/u.test(w)).map((w) => w[0]).filter((c, i, all) => i === 0 || i === all.length - 1).join('').toUpperCase();
  function portrait(m) {
    const fallback = (frame) => { const mark = el('span', 'initials', initials(m.name)); mark.setAttribute('aria-hidden', 'true'); frame.classList.add('is-initials'); frame.replaceChildren(mark); };
    if (!safe(m.photo)) { const frame = el('div', 'card-media card-media--square'); fallback(frame); return frame; }
    const frame = picture(m.photo, m.photoSettings, 'card-media card-media--square', m.name);
    frame.firstChild.addEventListener('error', () => fallback(frame));
    return frame;
  }
  function advisor(m) {
    const node = el('article', 'card');
    const inner = el('div', 'card-body');
    if (m.position) inner.append(el('p', 'card-date', m.position));
    inner.append(el('h3', '', m.name));
    if (m.affiliation) inner.append(el('p', '', m.affiliation));
    node.append(portrait(m), inner);
    return node;
  }
  function milestone(t) {
    const item = el('li', 'timeline__item');
    const box = el('div', 'timeline__card');
    if (t.date) item.append(el('p', 'timeline__date', t.date));
    box.append(el('h3', '', t.title));
    if (t.text) {
      const details = el('div', 'timeline__text');
      details.append(window.cpsBlocks.sanitize(t.text));
      box.append(details);
    }
    if (safe(t.image)) {
      const frame = picture(t.image, t.imageSettings, 'timeline__media', '');
      frame.firstChild.addEventListener('error', () => frame.remove());
      box.append(frame);
    }
    item.append(box);
    return item;
  }

  function about(a) {
    if (document.body.dataset.nav !== 'about' || !a.heading) return;
    const q = (s) => document.querySelector(s);
    const text = (node, value) => { if (node && value !== undefined) node.textContent = value; };
    text(q('.page-hero .lead'), a.lead); text(q('#aboutTitle'), a.heading);
    const copy = q('.about-copy');
    if (copy && a.overview) {
      copy.querySelectorAll('p:not(.eyebrow), .about-overview').forEach((node) => node.remove());
      const overview = el('div', 'about-overview');
      if (Array.isArray(a.overview)) {
        a.overview.forEach((paragraph) => overview.append(el('p', '', String(paragraph ?? ''))));
      } else {
        overview.append(window.cpsBlocks.sanitize(a.overview));
      }
      copy.append(overview);
    }
    if (a.pillars) document.querySelectorAll('.pillar').forEach((node, i) => { node.hidden = !a.pillars[i]; if (a.pillars[i]) { text(node.querySelector('h3'), a.pillars[i].title); text(node.querySelector('p'), a.pillars[i].text || ''); } });
    const mv = document.querySelectorAll('.mv-card p');
    [a.mission, a.vision].forEach((value, i) => {
      const node = mv[i];
      if (!node || value === undefined) return;
      const content = window.cpsBlocks.sanitize(value);
      const wrapper = document.createElement('div');
      wrapper.className = node.className;
      wrapper.append(content);
      node.replaceWith(wrapper);
    });
    const list = (id, rows, wrap, build) => {
      const container = q(`#${id} .container`);
      if (!container || !rows?.length) return;
      container.querySelectorAll('.empty-card, .cards, .timeline, .goals-list').forEach((n) => n.remove());
      wrap.append(...rows.map(build)); container.append(wrap);
    };
    list('goals', a.goals, el('ol', 'goals-list'), (goal, index) => {
      const item = el('li', 'goals-list__item');
      const number = el('span', 'goals-list__number', String(index + 1).padStart(2, '0'));
      const body = el('div', 'goals-list__text');
      body.append(window.cpsBlocks.sanitize(goal.text || ''));
      item.append(number, body);
      return item;
    });
    list('board', a.board, el('div', 'cards cards--people'), advisor);
    list('timeline', a.timeline, el('ol', 'timeline'), milestone);
    q('#main .cms-blocks-section')?.remove();
    const extra = window.cpsBlocks?.render(a.blocks);
    if (extra?.childElementCount) { const section = el('section', 'section cms-blocks-section'); const box = el('div', 'container'); box.append(extra); section.append(box); q('#main').append(section); }
  }

  function siteInfo(s) {
    const set = (selector, value) => { if (value) document.querySelectorAll(selector).forEach((n) => { n.textContent = value; }); };
    set('.brand-title, .footer-name', s.name);
    set('.brand-eyebrow, .footer-sub', s.university);
    set('.footer-about', s.description);
    if (s.name && s.university) document.querySelector('.brand')?.setAttribute('aria-label', `${s.university}, ${s.name} – Home`);
    const year = document.getElementById('year');
    if (s.copyright && year?.nextSibling) year.nextSibling.textContent = ` ${s.copyright}`;
  }

  function navigation(n) { window.CPS_LAYOUT?.setMenus(n, { remember: !preview }); }

  function homepage(c) {
    if (document.body.dataset.nav !== 'home') return;
    const q = (s) => document.querySelector(s);
    const text = (s, value) => { const node = q(s); if (node && value) node.textContent = value; };
    text('.hero-overlay .hero-title', c.heroTitle); text('.hero-overlay .hero-tagline', c.heroTagline);
    const cta = q('.hero-overlay .btn-hero');
    if (cta) { text('.hero-overlay .btn-hero', c.heroButtonLabel); if (safe(c.heroButtonLink)) cta.href = safe(c.heroButtonLink); cta.hidden = Boolean(c.hideHeroButton); cta.style.display = c.hideHeroButton ? 'none' : ''; }
    /* At a glance: only shown when the admin has entered figures (no numbers are built in) */
    const glance = q('#glance');
    if (glance) {
      const rows = (Array.isArray(c.stats) ? c.stats : []).filter((r) => r && r.value && r.label && !r.hidden);
      const show = rows.length >= 2 && !c.hideStats;
      glance.classList.toggle('cms-hidden', !show);
      if (show) q('#glanceList').replaceChildren(...rows.slice(0, 6).map((r) => { const li = el('li'); li.append(el('strong', '', r.value), el('span', '', r.label)); return li; }));
    }
    const oldIntroTitle = 'Philippine history, culture and heritage, studied and shared';
    const oldIntroText = 'The Center for Philippine Studies of New Era University carries out research, publishes scholarship, and runs programs that deepen understanding of the Philippines and its people.';
    text('#introTitle', c.introTitle === oldIntroTitle ? 'Research and publications on Philippine history and culture' : c.introTitle);
    text('#introText', c.introText === oldIntroText ? 'Explore research, scholarly publications, and resources that deepen understanding of Philippine history, culture, and society.' : c.introText);
    const eyebrow = q('#intro .eyebrow');
    if (eyebrow) eyebrow.textContent = c.introEyebrow && c.introEyebrow !== 'About the Center' ? c.introEyebrow : 'Research and Publication';
    const introImage = q('#introImage');
    if (introImage) {
      const imageSrc = safe(c.introImage);
      introImage.hidden = !imageSrc;
      if (imageSrc) { introImage.src = imageSrc; introImage.alt = c.introImageSettings?.alt || 'Research and Publication'; window.cpsApplyImage?.(introImage, c.introImageSettings); }
      else introImage.removeAttribute('src');
    }
    const more = q('#introLink'); if (more) {
      const oldLabel = c.introLinkLabel === 'Learn more about the Center';
      if (c.introLinkLabel && !oldLabel) more.firstChild.textContent = `${c.introLinkLabel} `;
      else more.firstChild.textContent = 'Explore Research and Publication ';
      const destination = safe(c.introLink);
      more.href = !destination || /^\/(?:about(?:\.html)?)(?:[?#].*)?$/.test(destination) ? '/publication' : destination;
      more.hidden = Boolean(c.hideIntroLink);
    }
    q('#intro')?.classList.toggle('cms-hidden', Boolean(c.hideIntro));
    text('#bulletinTitle', c.bulletinTitle); text('#bulletin .eyebrow', c.bulletinEyebrow);
    text('#eventsTitle', c.eventsTitle); text('#events .eyebrow', c.eventsEyebrow);
    for (const [selector, hidden] of [['#home', c.hideCarousel], ['#bulletin', c.hideBulletin], ['#events', c.hideEvents], ['.section--content', c.hideBulletin && c.hideEvents]]) q(selector)?.classList.toggle('cms-hidden', Boolean(hidden));
    q('.content-layout')?.classList.toggle('is-single', Boolean(c.hideBulletin || c.hideEvents));
  }

  const localDay = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  function announcement(a) {
    document.querySelector('.site-announcement')?.remove();
    const today = localDay();
    if (!a.enabled || !a.message || (a.startDate && today < a.startDate) || (a.endDate && today > a.endDate)) return;
    const mark = `${a.message}|${a.link || ''}`;
    try { if (a.dismissible && sessionStorage.getItem('cps-announcement-closed') === mark) return; } catch { /* show it */ }
    const bar = el('div', 'site-announcement'); bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Announcement');
    const box = el('div', 'container'); box.append(el('p', '', a.message));
    if (safe(a.link)) { const link = el('a', '', a.linkLabel || 'Learn more'); link.href = safe(a.link); box.append(link); }
    if (a.dismissible) {
      const close = el('button', '', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close announcement');
      close.addEventListener('click', () => { try { sessionStorage.setItem('cps-announcement-closed', mark); } catch { /* closes for this page */ } bar.remove(); });
      box.append(close);
    }
    bar.append(box);
    document.querySelector('.site-header')?.before(bar);
  }

  /* ---------- SEO ---------- */
  let seoDoc = null;
  const keyOf = (path) => (String(path || '').trim().replace(/index\.html$/, '').replace(/\.html$/, '').replace(/(.)\/+$/, '$1') || '/');
  const initialDescription = document.head.querySelector('meta[name="description"]')?.content || '';
  const SHARE_IMAGE = '/assets/share.jpg'; // used when neither the page nor the SEO settings name one
  function meta(attr, name, value) {
    let node = document.head.querySelector(`meta[${attr}="${name}"]`);
    if (!value) { node?.remove(); return; }
    if (!node) { node = document.createElement('meta'); node.setAttribute(attr, name); document.head.append(node); }
    node.content = value;
  }
  /* A tidy, single-line summary for search results and link previews. */
  const summarise = (text) => {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    return s.length > 160 ? `${s.slice(0, 157).replace(/\s+\S*$/, '')}…` : s;
  };
  /* The address search engines should keep: no query, no #section, one spelling per page. */
  function canonical(wanted) {
    let node = document.head.querySelector('link[rel="canonical"]');
    if (!wanted) { node?.remove(); return; }
    if (!node) { node = document.createElement('link'); node.rel = 'canonical'; document.head.append(node); }
    node.href = location.origin + (location.pathname.replace(/index\.html$/, '').replace(/(.)\/+$/, '$1') || '/');
  }
  /* Runs on load, again once the saved settings arrive, and after each routed page.
     js/router.js sets the title and window.cpsPageMeta first. Saved SEO settings win. */
  function applySeo() {
    const page = window.cpsPageMeta || (document.querySelector('main > .error-page') ? { notFound: true } : {});
    const rule = (seoDoc?.pages || []).find((r) => keyOf(r.path) === keyOf(location.pathname)) || {};
    if (rule.title) document.title = rule.title;
    const description = rule.description || summarise(page.description) || initialDescription;
    const image = safe(rule.shareImage || page.image || seoDoc?.shareImage) || SHARE_IMAGE;
    meta('name', 'description', description);
    meta('property', 'og:site_name', 'Center for Philippine Studies');
    meta('property', 'og:title', document.title);
    meta('property', 'og:description', description);
    meta('property', 'og:type', page.type || 'website');
    meta('property', 'og:url', page.notFound ? '' : location.origin + location.pathname);
    meta('property', 'og:image', new URL(image, location.origin).href);
    meta('name', 'twitter:card', 'summary_large_image');
    canonical(!page.notFound);
    document.head.querySelector('meta[name="robots"][data-cms]')?.remove();
    if (seoDoc?.hideSite || rule.noindex) {
      const robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex'; robots.dataset.cms = ''; document.head.append(robots);
    }
  }
  window.cpsApplySeo = applySeo;
  function seo(s) { seoDoc = s; applySeo(); }
  // The routed shell waits for the router; other pages are ready now.
  if (!document.getElementById('app')) applySeo();

  let moved = false;
  for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown']) window.addEventListener(type, () => { moved = true; }, { once: true, passive: true });
  window.cpsRealign = () => {
    if (moved || !location.hash) return;
    const target = document.getElementById(location.hash.slice(1));
    if (target && !target.hidden) target.scrollIntoView({ behavior: 'instant', block: 'start' });
  };

  const db = window.cpsSupabase;
  if (!db) return;
  const preview = new URLSearchParams(location.search).has('preview');
  const previewDoc = (key) => { if (!preview) return null; try { return JSON.parse(sessionStorage.getItem(`cps-preview:${key}`)); } catch { return null; } };
  async function load() {
    // Order matters: menus are redrawn before the brand names and logos are applied.
    const handlers = { navigation, 'site-info': siteInfo, contact, branding, about, homepage, announcement, seo };
    const only = { about: 'about', homepage: 'home' };
    const keys = Object.keys(handlers).filter((k) => !only[k] || document.body.dataset.nav === only[k]);
    const { data, error } = await db.from('site_content').select('content_key,content').in('content_key', keys);
    if (error) console.warn('Could not load website settings:', error.message);
    const found = new Map((data || []).map((r) => [r.content_key, r.content]));
    for (const key of keys) { const content = previewDoc(key) || found.get(key); if (content) { try { handlers[key](content); } catch (e) { console.warn('Could not apply setting', key, e); } } }
    if (document.body.dataset.nav === 'about') window.cpsRealign();
  }
  const start = () => load().catch((e) => console.warn('Could not load website settings:', e));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
