/* =========================================================
   Reusable UI components (return HTML strings).
   Every piece of content is escaped before it reaches the page.
   ========================================================= */

export const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Accepts site paths ("/assets/x.jpg", "assets/x.jpg") and http(s) URLs; rejects anything else. */
export function safeUrl(value, { httpsOnly = false } = {}) {
  const s = String(value ?? '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return httpsOnly && !/^https:\/\//i.test(s) ? '' : s;
  if (httpsOnly || /^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith('//')) return '';
  return '/' + s.replace(/^\/+/, '');
}

export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });
}
export const yearOf = (iso) => (/^\d{4}/.test(iso || '') ? iso.slice(0, 4) : '');

const svg = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
export const ICON = {
  play: svg('<path d="M8 5v14l11-7z" fill="currentColor"/>'),
  doc: svg('<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>'),
  person: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>'),
  download: svg('<path d="M12 3v12M7 11l5 5 5-5M5 21h14"/>'),
  external: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'),
};

/** CMS content blocks (see js/blocks.js). */
export const blocks = (list) => window.cpsBlocks?.html(list) || '';

/* ---------- Media (cover / thumbnail / photo) ---------- */
const imageAttr = (settings) => (settings && Object.keys(settings).length ? ` data-cms-image="${esc(JSON.stringify(settings))}"` : '');

export function media({ src, alt = '', label = 'Image placeholder', kind = 'thumb', badge = false, play = false, settings }) {
  const url = safeUrl(src);
  const inner = url
    ? `<img src="${esc(url)}" alt="${esc(settings?.alt || alt)}" loading="lazy" data-ph="${esc(label)}"${imageAttr(settings)}>`
    : `<span class="placeholder-label">${esc(label)}</span>`;
  return `<div class="card-media card-media--${kind}${play ? ' card-media--play' : ''}${url ? '' : ' is-placeholder'}">${inner}${badge ? '<span class="badge-ph">Placeholder</span>' : ''}${play ? `<span class="play-badge">${ICON.play}</span>` : ''}</div>`;
}

/* ---------- Card + grid ---------- */
export function card({ href, external = false, media: m, kicker, title, meta, text, cta, flash = false, search = '', year = '' }) {
  const link = href && cta
    ? `<a class="card-link" href="${esc(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(cta)} <span aria-hidden="true">→</span></a>`
    : '';
  return `<article class="card${link ? ' card--link' : ''} reveal${flash ? ' reveal--flash' : ''}"${search ? ` data-search="${esc(search.toLowerCase())}"` : ''}${year ? ` data-year="${esc(year)}"` : ''}>
      ${m ? media(m) : ''}
      <div class="card-body">
        ${kicker ? `<p class="card-date">${esc(kicker)}</p>` : ''}
        <h3>${esc(title)}</h3>
        ${meta ? `<p class="card-meta">${esc(meta)}</p>` : ''}
        ${text ? `<p>${esc(text)}</p>` : ''}
        ${link}
      </div>
    </article>`;
}
export const grid = (cards, kind = 'thumb') => `<div class="cards cards--${kind}">${cards.join('')}</div>`;

/* ---------- Page structure ---------- */
export function pageHero({ title, lead, crumbs = [] }) {
  const trail = [{ label: 'Home', href: '/' }, ...crumbs]
    .map((c, i, all) => (i === all.length - 1 && !c.href
      ? `<span aria-current="page">${esc(c.label)}</span>`
      : `<a href="${esc(c.href)}">${esc(c.label)}</a>`))
    .join('<span aria-hidden="true">/</span>');
  return `<section class="page-hero" aria-labelledby="pageTitle">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">${trail}</nav>
        <h1 id="pageTitle" tabindex="-1">${esc(title)}</h1>
        ${lead ? `<p class="lead">${esc(lead)}</p>` : ''}
      </div>
    </section>`;
}

export function section({ id, eyebrow, title, body, alt = false }) {
  return `<section class="section page-section${alt ? ' section--alt' : ''}"${id ? ` id="${esc(id)}" aria-labelledby="${esc(id)}Title"` : ''}>
      <div class="container">
        ${title ? `<header class="section-head"><div>${eyebrow ? `<p class="eyebrow eyebrow--blue">${esc(eyebrow)}</p>` : ''}<h2${id ? ` id="${esc(id)}Title"` : ''}>${esc(title)}</h2></div></header>` : ''}
        ${body}
      </div>
    </section>`;
}

export const emptyState = (title, text) => `<div class="empty-card"><span class="pillar-icon">${ICON.doc}</span><div><h3>${esc(title)}</h3><p>${esc(text)}</p></div></div>`;
export const placeholderNote = (text = 'This is a placeholder page. Real content and files will be added later.') =>
  `<p class="placeholder-note"><span aria-hidden="true">●</span> ${esc(text)}</p>`;
export const paragraphs = (list) => (list || []).map((p) => `<p>${esc(p)}</p>`).join('');
export const bullets = (list) => `<ul class="bullets">${(list || []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;

/* ---------- Files, links, people ---------- */
/** Download/view button for a PDF or document. Shows a disabled state until a file path is provided. */
export function docButton(file, label, { primary = true } = {}) {
  const url = safeUrl(file);
  return url
    ? `<a class="btn ${primary ? 'btn-primary' : 'btn-outline'}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`
    : `<span class="btn btn-disabled" aria-disabled="true">${esc(label)} – not yet uploaded</span>`;
}
export function linkButton(url, label) {
  const u = safeUrl(url);
  return u ? `<a class="btn btn-outline" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : '';
}

export const authorNames = (ids, map) =>
  (ids || []).map((id) => map.get(id)?.name || 'Author placeholder').join(', ');

export function authorBox(a) {
  const url = safeUrl(a.photo);
  return `<div class="author-box">
      <div class="avatar${url ? '' : ' is-placeholder'}">${url ? `<img src="${esc(url)}" alt="${esc(a.photoSettings?.alt || a.name)}" loading="lazy" data-ph-avatar${imageAttr(a.photoSettings)}>` : ICON.person}</div>
      <div><h3>${esc(a.name)}</h3>${a.affiliation ? `<p class="author-affil">${esc(a.affiliation)}</p>` : ''}${a.bio ? `<p>${esc(a.bio)}</p>` : ''}</div>
    </div>`;
}
export const authorList = (ids, map) => {
  const boxes = (ids || []).map((id) => map.get(id)).filter(Boolean).map(authorBox).join('');
  return boxes ? `<div class="author-list">${boxes}</div>` : '';
};

export function metaList(pairs) {
  const items = pairs.filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  return items ? `<dl class="meta-list">${items}</dl>` : '';
}

export function listRow({ href, title, sub, aside }) {
  return `<a class="list-row reveal" href="${esc(href)}"><span class="list-row__main"><strong>${esc(title)}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}</span><span class="list-row__aside">${aside ? esc(aside) + ' ' : ''}<span aria-hidden="true">→</span></span></a>`;
}

export function pager(prev, next) {
  if (!prev && !next) return '';
  const side = (item, dir) => (item ? `<a class="pager__${dir}" href="${esc(item.href)}"><span class="pager__label">${dir === 'prev' ? '← Previous' : 'Next →'}</span>${esc(item.label)}</a>` : '<span></span>');
  return `<nav class="pager" aria-label="Previous and next">${side(prev, 'prev')}${side(next, 'next')}</nav>`;
}

/* ---------- Video ---------- */
export function videoPlayer(v) {
  const embed = safeUrl(v.embedUrl, { httpsOnly: true });
  const file = safeUrl(v.file);
  const poster = safeUrl(v.thumbnail);
  let inner;
  if (embed) {
    inner = `<iframe src="${esc(embed)}" title="${esc(v.title)}" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"></iframe>`;
  } else if (file) {
    inner = `<video controls preload="metadata"${poster ? ` poster="${esc(poster)}"` : ''}><source src="${esc(file)}">Your browser does not support embedded video.</video>`;
  } else {
    inner = `<div class="video-frame__empty"><span class="play-badge play-badge--lg">${ICON.play}</span><p>Video placeholder</p><p class="video-frame__hint">Add an embed link, a video file, or an external link in content/videos.json.</p></div>`;
  }
  return `<div class="video-frame">${inner}</div>`;
}

/* ---------- Search / filter (client-side, works on any card list) ---------- */
export function filterBar({ label, years = [] }) {
  return `<div class="filter-bar">
      <form class="search-form" role="search" data-filter-form>
        <label class="visually-hidden" for="filterInput">${esc(label)}</label>
        ${ICON.search.replace('<svg ', '<svg class="search-icon" ')}
        <input id="filterInput" class="search-input" type="search" placeholder="${esc(label)}…" autocomplete="off" data-filter-input>
      </form>
      <label class="visually-hidden" for="filterYear">Filter by year</label>
      <select id="filterYear" class="filter-select" data-filter-year${years.length ? '' : ' disabled'}>
        <option value="">${years.length ? 'All years' : 'Year (available once dated)'}</option>
        ${years.map((y) => `<option value="${esc(y)}">${esc(y)}</option>`).join('')}
      </select>
    </div>
    <p class="filter-status" data-filter-status role="status" aria-live="polite"></p>`;
}

export function bindFilter(root) {
  const input = root.querySelector('[data-filter-input]');
  if (!input) return;
  const select = root.querySelector('[data-filter-year]');
  const status = root.querySelector('[data-filter-status]');
  const empty = root.querySelector('[data-filter-empty]');
  const cards = Array.from(root.querySelectorAll('[data-search]'));

  const run = () => {
    const terms = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const year = select ? select.value : '';
    let shown = 0;
    cards.forEach((c) => {
      const ok = terms.every((t) => c.dataset.search.includes(t)) && (!year || c.dataset.year === year);
      c.hidden = !ok;
      if (ok) shown += 1;
    });
    if (empty) empty.hidden = shown > 0;
    status.textContent = terms.length || year ? `${shown} of ${cards.length} shown` : '';
  };
  input.addEventListener('input', run);
  select?.addEventListener('change', run);
  root.querySelector('[data-filter-form]').addEventListener('submit', (e) => e.preventDefault());
}
