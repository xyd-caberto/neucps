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

  /** "90", "90s" or "1m30s" as seconds; 0 if it is none of these. */
  function seconds(value) {
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(String(value || ''));
    return m ? (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0) : 0;
  }
  /** The player address for a YouTube or Vimeo link; '' for anything else.
      An address that is already a player keeps its options (playlist, start time, captions…). */
  function videoEmbed(value) {
    let url;
    try { url = new URL(String(value ?? '').trim()); } catch { return ''; }
    if (url.protocol !== 'https:') return '';
    const host = url.hostname.replace(/^(www|m)\./, '');
    const parts = url.pathname.split('/').filter(Boolean);
    const asGiven = `https://${url.hostname}${url.pathname}${url.search}`;
    const youtube = (id, options) => `https://www.youtube-nocookie.com/embed/${id}${options.size ? `?${options}` : ''}`;
    if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const list = url.searchParams.get('list') || '';
      const isPlayer = host !== 'youtu.be' && parts[0] === 'embed';
      if (isPlayer && parts[1] === 'videoseries') return /^[\w-]+$/.test(list) ? asGiven : '';
      if (host !== 'youtu.be' && parts[0] === 'playlist') return /^[\w-]+$/.test(list) ? youtube('videoseries', new URLSearchParams({ list })) : '';
      const id = host === 'youtu.be' ? parts[0] : parts[0] === 'watch' ? url.searchParams.get('v') : (['embed', 'shorts', 'live'].includes(parts[0]) ? parts[1] : '');
      if (!/^[\w-]{11}$/.test(id || '')) return '';
      if (isPlayer) return asGiven;
      const start = seconds(url.searchParams.get('start') || url.searchParams.get('t'));
      return youtube(id, new URLSearchParams(start ? { start } : {}));
    }
    if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return '';
    if (host === 'player.vimeo.com') return parts[0] === 'video' && /^\d+$/.test(parts[1] || '') ? asGiven : '';
    const [number, key] = parts;
    if (!/^\d+$/.test(number || '')) return '';
    return `https://player.vimeo.com/video/${number}${/^[a-z0-9]+$/i.test(key || '') ? `?h=${key}` : ''}`;
  }

  function video(b) {
    const embed = videoEmbed(b.url);
    const file = safeSrc(b.video);
    let player = null;
    if (embed) {
      const frame = el('iframe');
      for (const [name, v] of [['src', embed], ['title', b.caption || 'Embedded video'], ['loading', 'lazy'], ['allowfullscreen', ''], ['referrerpolicy', 'strict-origin-when-cross-origin'], ['allow', 'accelerometer; encrypted-media; picture-in-picture; fullscreen']]) frame.setAttribute(name, v);
      player = el('div', 'video-frame', frame);
    } else if (file) {
      const tag = el('video'); tag.setAttribute('controls', ''); tag.setAttribute('preload', 'metadata'); tag.setAttribute('src', file);
      if (b.caption) tag.setAttribute('aria-label', b.caption);
      player = el('div', 'video-frame', tag);
    } else player = link('Watch video', b.url, 'btn btn-outline'); // other sites open as a link
    return player ? el('figure', 'cms-video', player, text('figcaption', b.caption)) : el('div');
  }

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
    video,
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

  window.cpsBlocks = { render, html, sanitize, sanitizeToString, safeHref, videoEmbed };
})();
