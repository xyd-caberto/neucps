/* =========================================================
   Reusable UI components (return HTML strings).
   Every piece of content is escaped before it reaches the page.
   ========================================================= */
import { downloadUrl } from './pdf-viewer.js';
import { doiUrl } from './doi.js';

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
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  arrowLeft: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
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
    ? `<a class="card-link" href="${esc(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(cta)} <span class="arrow" aria-hidden="true">${ICON.arrow}</span></a>`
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

export const emptyState = (title, text) => `<div class="empty-card"><span class="pillar-icon">${ICON.doc}</span><div><p class="empty-card__title">${esc(title)}</p><p>${esc(text)}</p></div></div>`;
export const placeholderNote = (text = 'This is a placeholder page. Real content and files will be added later.') =>
  `<p class="placeholder-note"><span aria-hidden="true">●</span> ${esc(text)}</p>`;
export const paragraphs = (list) => (list || []).map((p) => `<p>${esc(p)}</p>`).join('');
export const bullets = (list) => `<ul class="bullets">${(list || []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;

/* ---------- Files, links, people ---------- */
/** Actions for an uploaded file. A PDF gets "Read Online" (the shared reader) and "Download PDF";
 *  any other file keeps a single Open button. Shows a disabled state until a file is uploaded.
 *  `title` names the document in the reader. */
export const isPdf = (url) => /\.pdf$/i.test(String(url || '').split(/[?#]/)[0]);
export function docButton(file, label, { primary = true, title = label } = {}) {
  const url = safeUrl(file);
  if (!url) return `<span class="btn btn-disabled" aria-disabled="true">${esc(label)} – not yet uploaded</span>`;
  if (isPdf(url)) {
    const name = esc(title);
    return `<span class="doc-actions"><button type="button" class="btn btn-primary" data-read-pdf data-src="${esc(url)}" data-title="${name}" aria-label="Read online: ${name}">Read Online</button>`
      + `<a class="btn btn-outline" href="${esc(downloadUrl(url, title))}" download aria-label="Download PDF: ${name}">Download PDF</a></span>`;
  }
  return `<a class="btn ${primary ? 'btn-primary' : 'btn-outline'}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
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

/** Values are text; a value of { html } is trusted markup built by the site (such as the DOI link). */
export function metaList(pairs) {
  const items = pairs.filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v.html ?? esc(v)}</dd></div>`).join('');
  return items ? `<dl class="meta-list">${items}</dl>` : '';
}

export function listRow({ href, title, sub, aside }) {
  return `<a class="list-row reveal" href="${esc(href)}"><span class="list-row__main"><strong>${esc(title)}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}</span><span class="list-row__aside">${aside ? esc(aside) + ' ' : ''}<span class="arrow" aria-hidden="true">${ICON.arrow}</span></span></a>`;
}

export function pager(prev, next) {
  if (!prev && !next) return '';
  const side = (item, dir) => (item ? `<a class="pager__${dir}" href="${esc(item.href)}"><span class="pager__label">${dir === 'prev' ? `<span class="arrow" aria-hidden="true">${ICON.arrowLeft}</span> Previous` : `Next <span class="arrow" aria-hidden="true">${ICON.arrow}</span>`}</span>${esc(item.label)}</a>` : '<span></span>');
  return `<nav class="pager" aria-label="Previous and next">${side(prev, 'prev')}${side(next, 'next')}</nav>`;
}

/* ---------- Video ---------- */
export function videoPlayer(v) {
  const embed = window.cpsBlocks?.videoEmbed(v.embedUrl) || safeUrl(v.embedUrl, { httpsOnly: true });
  const file = safeUrl(v.file);
  const poster = safeUrl(v.thumbnail);
  let inner;
  if (embed) {
    inner = `<iframe src="${esc(embed)}" title="${esc(v.title)}" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"></iframe>`;
  } else if (file) {
    inner = `<video controls preload="metadata"${poster ? ` poster="${esc(poster)}"` : ''}><source src="${esc(file)}">Your browser does not support embedded video.</video>`;
  } else {
    const elsewhere = safeUrl(v.externalUrl);
    inner = `<div class="video-frame__empty"><span class="play-badge play-badge--lg">${ICON.play}</span><p>${elsewhere ? 'This video is on another website' : 'Video coming soon'}</p>${elsewhere ? '<p class="video-frame__hint">Use the button below to watch it.</p>' : ''}</div>`;
  }
  return `<div class="video-frame">${inner}</div>`;
}

/* ---------- Search / filter / pages (client-side, works on any card list) ----------
   The choice is kept in the address (?q=&year=&page=) so it can be shared. */
const PER_PAGE = 12;
const plain = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function filterBar({ label, years = [] }) {
  return `<div class="filter-bar">
      <form class="search-form" role="search" data-filter-form>
        <label class="visually-hidden" for="filterInput">${esc(label)}</label>
        ${ICON.search.replace('<svg ', '<svg class="search-icon" ')}
        <input id="filterInput" class="search-input" type="search" maxlength="200" placeholder="${esc(label)}…" autocomplete="off" data-filter-input>
      </form>
      ${years.length ? `<label class="visually-hidden" for="filterYear">Filter by year</label>
      <select id="filterYear" class="filter-select" data-filter-year>
        <option value="">All years</option>
        ${years.map((y) => `<option value="${esc(y)}">${esc(y)}</option>`).join('')}
      </select>` : ''}
    </div>
    <p class="filter-status" data-filter-status role="status" aria-live="polite"></p>`;
}

/** A searchable, paged grid of cards; `items` that have no cards show the empty state instead. */
export function listing({ cards, kind, label, years, heading, empty, noMatch }) {
  if (!cards.length) return emptyState(...empty);
  return `${filterBar({ label, years })}
    <h2 class="visually-hidden">${esc(heading)}</h2>
    ${grid(cards, kind)}
    <p class="empty-note" data-filter-empty hidden>${esc(noMatch)}</p>
    <nav class="pages" data-filter-pages aria-label="Result pages"></nav>`;
}
export const yearsOf = (items) => [...new Set(items.map((x) => yearOf(x.date)).filter(Boolean))].sort().reverse();

export function bindFilter(root) {
  const input = root.querySelector('[data-filter-input]');
  if (!input) return;
  const select = root.querySelector('[data-filter-year]');
  const status = root.querySelector('[data-filter-status]');
  const empty = root.querySelector('[data-filter-empty]');
  const nav = root.querySelector('[data-filter-pages]');
  const cards = Array.from(root.querySelectorAll('[data-search]'));
  const index = new Map(cards.map((c) => [c, plain(c.dataset.search)]));

  const start = new URLSearchParams(location.search);
  input.value = (start.get('q') || '').slice(0, 200);
  if (select && [...select.options].some((o) => o.value === start.get('year'))) select.value = start.get('year');
  let page = Math.max(1, parseInt(start.get('page'), 10) || 1);

  const address = (target) => {
    const p = new URLSearchParams(location.search);
    for (const [key, value] of [['q', input.value.trim()], ['year', select?.value], ['page', target > 1 ? target : '']]) { if (value) p.set(key, value); else p.delete(key); }
    const query = p.toString();
    return location.pathname + (query ? `?${query}` : '');
  };
  const remember = (push) => {
    if (push) { history.replaceState({ scrollY: window.scrollY }, ''); history.pushState({}, '', address(page)); }
    else history.replaceState(history.state, '', address(page));
    document.dispatchEvent(new Event('cps:url')); // tells the router this address is already on screen
  };

  const pageLink = (text, target) => {
    const a = document.createElement('a');
    a.className = 'chip'; a.textContent = text; a.href = address(target);
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault(); e.stopPropagation();
      page = target; remember(true); run();
      cards.find((c) => !c.hidden)?.querySelector('a')?.focus({ preventScroll: true });
      root.querySelector('.filter-bar').scrollIntoView({ block: 'start' });
    });
    return a;
  };

  function run() {
    const terms = plain(input.value).trim().split(/\s+/).filter(Boolean);
    const year = select ? select.value : '';
    const matching = cards.filter((c) => terms.every((t) => index.get(c).includes(t)) && (!year || c.dataset.year === year));
    const total = Math.max(1, Math.ceil(matching.length / PER_PAGE));
    page = Math.min(page, total);
    const visible = new Set(matching.slice((page - 1) * PER_PAGE, page * PER_PAGE));
    cards.forEach((c) => { c.hidden = !visible.has(c); });
    if (empty) empty.hidden = matching.length > 0;
    status.textContent = terms.length || year ? `${matching.length} of ${cards.length} match` : '';
    if (!nav) return;
    const label = document.createElement('span'); label.textContent = `Page ${page} of ${total}`;
    nav.replaceChildren(...(total > 1 ? [page > 1 ? pageLink('Previous', page - 1) : null, label, page < total ? pageLink('Next', page + 1) : null].filter(Boolean) : []));
  }
  const changed = () => { page = 1; run(); remember(false); };
  input.addEventListener('input', changed);
  select?.addEventListener('change', changed);
  root.querySelector('[data-filter-form]').addEventListener('submit', (e) => e.preventDefault());
  run();
}

/* ---------- Byline, citation, related list ---------- */
export const byline = ({ authors = '', date = '', tags = [] }) => {
  const bits = [authors && `By ${esc(authors)}`, date && `<time>${esc(date)}</time>`, ...(tags || []).slice(0, 3).map((t) => `<span class="byline-tag">${esc(t)}</span>`)].filter(Boolean);
  return bits.length ? `<p class="byline">${bits.join('<span aria-hidden="true"> · </span>')}</p>` : '';
};
/* Plain-text citation: Author(s). (Year). Title. Publisher. Link */
export const citation = ({ authors = '', year = '', title = '' }) =>
  `${authors ? `${authors}. ` : ''}(${year || 'n.d.'}). ${title}. Center for Philippine Studies, New Era University. ${location.origin}${location.pathname}`;
export const articleTools = (cite) => `<div class="article-tools"><button type="button" class="text-action" data-cite data-citation="${esc(cite)}">Cite this</button><span aria-hidden="true">·</span><button type="button" class="text-action" data-share>Copy link</button><span class="share-status" role="status" data-share-status></span></div>`;
/* A quiet list of other articles: title and date, no cards */
export const relatedList = (heading, rows) => (rows.length ? `<section class="related-list" id="related" aria-labelledby="relatedHeading"><div class="container"><h2 id="relatedHeading">${esc(heading)}</h2><ul>${rows.map((r) => `<li><a href="${esc(r.href)}">${esc(r.title)}</a>${r.date ? `<span>${esc(r.date)}</span>` : ''}</li>`).join('')}</ul></div></section>` : '');

/* ---------- Share ---------- */
export const shareButton = (noun, primary = false) => `<button type="button" class="btn ${primary ? 'btn-primary' : 'btn-outline'}" data-share>Copy link to this ${esc(noun)}</button><span class="share-status" role="status" data-share-status></span>`;
export function bindShare(root) {
  const status = root.querySelector('[data-share-status]');
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); status.textContent = done; } catch { status.textContent = text; } };
  root.querySelector('[data-share]')?.addEventListener('click', () => copy(location.origin + location.pathname, 'Link copied.'));
  root.querySelector('[data-cite]')?.addEventListener('click', (e) => copy(e.currentTarget.dataset.citation.replace(/ https?:\/\/\S*$/, ` ${location.origin}${location.pathname}`), 'Citation copied.'));
}

/** A clickable DOI for a publication, or nothing when it has none. */
export function doiValue(doi) {
  const url = doiUrl(doi);
  return url ? { html: `<a class="doi-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a>` } : '';
}
