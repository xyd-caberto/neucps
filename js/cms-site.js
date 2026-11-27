/* Applies CMS settings to the public site: per-image display, contact details,
   logos and the About page. If nothing has been saved, the HTML is left as is. */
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
    if (img.getAttribute('src') !== wanted) img.setAttribute('src', wanted);
    // "important" so a per-image choice beats the website-wide default rule.
    if (['cover', 'contain', 'scale-down'].includes(s.fit)) img.style.setProperty('object-fit', s.fit, 'important');
    if (s.x !== undefined || useMobile) img.style.setProperty('object-position', useMobile ? `${pct(s.mobileX)}% ${pct(s.mobileY)}%` : `${pct(s.x)}% ${pct(s.y)}%`, 'important');
    const frame = img.parentElement;
    if (!frame || img.matches('.slide-img, .brand-logo, .footer-logo, .hero-logo')) return;
    const ratio = /^\d+ \/ \d+$/.test(s.ratio || '') ? s.ratio : '';
    const width = !small && Number(s.width) >= 40 ? `${Number(s.width)}px` : '';
    const height = !small && Number(s.height) >= 40 ? `${Number(s.height)}px` : '';
    if (!ratio && !s.width && !s.height) return;
    Object.assign(frame.style, { aspectRatio: height ? 'auto' : ratio, maxWidth: width, height, minHeight: ratio || height ? '0' : '', flexBasis: height ? 'auto' : '', marginInline: width ? 'auto' : '', width: width ? '100%' : '' });
    if (ratio || height) { img.style.width = '100%'; img.style.height = '100%'; }
  }
  function applyImage(img, settings) {
    if (!settings || !Object.keys(settings).length) return;
    if (settings.alt) img.alt = settings.alt;
    applied.set(img, settings);
    paint(img, settings);
  }
  window.cpsApplyImage = applyImage;
  phone.addEventListener('change', () => applied.forEach((s, img) => (img.isConnected ? paint(img, s) : applied.delete(img))));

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
      document.querySelectorAll(selector).forEach((img) => { img.src = safe(value); delete img.dataset.desktopSrc; applyImage(img, settings); });
    }
  }

  function about(a) {
    if (document.body.dataset.nav !== 'about' || !a.heading) return;
    const q = (s) => document.querySelector(s);
    const text = (node, value) => { if (node && value !== undefined) node.textContent = value; };
    text(q('.page-hero .lead'), a.lead); text(q('#aboutTitle'), a.heading);
    const copy = q('.about-copy');
    if (copy && a.overview) { copy.querySelectorAll('p:not(.eyebrow)').forEach((p) => p.remove()); copy.append(...a.overview.map((t) => el('p', '', t))); }
    if (a.pillars) document.querySelectorAll('.pillar').forEach((node, i) => { node.hidden = !a.pillars[i]; if (a.pillars[i]) { text(node.querySelector('h3'), a.pillars[i].title); text(node.querySelector('p'), a.pillars[i].text || ''); } });
    const mv = document.querySelectorAll('.mv-card p');
    text(mv[0], a.mission); text(mv[1], a.vision);
    const list = (id, rows, build) => {
      const container = q(`#${id} .container`);
      if (!container || !rows?.length) return;
      container.querySelectorAll('.empty-card, .cards, .article-list').forEach((n) => n.remove());
      const wrap = el('div', 'cards cards--people'); wrap.append(...rows.map(build)); container.append(wrap);
    };
    const card = (image, settings, kind, alt, kicker, title, body) => {
      const node = el('article', 'card');
      if (safe(image)) node.append(picture(image, settings, `card-media card-media--${kind}`, alt));
      const inner = el('div', 'card-body');
      if (kicker) inner.append(el('p', 'card-date', kicker));
      inner.append(el('h3', '', title));
      if (body) inner.append(el('p', '', body));
      node.append(inner); return node;
    };
    list('board', a.board, (m) => card(m.photo, m.photoSettings, 'square', m.name, m.position, m.name, m.affiliation));
    list('timeline', a.timeline, (t) => card(t.image, t.imageSettings, 'thumb', '', t.date, t.title, t.text));
    q('#main .cms-blocks-section')?.remove();
    const extra = window.cpsBlocks?.render(a.blocks);
    if (extra?.childElementCount) { const section = el('section', 'section cms-blocks-section'); const box = el('div', 'container'); box.append(extra); section.append(box); q('#main').append(section); }
  }

  const db = window.cpsSupabase;
  if (!db) return;
  const preview = new URLSearchParams(location.search).has('preview');
  const previewDoc = (key) => { if (!preview) return null; try { return JSON.parse(sessionStorage.getItem(`cps-preview:${key}`)); } catch { return null; } };
  async function load() {
    const handlers = { contact, branding, about };
    const keys = Object.keys(handlers).filter((k) => k !== 'about' || document.body.dataset.nav === 'about');
    const { data, error } = await db.from('site_content').select('content_key,content').in('content_key', keys);
    if (error) console.warn('Could not load website settings:', error.message);
    const found = new Map((data || []).map((r) => [r.content_key, r.content]));
    for (const key of keys) { const content = previewDoc(key) || found.get(key); if (content) handlers[key](content); }
  }
  const start = () => load().catch((e) => console.warn('Could not load website settings:', e));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
