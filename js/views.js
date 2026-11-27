/* =========================================================
   Views – one function per route. Each returns
   { title, html, after? } and reads its data from /content.
   ========================================================= */
import { load, authorMap } from './content.js';
import * as ui from './components.js';

const { esc } = ui;
export class NotFound extends Error {}

const SITE = 'Center for Philippine Studies';
const PUBLICATION = { label: 'Publication', href: '/publication' };

const page = ({ title, lead, crumbs, body, after }) => ({
  title: `${title} | ${SITE}`,
  html: ui.pageHero({ title, lead, crumbs }) + body,
  after,
});
const need = (item) => { if (!item) throw new NotFound(); return item; };
const neighbours = (list, index, toLink) => [index > 0 ? toLink(list[index - 1]) : null, index < list.length - 1 ? toLink(list[index + 1]) : null];

/* ================= Publication ================= */
export async function publicationHome() {
  const j = await load('journal');
  const facts = (j.facts || []).map((f) => `<div class="fact"><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('');
  const explore = ui.grid([
    ui.card({ href: '/publication/editorial-board', title: 'Editorial Board', text: 'Members, positions and affiliations.', cta: 'View Editorial Board' }),
    ui.card({ href: '/publication/editorial-policy', title: 'Editorial Policy', text: 'Publication ethics, peer review and submission policies.', cta: 'View Editorial Policy' }),
    ui.card({ href: '/publication/volumes', title: 'Volumes', text: 'Browse journal volumes and their articles.', cta: 'Browse Volumes' }),
    ui.card({ href: '/publication/books', title: 'Books', text: 'Books published by the Center.', cta: 'Browse Books' }),
  ], 'people');

  const body = `
    <section class="section" aria-labelledby="aboutJournalTitle">
      <div class="container about-layout">
        <div class="about-copy">
          <p class="eyebrow eyebrow--blue">${esc(j.title)}</p>
          <h2 id="aboutJournalTitle">About the Journal</h2>
          ${ui.paragraphs(j.about)}
        </div>
        <dl class="facts">${facts}</dl>
      </div>
    </section>
    ${j.blocks?.length ? ui.section({ body: ui.blocks(j.blocks) }) : ''}
    ${ui.section({ id: 'explore', eyebrow: 'Publication', title: 'Explore', body: explore, alt: true })}`;
  return page({ title: 'Publication', lead: j.title, crumbs: [{ label: 'Publication' }], body });
}

export async function editorialBoard() {
  const d = await load('editorial-board');
  const cards = d.members.map((m, i) => ui.card({
    media: { src: m.photo, settings: m.photoSettings, alt: m.name, label: 'Photo placeholder', kind: 'square', badge: m.placeholder },
    kicker: m.position, title: m.name, text: m.affiliation,
    href: ui.safeUrl(m.profileUrl), external: true, cta: m.profileUrl ? 'View profile' : '',
  }));
  const body = ui.section({ title: 'Members', eyebrow: 'Editorial Board', body: (d.intro ? `<p class="section-intro">${esc(d.intro)}</p>` : '') + (cards.length ? ui.grid(cards, 'people') : ui.emptyState('No members yet', 'Add members in content/editorial-board.json.')) });
  return page({ title: 'Editorial Board', crumbs: [PUBLICATION, { label: 'Editorial Board' }], body });
}

export async function editorialPolicy() {
  const d = await load('editorial-policy');
  const toc = d.sections.map((s) => `<li><a href="#${esc(s.id)}">${esc(s.title)}</a></li>`).join('');
  const blocks = d.sections.map((s) => `<section class="policy-block" id="${esc(s.id)}" aria-labelledby="${esc(s.id)}Title"><h2 id="${esc(s.id)}Title">${esc(s.title)}</h2>${ui.paragraphs(s.body)}</section>`).join('');
  const docs = (d.documents || []).map((doc) => ui.docButton(doc.file, doc.label)).join('');
  const body = ui.section({
    title: 'Policies', eyebrow: 'Editorial Policy',
    body: `<div class="policy-layout">
      <aside class="toc" aria-label="On this page"><p class="toc__title">On this page</p><ul>${toc}</ul></aside>
      <div class="policy-content">${d.intro ? `<p class="section-intro">${esc(d.intro)}</p>` : ''}${blocks}${ui.blocks(d.blocks)}${docs ? `<div class="actions">${docs}</div>` : ''}</div>
    </div>`,
  });
  return page({ title: 'Editorial Policy', crumbs: [PUBLICATION, { label: 'Editorial Policy' }], body });
}

/* ----- Volumes ----- */
export async function volumesIndex() {
  const { volumes } = await load('volumes');
  const cards = volumes.map((v) => ui.card({
    href: `/publication/volumes/${encodeURIComponent(v.id)}`,
    media: { src: v.cover, settings: v.coverSettings, alt: `Cover of Volume ${v.number}`, label: 'Cover placeholder', kind: 'cover', badge: v.placeholder },
    kicker: `Volume ${v.number} · ${v.year}`, title: v.title, text: v.description, cta: 'View Volume', flash: true,
  }));
  const body = ui.section({ title: 'All Volumes', eyebrow: 'Journal', body: cards.length ? ui.grid(cards, 'cover') : ui.emptyState('No volumes yet', 'Add volumes in content/volumes.json.') });
  return page({ title: 'Volumes', crumbs: [PUBLICATION, { label: 'Volumes' }], body });
}

export async function volumeDetail({ volumeId }) {
  const { volumes } = await load('volumes');
  const i = volumes.findIndex((v) => v.id === volumeId);
  const v = need(volumes[i] ?? null);
  const base = `/publication/volumes/${encodeURIComponent(v.id)}`;
  const authors = await authorMap();
  const rows = (v.articles || []).map((a) => ui.listRow({
    href: `${base}/${encodeURIComponent(a.id)}`, title: a.title, sub: ui.authorNames(a.authors, authors), aside: a.pages ? `pp. ${a.pages}` : '',
  }));
  const [prev, next] = neighbours(volumes, i, (x) => ({ label: `Volume ${x.number}`, href: `/publication/volumes/${encodeURIComponent(x.id)}` }));
  const body = `
    <section class="section page-section"><div class="container">
      ${v.placeholder ? ui.placeholderNote() : ''}
      <div class="detail">
        <div class="detail__media">${ui.media({ src: v.cover, settings: v.coverSettings, alt: `Cover of Volume ${v.number}`, label: 'Cover placeholder', kind: 'cover' })}</div>
        <div class="detail__body">
          <p class="eyebrow eyebrow--blue">Volume ${esc(v.number)} · ${esc(v.year)}</p>
          <h2>${esc(v.title)}</h2>
          <p>${esc(v.description)}</p>
          ${ui.metaList([['Volume', v.number], ['Year', v.year], ['Articles', String((v.articles || []).length)]])}
          <div class="actions">${ui.docButton(v.pdf, 'Download full volume (PDF)')}</div>
        </div>
      </div>
    </div></section>
    ${v.blocks?.length ? ui.section({ body: ui.blocks(v.blocks) }) : ''}
    ${ui.section({ id: 'articles', eyebrow: `Volume ${v.number}`, title: 'Articles', alt: true,
      body: (rows.length ? `<div class="article-list">${rows.join('')}</div>` : ui.emptyState('No articles yet', 'Add articles to this volume in content/volumes.json.')) + ui.pager(prev, next) })}`;
  return page({ title: `Volume ${v.number}`, lead: `${v.title} · ${v.year}`, crumbs: [PUBLICATION, { label: 'Volumes', href: '/publication/volumes' }, { label: `Volume ${v.number}` }], body });
}

export async function volumeArticle({ volumeId, articleId }) {
  const { volumes } = await load('volumes');
  const v = need(volumes.find((x) => x.id === volumeId));
  const list = v.articles || [];
  const i = list.findIndex((a) => a.id === articleId);
  const a = need(list[i] ?? null);
  const authors = await authorMap();
  const base = `/publication/volumes/${encodeURIComponent(v.id)}`;
  const [prev, next] = neighbours(list, i, (x) => ({ label: x.title, href: `${base}/${encodeURIComponent(x.id)}` }));
  const body = ui.section({
    body: `<div class="article">
      ${a.placeholder ? ui.placeholderNote() : ''}
      ${ui.metaList([['Authors', ui.authorNames(a.authors, authors)], ['Volume', `${v.number} (${v.year})`], ['Pages', a.pages]])}
      <h2>Abstract</h2>
      <div class="prose">${ui.paragraphs([a.abstract])}</div>
      ${ui.blocks(a.blocks)}
      <div class="actions">${ui.docButton(a.pdf, 'Read article (PDF)')}<a class="btn btn-outline" href="${base}">Back to Volume ${esc(v.number)}</a></div>
      ${(a.authors || []).length ? `<h2>About the author${a.authors.length > 1 ? 's' : ''}</h2>${ui.authorList(a.authors, authors)}` : ''}
      ${ui.pager(prev, next)}
    </div>`,
  });
  return page({
    title: a.title, lead: `Volume ${v.number} · ${v.year}`,
    crumbs: [PUBLICATION, { label: 'Volumes', href: '/publication/volumes' }, { label: `Volume ${v.number}`, href: base }, { label: 'Article' }], body,
  });
}

/* ----- Books ----- */
export async function booksIndex() {
  const { books } = await load('books');
  const authors = await authorMap();
  const cards = books.map((b) => ui.card({
    href: `/publication/books/${encodeURIComponent(b.id)}`,
    media: { src: b.cover, settings: b.coverSettings, alt: `Cover of ${b.title}`, label: 'Cover placeholder', kind: 'cover', badge: b.placeholder },
    kicker: ui.fmtDate(b.date) || 'Publication date', title: b.title, meta: ui.authorNames(b.authors, authors), text: b.description, cta: 'View Book', flash: true,
  }));
  const body = ui.section({ title: 'All Books', eyebrow: 'Books', body: cards.length ? ui.grid(cards, 'cover') : ui.emptyState('No books yet', 'Add books in content/books.json.') });
  return page({ title: 'Books', crumbs: [PUBLICATION, { label: 'Books' }], body });
}

export async function bookDetail({ bookId }) {
  const { books } = await load('books');
  const i = books.findIndex((b) => b.id === bookId);
  const b = need(books[i] ?? null);
  const authors = await authorMap();
  const [prev, next] = neighbours(books, i, (x) => ({ label: x.title, href: `/publication/books/${encodeURIComponent(x.id)}` }));
  const body = `
    <section class="section page-section"><div class="container">
      ${b.placeholder ? ui.placeholderNote() : ''}
      <div class="detail">
        <div class="detail__media">${ui.media({ src: b.cover, settings: b.coverSettings, alt: `Cover of ${b.title}`, label: 'Cover placeholder', kind: 'cover' })}</div>
        <div class="detail__body">
          <p class="eyebrow eyebrow--blue">Book</p>
          <h2>${esc(b.title)}</h2>
          ${ui.metaList([['Authors', ui.authorNames(b.authors, authors)], ['Publication date', ui.fmtDate(b.date) || 'Date placeholder'], ['Tags', (b.tags || []).join(', ')]])}
          <p>${esc(b.description)}</p>
          <div class="actions">${ui.docButton(b.pdf, 'Read / download (PDF)')}${ui.linkButton(b.purchaseUrl, 'Get a copy')}</div>
        </div>
      </div>
    </div></section>
    ${b.blocks?.length ? ui.section({ body: ui.blocks(b.blocks) }) : ''}
    ${(b.authors || []).length ? ui.section({ title: 'About the author' + (b.authors.length > 1 ? 's' : ''), alt: true, body: ui.authorList(b.authors, authors) + ui.pager(prev, next) }) : ''}`;
  return page({ title: b.title, lead: ui.authorNames(b.authors, authors), crumbs: [PUBLICATION, { label: 'Books', href: '/publication/books' }, { label: 'Book' }], body });
}

/* ================= Readings ================= */
const READINGS = { label: 'Readings', href: '/readings' };

export async function readingsCategory({ category }) {
  const { categories } = await load('readings');
  const cat = need(categories.find((c) => c.slug === category));
  const authors = await authorMap();
  const years = [...new Set(cat.articles.map((a) => ui.yearOf(a.date)).filter(Boolean))].sort().reverse();
  const cards = cat.articles.map((a) => ui.card({
    href: `/readings/${cat.slug}/${encodeURIComponent(a.id)}`,
    media: { src: a.thumbnail, settings: a.thumbnailSettings, alt: '', label: 'Thumbnail placeholder', kind: 'thumb', badge: a.placeholder },
    kicker: ui.fmtDate(a.date) || 'Publication date', title: a.title, meta: ui.authorNames(a.authors, authors), text: a.description, cta: 'Read Article',
    search: `${a.title} ${ui.authorNames(a.authors, authors)} ${a.description} ${(a.tags || []).join(' ')}`, year: ui.yearOf(a.date),
  }));
  const body = ui.section({
    body: `${cat.description ? `<p class="section-intro">${esc(cat.description)}</p>` : ''}
      ${ui.filterBar({ label: 'Search articles', years })}
      ${cards.length ? ui.grid(cards, 'thumb') : ui.emptyState('No articles yet', 'Add articles in content/readings.json.')}
      <p class="empty-note" data-filter-empty hidden>No articles match your search.</p>`,
  });
  return page({ title: cat.title, crumbs: [READINGS, { label: cat.title }], body, after: ui.bindFilter });
}

export async function readingArticle({ category, articleId }) {
  const { categories } = await load('readings');
  const cat = need(categories.find((c) => c.slug === category));
  const i = cat.articles.findIndex((a) => a.id === articleId);
  const a = need(cat.articles[i] ?? null);
  const authors = await authorMap();
  const [prev, next] = neighbours(cat.articles, i, (x) => ({ label: x.title, href: `/readings/${cat.slug}/${encodeURIComponent(x.id)}` }));
  const body = ui.section({
    body: `<div class="article">
      ${a.placeholder ? ui.placeholderNote() : ''}
      ${ui.media({ src: a.thumbnail, settings: a.thumbnailSettings, alt: '', label: 'Thumbnail placeholder', kind: 'thumb' })}
      ${ui.metaList([['Authors', ui.authorNames(a.authors, authors)], ['Date', ui.fmtDate(a.date) || 'Date placeholder'], ['Category', cat.title], ['Tags', (a.tags || []).join(', ')]])}
      <p class="lead-text">${esc(a.description)}</p>
      <div class="prose">${ui.paragraphs(a.body)}</div>
      ${ui.blocks(a.blocks)}
      <div class="actions">${ui.docButton(a.document, 'Open article document')}<a class="btn btn-outline" href="/readings/${esc(cat.slug)}">More in ${esc(cat.title)}</a></div>
      ${(a.authors || []).length ? `<h2>About the author${a.authors.length > 1 ? 's' : ''}</h2>${ui.authorList(a.authors, authors)}` : ''}
      ${ui.pager(prev, next)}
    </div>`,
  });
  return page({ title: a.title, lead: ui.authorNames(a.authors, authors), crumbs: [READINGS, { label: cat.title, href: `/readings/${cat.slug}` }, { label: 'Article' }], body });
}

/* ================= Videos ================= */
const VIDEOS = { label: 'Videos', href: '/videos' };

export async function videoGallery({ category }) {
  const { categories } = await load('videos');
  const cat = need(categories.find((c) => c.slug === category));
  const cards = cat.videos.map((v) => ui.card({
    href: `/videos/${cat.slug}/${encodeURIComponent(v.id)}`,
    media: { src: v.thumbnail, settings: v.thumbnailSettings, alt: '', label: 'Thumbnail placeholder', kind: 'thumb', badge: v.placeholder, play: true },
    kicker: ui.fmtDate(v.date) || 'Date', title: v.title, text: v.description, cta: 'Watch Video',
  }));
  const body = ui.section({
    body: (cat.description ? `<p class="section-intro">${esc(cat.description)}</p>` : '') + (cards.length ? ui.grid(cards, 'thumb') : ui.emptyState('No videos yet', 'Add videos in content/videos.json.')),
  });
  return page({ title: cat.title, crumbs: [VIDEOS, { label: cat.title }], body });
}

export async function videoDetail({ category, videoId }) {
  const { categories } = await load('videos');
  const cat = need(categories.find((c) => c.slug === category));
  const i = cat.videos.findIndex((v) => v.id === videoId);
  const v = need(cat.videos[i] ?? null);
  const [prev, next] = neighbours(cat.videos, i, (x) => ({ label: x.title, href: `/videos/${cat.slug}/${encodeURIComponent(x.id)}` }));
  const body = ui.section({
    body: `<div class="article article--wide">
      ${v.placeholder ? ui.placeholderNote() : ''}
      ${ui.videoPlayer(v)}
      ${ui.metaList([['Date', ui.fmtDate(v.date) || 'Date placeholder'], ['Collection', cat.title], ['Tags', (v.tags || []).join(', ')]])}
      <p class="lead-text">${esc(v.description)}</p>
      ${ui.blocks(v.blocks)}
      <div class="actions">${ui.linkButton(v.externalUrl, 'Watch on external site')}<a class="btn btn-outline" href="/videos/${esc(cat.slug)}">More in ${esc(cat.title)}</a></div>
      ${ui.pager(prev, next)}
    </div>`,
  });
  return page({ title: v.title, lead: cat.title, crumbs: [VIDEOS, { label: cat.title, href: `/videos/${cat.slug}` }, { label: 'Video' }], body });
}

/* ================= Programs ================= */
export async function programPage({ slug }) {
  const { programs } = await load('programs');
  const p = need(programs.find((x) => x.slug === slug));
  const photos = (p.photos || []).map((ph) => `<figure class="reveal">${ui.media({ src: ph.src, settings: ph.srcSettings, alt: ph.caption, label: 'Photo placeholder', kind: 'wide' })}${ph.caption ? `<figcaption>${esc(ph.caption)}</figcaption>` : ''}</figure>`).join('');
  const resources = (p.resources || []).map((r) => {
    const url = ui.safeUrl(r.file) || ui.safeUrl(r.url);
    return `<li class="resource-row"><span>${esc(r.label)}</span>${ui.docButton(url, 'Open', { primary: false })}</li>`;
  }).join('');
  const body = [
    ui.section({ id: 'description', eyebrow: p.title, title: 'Description', body: `<div class="prose">${ui.paragraphs(p.description)}</div>` }),
    ui.section({ id: 'objectives', eyebrow: p.title, title: 'Objectives', alt: true, body: ui.bullets(p.objectives) }),
    ui.section({ id: 'activities', eyebrow: p.title, title: 'Activities', body: ui.bullets(p.activities) }),
    p.blocks?.length ? ui.section({ id: 'more', body: ui.blocks(p.blocks) }) : '',
    ui.section({ id: 'photographs', eyebrow: p.title, title: 'Photographs', alt: true, body: photos ? `<div class="gallery">${photos}</div>` : ui.emptyState('No photographs yet', 'Add photos in content/programs.json.') }),
    ui.section({ id: 'resources', eyebrow: p.title, title: 'Related Resources', body: resources ? `<ul class="resource-list">${resources}</ul>` : ui.emptyState('No resources yet', 'Add resources in content/programs.json.') }),
  ].join('');
  return page({ title: p.title, lead: p.tagline, crumbs: [{ label: 'Programs', href: '/programs' }, { label: p.title }], body });
}

/* ================= Section index pages (/readings, /videos, /programs) ================= */
export function sectionIndex(key) {
  const cfg = {
    readings: { title: 'Readings', file: 'readings', list: 'categories', base: '/readings', cta: 'Browse Articles', text: (c) => c.description },
    videos: { title: 'Videos', file: 'videos', list: 'categories', base: '/videos', cta: 'Browse Videos', text: (c) => c.description },
    programs: { title: 'Programs', file: 'programs', list: 'programs', base: '/programs', cta: 'View Program', text: (c) => c.tagline },
  }[key];
  return async () => {
    const data = await load(cfg.file);
    const cards = data[cfg.list].map((c) => ui.card({ href: `${cfg.base}/${c.slug}`, title: c.title, text: cfg.text(c), cta: cfg.cta }));
    return page({ title: cfg.title, crumbs: [{ label: cfg.title }], body: ui.section({ title: `All ${cfg.title}`, eyebrow: cfg.title, body: ui.grid(cards, 'people') }) });
  };
}

/* ================= Errors ================= */
export const errorPage = ({ code = '404', heading = 'Page not found', text = "The page you're looking for doesn't exist or has moved." }) => `
  <section class="section error-page">
    <div class="container">
      <p class="error-code" aria-hidden="true">${esc(code)}</p>
      <h1 id="pageTitle" tabindex="-1">${esc(heading)}</h1>
      <p>${esc(text)}</p>
      <div class="actions actions--center">
        <a class="btn btn-primary" href="/">Back to Home</a>
        <a class="btn btn-outline" href="/publication">Publication</a>
        <a class="btn btn-outline" href="/readings">Readings</a>
        <a class="btn btn-outline" href="/videos">Videos</a>
        <a class="btn btn-outline" href="/programs">Programs</a>
      </div>
    </div>
  </section>`;
export const notFoundView = () => ({ title: `Page not found | ${SITE}`, html: errorPage({}), notFound: true });
export const errorView = (err) => ({
  title: `Something went wrong | ${SITE}`,
  html: errorPage({ code: '!', heading: 'Content could not be loaded', text: `${err.message} If you opened this site directly from your files, start the local server instead (node server.js).` }),
});
