/* Content blocks: the ONLY code that turns saved blocks into page elements.
   Used by the public site and the admin previews. Rich text is rebuilt from an
   allow-list on every render, so stored HTML is never trusted. */
(() => {
  'use strict';
  const TAGS = new Set(['p', 'h2', 'h3', 'h4', 'strong', 'em', 'a', 'ul', 'ol', 'li', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'br']);
  const RENAME = { b: 'strong', i: 'em', div: 'p', h1: 'h2', h5: 'h4', h6: 'h4' };
  const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript', 'svg', 'math', 'form', 'input', 'button', 'select', 'textarea', 'link', 'meta', 'base', 'title']);

  function safeHref(value) {
    const s = String(value ?? '').replace(/[\u0000- \u007f-\u009f]/g, '');
    if (!s || s.startsWith('//') || s.includes('\\')) return '';
    if (/^(https?:|mailto:|tel:)/i.test(s) || s.startsWith('#')) return s;
    return /^[a-z][a-z0-9+.-]*:/i.test(s) ? '' : `/${s.replace(/^\/+/, '')}`;
  }
  const safeSrc = (value) => { const s = safeHref(value); return /^(https?:|\/)/i.test(s) ? s : ''; };

  /** Returns a DocumentFragment containing only allowed elements. */
  function sanitize(html) {
    // DOMParser documents are inert: nothing runs or loads while parsing.
    const source = new DOMParser().parseFromString(String(html ?? ''), 'text/html').body;
    const copy = (from, into, depth) => {
      for (const node of from.childNodes) {
        if (node.nodeType === 3) { into.append(document.createTextNode(node.nodeValue)); continue; }
        if (node.nodeType !== 1 || depth > 20) continue;
        const raw = node.localName;
        if (DROP.has(raw)) continue;
        const tag = RENAME[raw] || raw;
        if (!TAGS.has(tag)) { copy(node, into, depth + 1); continue; }
        const out = document.createElement(tag);
        if (tag === 'a') {
          const href = safeHref(node.getAttribute('href'));
          if (!href) { copy(node, into, depth + 1); continue; }
          out.setAttribute('href', href);
          if (/^https?:/i.test(href)) out.setAttribute('rel', 'noopener noreferrer');
        }
        copy(node, out, depth + 1);
        into.append(out);
      }
    };
    const fragment = document.createDocumentFragment();
    copy(source, fragment, 0);
    return fragment;
  }
  function sanitizeToString(html) {
    const box = document.createElement('div');
    box.append(sanitize(html));
    return box.textContent.trim() || box.querySelector('table') ? box.innerHTML : '';
  }

  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(Boolean)); return n; };
  const text = (tag, value, cls) => (value ? el(tag, cls, document.createTextNode(String(value))) : null);
  const rich = (html) => { const box = el('div', 'cms-rich', sanitize(html)); box.querySelectorAll('table').forEach((t) => { const wrap = el('div', 'cms-table'); t.replaceWith(wrap); wrap.append(t); }); return box; };
  function picture(src, settings, cls, alt = '') {
    const url = safeSrc(src);
    if (!url) return null;
    const img = el('img');
    img.src = url; img.alt = settings?.alt || alt; img.loading = 'lazy';
    if (settings && Object.keys(settings).length) img.dataset.cmsImage = JSON.stringify(settings);
    return el('div', cls, img);
  }
  function link(label, url, cls) {
    const href = safeHref(url);
    if (!label || !href) return null;
    const a = text('a', label, cls); a.href = href;
    return a;
  }
  const items = (b) => (Array.isArray(b.items) ? b.items : []);

  const BUILD = {
    richtext: (b) => rich(b.html),
    banner: (b) => el('div', 'cms-banner', picture(b.image, b.imageSettings, 'cms-banner__media'),
      el('div', 'cms-banner__body', text('h2', b.heading), text('p', b.text), link(b.buttonLabel, b.buttonUrl, 'btn btn-primary'))),
    cards: (b) => el('div', 'cards cards--people', ...items(b).map((c) => el('article', 'card',
      picture(c.image, c.imageSettings, 'card-media', c.title),
      el('div', 'card-body', text('h3', c.title), text('p', c.text), link(c.linkLabel || 'Read more', c.url, 'card-link'))))),
    callout: (b) => el('aside', `cms-callout cms-callout--${b.tone === 'important' ? 'important' : 'info'}`, text('h3', b.heading), rich(b.html)),
    gallery: (b) => el('div', 'cms-gallery', ...items(b).filter((g) => safeSrc(g.image)).map((g) => el('figure', '',
      picture(g.image, g.imageSettings, 'card-media card-media--wide', g.caption), text('figcaption', g.caption)))),
    imagetext: (b) => el('div', `cms-imagetext${b.side === 'right' ? ' cms-imagetext--right' : ''}`,
      picture(b.image, b.imageSettings, 'cms-imagetext__media'), el('div', '', text('h3', b.heading), rich(b.html))),
    fields: (b) => el('div', '', text('h3', b.heading), el('dl', 'meta-list', ...items(b).filter((f) => f.label && f.value).map((f) => el('div', '', text('dt', f.label), text('dd', f.value))))),
  };
  const pick = (value, allowed) => (allowed.includes(value) ? value : allowed[0]);

  function render(blocks) {
    const host = el('div', 'cms-blocks');
    for (const b of Array.isArray(blocks) ? blocks : []) {
      if (!b || !Object.hasOwn(BUILD, b.type) || b.visibility === 'hidden') continue;
      host.append(el('div', `cms-block cms-space-${pick(b.spacing, ['normal', 'none', 'large'])} cms-align-${pick(b.align, ['left', 'center', 'right'])} cms-show-${pick(b.visibility, ['all', 'desktop', 'mobile'])}`, BUILD[b.type](b)));
    }
    return host;
  }
  const html = (blocks) => { const node = render(blocks); return node.childElementCount ? node.outerHTML : ''; };

  window.cpsBlocks = { render, html, sanitize, sanitizeToString, safeHref };
})();
