/* =========================================================
   Views – one function per route. Each returns
   { title, html, after? } and reads its data from /content.
   ========================================================= */
import { load, authorMap, insightItems } from './content.js';
import * as ui from './components.js';
import { bindSearch } from './search.js';
import { EXPLORE_CARDS } from './explore-cards.js';
import { visiblePhotos, photoCarousel, mountPhotoCarousel } from './program-carousel.js';

const { esc } = ui;
export class NotFound extends Error {}

const SITE = 'Center for Philippine Studies';
const PUBLICATION = { label: 'Research and Publication', href: '/publication' };

/* The journal's own pages share a second row of links under the page title. */
const JOURNAL_LINKS = [
  ['About the Journal', '/publication'], ['Editorial Board', '/publication/editorial-board'],
  ['Editorial Policy', '/publication/editorial-policy'], ['Volumes and Issues', '/publication/volumes'],
];
const journalNav = (current, exact = true) => `<nav class="subnav" aria-label="Kaningningan Journal"><div class="container"><ul>${JOURNAL_LINKS.map(([label, href]) => `<li><a href="${href}"${href !== current ? '' : exact ? ' aria-current="page"' : ' class="is-current"'}>${label}</a></li>`).join('')}</ul></div></nav>`;

/* description, image and type feed search results and link previews (js/cms-site.js). */
const page = ({ title, lead, crumbs, body, after, subnav = '', description, image, type }) => ({
  title: `${title} | ${SITE}`,
  description: description || lead,
  image,
  type,
  html: ui.pageHero({ title, lead, crumbs }) + subnav + body,
  after,
});
const need = (item) => { if (!item) throw new NotFound(); return item; };
// Rich HTML is always passed through the shared allow-list sanitizer. Legacy plain text
// and paragraph arrays continue through the existing escaped paragraph renderer.
const contentText = (value) => {
  if (typeof value === 'string' && /<\/?[a-z][^>]*>/i.test(value)) return window.cpsBlocks.sanitizeToString(value);
  const paragraphs = Array.isArray(value) ? value : String(value || '').split(/\n\s*\n/).filter((part) => part.trim());
  return ui.paragraphs(paragraphs);
};

/* Others in the same list, those sharing the most tags first. */
function relatedTo(list, current, count = 3) {
  const tags = new Set((current.tags || []).map((t) => String(t).toLowerCase()));
  const score = (x) => (x.tags || []).filter((t) => tags.has(String(t).toLowerCase())).length;
  return list.filter((x) => x.id !== current.id).map((x) => [score(x), x]).sort((a, b) => b[0] - a[0]).slice(0, count).map(([, x]) => x);
}
const relatedSection = (title, eyebrow, cards, kind = 'thumb') => (cards.length ? ui.section({ id: 'related', eyebrow, title, alt: true, body: ui.grid(cards, kind) }) : '');
const neighbours = (list, index, toLink) => [index > 0 ? toLink(list[index - 1]) : null, index < list.length - 1 ? toLink(list[index + 1]) : null];

/* ================= Publication ================= */
export async function publicationHome() {
  const j = await load('journal');
  const facts = (j.facts || []).map((f) => `<div class="fact"><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('');
  // The admin's list; hidden or untitled cards are left out.
  const explore = (Array.isArray(j.exploreCards) ? j.exploreCards : EXPLORE_CARDS)
    .filter((c) => c && !c.hidden && String(c.title || '').trim())
    .map((c) => {
      const href = ui.safeUrl(c.href);
      return ui.card({ href, external: /^https?:/i.test(href), title: c.title, text: c.text, cta: c.label || `Open ${c.title}` });
    });

  const body = `
    <section class="section" aria-labelledby="aboutJournalTitle">
      <div class="container about-layout about-layout--top">
        <div class="about-copy">
          <p class="eyebrow eyebrow--blue">${esc(j.title)}</p>
          <h2 id="aboutJournalTitle">About the Journal</h2>
          ${contentText(j.about)}
        </div>
        <dl class="facts">${facts}</dl>
      </div>
    </section>
    ${j.blocks?.length ? ui.section({ body: ui.blocks(j.blocks) }) : ''}
    ${explore.length ? ui.section({ id: 'explore', eyebrow: 'Publication', title: 'Explore', body: ui.grid(explore, 'people'), alt: true }) : ''}`;
  return page({ title: j.title || 'Kaningningan Journal', crumbs: [{ label: 'Research and Publication' }], body, description: (j.about || [])[0], subnav: journalNav('/publication') });
}

export async function editorialBoard() {
  const d = await load('editorial-board');
  const cards = d.members.map((m, i) => ui.card({
    media: { src: m.photo, settings: m.photoSettings, alt: m.name, label: 'Photo placeholder', kind: 'square', badge: m.placeholder },
    kicker: m.position, title: m.name, text: m.affiliation,
    href: ui.safeUrl(m.profileUrl), external: true, cta: m.profileUrl ? 'View profile' : '',
  }));
  const body = ui.section({ title: 'Members', eyebrow: 'Editorial Board', body: (d.intro ? `<div class="section-intro">${contentText(d.intro)}</div>` : '') + (cards.length ? ui.grid(cards, 'people') : ui.emptyState('No members yet', 'The Editorial Board will be listed here.')) });
  return page({ title: 'Editorial Board', description: d.intro || 'Members of the Editorial Board of the Kaningningan Journal.', crumbs: [PUBLICATION, { label: 'Editorial Board' }], body, subnav: journalNav('/publication/editorial-board') });
}

export async function editorialPolicy() {
  const d = await load('editorial-policy');
  const toc = d.sections.map((s) => `<li><a href="#${esc(s.id)}">${esc(s.title)}</a></li>`).join('');
  const blocks = d.sections.map((s) => `<section class="policy-block" id="${esc(s.id)}" aria-labelledby="${esc(s.id)}Title"><h2 id="${esc(s.id)}Title">${esc(s.title)}</h2>${contentText(s.body)}</section>`).join('');
  const docs = (d.documents || []).map((doc) => `<div class="doc-item"><span>${esc(doc.label || 'Document')}</span>${ui.docButton(doc.file, doc.label || 'Document', { title: doc.label || 'Document' })}</div>`).join('');
  const body = ui.section({
    title: 'Policies', eyebrow: 'Editorial Policy',
    body: `<div class="policy-layout">
      <aside class="toc" aria-label="On this page"><p class="toc__title">On this page</p><ul>${toc}</ul></aside>
      <div class="policy-content">${d.intro ? `<div class="section-intro">${contentText(d.intro)}</div>` : ''}${blocks}${ui.blocks(d.blocks)}${docs ? `<div class="actions">${docs}</div>` : ''}</div>
    </div>`,
  });
  return page({ title: 'Editorial Policy', description: 'Publication ethics, peer review and submission policies of the Kaningningan Journal.', crumbs: [PUBLICATION, { label: 'Editorial Policy' }], body, subnav: journalNav('/publication/editorial-policy') });
}

/* ----- Volumes ----- */
export async function volumesIndex() {
  const { volumes } = await load('volumes');
  const cards = volumes.map((v) => ui.card({
    href: `/publication/volumes/${encodeURIComponent(v.id)}`,
    media: { src: v.cover, settings: v.coverSettings, alt: `Cover of Volume ${v.number}`, label: 'Cover placeholder', kind: 'cover', badge: v.placeholder },
    kicker: `Volume ${v.number} · ${v.year}`, title: v.title, text: v.description, cta: 'View Volume', flash: true,
  }));
  const body = ui.section({ title: 'All Volumes', eyebrow: 'Journal', body: cards.length ? ui.grid(cards, 'cover') : ui.emptyState('No volumes yet', 'Journal volumes will be published here.') });
  return page({ title: 'Volumes and Issues', description: 'Volumes and issues of the Kaningningan Journal.', crumbs: [PUBLICATION, { label: 'Volumes' }], body, subnav: journalNav('/publication/volumes') });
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
          <div>${contentText(v.description)}</div>
          ${ui.metaList([['Volume', v.number], ['Year', v.year], ['Articles', String((v.articles || []).length)], ['DOI', ui.doiValue(v.doi)]])}
          <div class="actions">${ui.docButton(v.pdf, 'Full volume (PDF)', { title: v.title })}</div>
        </div>
      </div>
    </div></section>
    ${v.blocks?.length ? ui.section({ body: ui.blocks(v.blocks) }) : ''}
    ${ui.section({ id: 'articles', eyebrow: `Volume ${v.number}`, title: 'Articles', alt: true,
      body: (rows.length ? `<div class="article-list">${rows.join('')}</div>` : ui.emptyState('No articles yet', 'Articles in this volume will be published here.')) + ui.pager(prev, next) })}`;
  return page({ title: `Volume ${v.number}`, lead: `${v.title} · ${v.year}`, description: v.description, image: v.cover, subnav: journalNav('/publication/volumes', false), crumbs: [PUBLICATION, { label: 'Volumes', href: '/publication/volumes' }, { label: `Volume ${v.number}` }], body });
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
      ${ui.metaList([['Authors', ui.authorNames(a.authors, authors)], ['Volume', `${v.number} (${v.year})`], ['Pages', a.pages], ['DOI', ui.doiValue(a.doi)]])}
      <h2>Abstract</h2>
      <div class="prose">${contentText(a.abstract)}</div>
      ${ui.blocks(a.blocks)}
      <div class="actions">${ui.docButton(a.pdf, 'Article (PDF)', { title: a.title })}<a class="btn btn-outline" href="${base}">Back to Volume ${esc(v.number)}</a></div>
      ${ui.articleTools(ui.citation({ authors: ui.authorNames(a.authors, authors), year: String(v.year || ''), title: `${a.title}. Kaningningan Journal, Volume ${v.number}${a.pages ? `, ${a.pages}` : ''}` }))}
      ${(a.authors || []).length ? `<h2>About the author${a.authors.length > 1 ? 's' : ''}</h2>${ui.authorList(a.authors, authors)}` : ''}
      ${ui.pager(prev, next)}
    </div>`,
  });
  return page({
    title: a.title, description: a.abstract, type: 'article', lead: `Volume ${v.number} · ${v.year}`, subnav: journalNav('/publication/volumes', false),
    crumbs: [PUBLICATION, { label: 'Volumes', href: '/publication/volumes' }, { label: `Volume ${v.number}`, href: base }, { label: 'Article' }], body, after: ui.bindShare,
  });
}

/* ----- Books ----- */
export async function booksIndex() {
  const { books } = await load('books');
  const authors = await authorMap();
  const card = bookCard(authors);
  const body = ui.section({ body: ui.listing({ cards: books.map(card), kind: 'cover', label: 'Search books', years: ui.yearsOf(books), heading: 'All Books', empty: ['No books yet', 'Books published by the Center will be listed here.'], noMatch: 'No books match your search.' }) });
  return page({ title: 'Books', description: 'Books published by the Center for Philippine Studies.', crumbs: [PUBLICATION, { label: 'Books' }], body, after: ui.bindFilter });
}
const bookCard = (authors) => (b) => ui.card({
  href: `/publication/books/${encodeURIComponent(b.id)}`,
  media: { src: b.cover, settings: b.coverSettings, alt: `Cover of ${b.title}`, label: 'Cover placeholder', kind: 'cover', badge: b.placeholder },
  kicker: ui.fmtDate(b.date) || 'Publication date', title: b.title, meta: ui.authorNames(b.authors, authors), text: b.description, cta: 'View Book', flash: true,
  search: `${b.title} ${ui.authorNames(b.authors, authors)} ${b.description || ''} ${(b.tags || []).join(' ')}`, year: ui.yearOf(b.date),
});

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
          ${ui.metaList([['Authors', ui.authorNames(b.authors, authors)], ['Publication date', ui.fmtDate(b.date) || 'Date placeholder'], ['DOI', ui.doiValue(b.doi)], ['Tags', (b.tags || []).join(', ')]])}
          <div>${contentText(b.description)}</div>
          <div class="actions">${ui.docButton(b.pdf, 'Book (PDF)', { title: b.title })}${ui.linkButton(b.purchaseUrl, 'Get a copy')}${ui.shareButton('book')}</div>
        </div>
      </div>
    </div></section>
    ${b.blocks?.length ? ui.section({ body: ui.blocks(b.blocks) }) : ''}
    ${(b.authors || []).length || prev || next ? ui.section({ title: (b.authors || []).length ? 'About the author' + (b.authors.length > 1 ? 's' : '') : '', body: ui.authorList(b.authors, authors) + ui.pager(prev, next) }) : ''}
    ${relatedSection('More Books', 'Books', relatedTo(books, b).map(bookCard(authors)), 'cover')}`;
  return page({ title: b.title, description: b.description, image: b.cover, lead: ui.authorNames(b.authors, authors), crumbs: [PUBLICATION, { label: 'Books', href: '/publication/books' }, { label: 'Book' }], body, after: ui.bindShare });
}

/* ================= Insights, Research and Features ================= */
/* Three lists with the same pages. Insights reads the saved Readings document (see insightItems). */
const LISTS = {
  insights: {
    file: 'readings', base: '/insights', title: 'Insights', noun: 'Insight', cta: 'Read Insight',
    about: 'Insights from the Center for Philippine Studies.',
    items: (doc) => insightItems(doc),
    empty: ['No insights yet', 'Insights published by the Center will be listed here.'],
  },
  research: {
    file: 'research', base: '/research', title: 'Research', noun: 'Research', cta: 'Read More',
    about: 'Research of the Center for Philippine Studies.',
    items: (doc) => (doc.research || []).filter((x) => x?.id).map((x) => ({ ...x, key: x.id })),
    empty: ['No research yet', 'Research published by the Center will be listed here.'],
  },
  features: {
    file: 'features', base: '/features', title: 'Features', noun: 'Feature', cta: 'Read Feature',
    about: 'Features from the Center for Philippine Studies.',
    items: (doc) => (doc.features || []).filter((x) => x?.id).map((x) => ({ ...x, key: x.id })),
    empty: ['No features yet', 'Features published by the Center will be listed here.'],
  },
};
const listCard = (cfg, authors) => (a) => ui.card({
  href: `${cfg.base}/${encodeURIComponent(a.key)}`,
  media: { src: a.thumbnail, settings: a.thumbnailSettings, alt: '', label: 'Thumbnail placeholder', kind: 'thumb', badge: a.placeholder },
  kicker: ui.fmtDate(a.date) || 'Publication date', title: a.title, meta: ui.authorNames(a.authors, authors), text: a.description, cta: cfg.cta,
  search: `${a.title} ${ui.authorNames(a.authors, authors)} ${a.description || ''} ${(a.tags || []).join(' ')}`, year: ui.yearOf(a.date),
});

export const listIndex = (name) => async () => {
  const cfg = LISTS[name];
  const items = cfg.items(await load(cfg.file));
  const authors = await authorMap();
  const body = ui.section({ body: ui.listing({ cards: items.map(listCard(cfg, authors)), kind: 'thumb', label: `Search ${cfg.title.toLowerCase()}`, years: ui.yearsOf(items), heading: `All ${cfg.title}`, empty: cfg.empty, noMatch: `No ${cfg.title.toLowerCase()} match your search.` }) });
  return page({ title: cfg.title, description: cfg.about, crumbs: [PUBLICATION, { label: cfg.title }], body, after: ui.bindFilter });
};

export const listDetail = (name) => async ({ id }) => {
  const cfg = LISTS[name];
  const items = cfg.items(await load(cfg.file));
  const i = items.findIndex((x) => x.key === id);
  const a = need(items[i] ?? null);
  const authors = await authorMap();
  const [prev, next] = neighbours(items, i, (x) => ({ label: x.title, href: `${cfg.base}/${encodeURIComponent(x.key)}` }));
  const body = ui.section({
    body: `<div class="article">
      ${a.placeholder ? ui.placeholderNote() : ''}
      ${ui.media({ src: a.thumbnail, settings: a.thumbnailSettings, alt: '', label: 'Thumbnail placeholder', kind: 'thumb' })}
      ${ui.byline({ authors: ui.authorNames(a.authors, authors), date: ui.fmtDate(a.date), tags: a.tags })}
      ${ui.metaList([['DOI', ui.doiValue(a.doi)]])}
      <div class="lead-text">${contentText(a.description)}</div>
      <div class="prose">${contentText(a.body)}</div>
      ${ui.blocks(a.blocks)}
      ${a.document ? `<div class="actions">${ui.docButton(a.document, 'Document (PDF)', { title: a.title })}</div>` : ''}
      ${ui.articleTools(ui.citation({ authors: ui.authorNames(a.authors, authors), year: ui.yearOf(a.date), title: a.title }))}
      ${(a.authors || []).length ? `<h2>About the author${a.authors.length > 1 ? 's' : ''}</h2>${ui.authorList(a.authors, authors)}` : ''}
      ${ui.pager(prev, next)}
    </div>`,
  });
  const related = ui.relatedList(`More ${cfg.title}`, relatedTo(items, { ...a, id: a.key }).map((x) => ({ href: `${cfg.base}/${encodeURIComponent(x.key)}`, title: x.title, date: ui.fmtDate(x.date) })));
  return page({ title: a.title, description: a.description, image: a.thumbnail, type: 'article', lead: ui.authorNames(a.authors, authors), crumbs: [PUBLICATION, { label: cfg.title, href: cfg.base }, { label: cfg.noun }], body: body + related, after: ui.bindShare });
};

/* Readings addresses from before the rename lead to the same article under Insights. */
export const legacyReadings = async ({ category, articleId } = {}) => {
  if (!articleId) return { redirect: '/insights' };
  const doc = await load('readings');
  // Resolve through the same list the Insights page uses, so a repeated id still finds its own article.
  const hit = insightItems(doc).find((x) => x.categorySlug === category && (x.id === articleId));
  return { redirect: hit ? `/insights/${encodeURIComponent(hit.key)}` : '/insights' };
};

/* The separate Digital Publications archive was folded into the journal, books and research pages. */
export const legacyLibrary = () => ({ redirect: '/publication' });

/* ================= Upcoming Events ================= */
const clock = (t) => { const [h, m] = String(t).split(':'); const hh = Number(h); return `${((hh + 11) % 12) + 1}:${m} ${hh < 12 ? 'AM' : 'PM'}`; };
const eventCard = (e) => {
  const date = new Date(`${e.event_date}T12:00:00`);
  const when = ui.fmtDate(e.event_date) + (e.start_time ? ` · ${clock(e.start_time)}${e.end_time ? `–${clock(e.end_time)}` : ''}` : '');
  const cover = ui.safeUrl(e.cover_image);
  const details = e.description || cover ? `<details class="event-details"><summary aria-label="Details: ${esc(e.title)}">Details</summary>
    ${cover ? `<img class="event-image" src="${esc(cover)}" alt="${esc(e.cover_settings?.alt || '')}">` : ''}
    ${e.description ? `<div class="prose">${window.cpsBlocks.sanitizeToString(e.description)}</div>` : ''}</details>` : '';
  return `<article class="event" id="event-${esc(e.id)}">
    <div class="event-date" aria-hidden="true"><span class="event-date__month">${esc(date.toLocaleDateString('en-PH', { month: 'short' }))}</span><span class="event-date__day">${date.getDate()}</span></div>
    <div class="event-body"><h2>${esc(e.title)}</h2>
      <ul class="event-meta"><li><time datetime="${esc(e.event_date)}">${esc(when)}</time></li><li>${esc(e.location || 'Venue to be announced')}</li></ul>${details}</div></article>`;
};

export async function eventsPage() {
  const db = window.cpsSupabase;
  if (!db) throw new Error('The events service is not available right now.');
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const { data, error } = await db.from('events').select('*').in('status', ['published', 'scheduled']).gte('event_date', today)
    .order('event_date', { ascending: true }).order('start_time', { ascending: true }).limit(200);
  if (error) throw new Error('Events could not be loaded right now.');
  const events = (data || []).filter((e) => window.cpsVisibility.isLive(e));
  const body = ui.section({ body: events.length ? `<div class="events-list events-list--page">${events.map(eventCard).join('')}</div>` : ui.emptyState('No upcoming events', 'No upcoming events have been scheduled.') });
  return page({ title: 'Upcoming Events', description: 'Upcoming events of the Center for Philippine Studies.', crumbs: [{ label: 'Bulletin', href: '/bulletin.html' }, { label: 'Upcoming Events' }], body,
    after: (root) => {
      // A link such as /events#event-123 (from search) opens that event.
      const card = location.hash && root.querySelector(`#${CSS.escape(decodeURIComponent(location.hash.slice(1)))}`);
      if (!card) return;
      card.classList.add('is-linked');
      const details = card.querySelector('details'); if (details) details.open = true;
    } });
}


/* ================= Videos ================= */
const VIDEOS = { label: 'Videos', href: '/videos' };

export async function videoGallery({ category }) {
  const { categories } = await load('videos');
  const cat = need(categories.find((c) => c.slug === category));
  const body = ui.section({
    body: `${cat.description ? `<div class="section-intro">${contentText(cat.description)}</div>` : ''}
      ${ui.listing({ cards: cat.videos.map(videoCard(cat)), kind: 'thumb', label: 'Search videos', years: ui.yearsOf(cat.videos), heading: 'Videos', empty: ['No videos yet', 'Videos in this collection will be shared here.'], noMatch: 'No videos match your search.' })}`,
  });
  return page({ title: cat.title, description: cat.description, crumbs: [VIDEOS, { label: cat.title }], body, after: ui.bindFilter });
}
const videoCard = (cat) => (v) => ui.card({
  href: `/videos/${cat.slug}/${encodeURIComponent(v.id)}`,
  media: { src: v.thumbnail, settings: v.thumbnailSettings, alt: '', label: 'Thumbnail placeholder', kind: 'thumb', badge: v.placeholder, play: true },
  kicker: ui.fmtDate(v.date) || 'Date', title: v.title, text: v.description, cta: 'Watch Video',
  search: `${v.title} ${v.description || ''} ${(v.tags || []).join(' ')}`, year: ui.yearOf(v.date),
});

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
      <div class="lead-text">${contentText(v.description)}</div>
      ${ui.blocks(v.blocks)}
      <div class="actions">${ui.linkButton(v.externalUrl, 'Watch on external site')}<a class="btn btn-outline" href="/videos/${esc(cat.slug)}">More in ${esc(cat.title)}</a>${ui.shareButton('video')}</div>
      ${ui.pager(prev, next)}
    </div>`,
  });
  const related = relatedSection('More Videos', cat.title, relatedTo(cat.videos, v).map(videoCard(cat)));
  return page({ title: v.title, description: v.description, image: v.thumbnail, lead: cat.title, crumbs: [VIDEOS, { label: cat.title, href: `/videos/${cat.slug}` }, { label: 'Video' }], body: body + related, after: ui.bindShare });
}

/* ================= Programs ================= */
export async function programPage({ slug }) {
  // Always read the saved version, so changes made in the dashboard show without a stale or stand-in copy.
  const { programs } = await load('programs', { live: true });
  const p = need(programs.find((x) => x.slug === slug));
  const photos = visiblePhotos(p.photos);
  const resources = (p.resources || []).map((r) => {
    const url = ui.safeUrl(r.file) || ui.safeUrl(r.url);
    return url ? `<li class="resource-row"><span>${esc(r.label)}</span>${ui.docButton(url, 'Open', { primary: false, title: r.label })}</li>` : '';
  }).filter(Boolean).join('');
  const body = [
    photoCarousel(p, photos),
    ui.section({ id: 'description', eyebrow: 'About the Program', title: 'Overview', body: `<div class="program-copy prose">${contentText(p.description)}</div>` }),
    ui.section({ id: 'objectives', eyebrow: p.title, title: 'Objectives', alt: true, body: p.objectives?.length ? `<div class="program-list">${ui.bullets(p.objectives)}</div>` : ui.emptyState('No objectives yet', 'Program objectives will be added here.') }),
    ui.section({ id: 'activities', eyebrow: p.title, title: 'Activities', body: p.activities?.length ? `<div class="program-list">${ui.bullets(p.activities)}</div>` : ui.emptyState('No activities yet', 'Program activities will be added here.') }),
    p.blocks?.length ? ui.section({ id: 'more', body: ui.blocks(p.blocks) }) : '',
    resources ? ui.section({ id: 'resources', eyebrow: p.title, title: 'Related Resources', alt: true, body: `<ul class="resource-list">${resources}</ul>` }) : '',
  ].join('');
  const onPage = [['description', 'Overview'], ['objectives', 'Objectives'], ['activities', 'Activities'], ...(resources ? [['resources', 'Resources']] : [])];
  const subnav = `<nav class="subnav" aria-label="On this page"><div class="container"><ul>${onPage.map(([id, label]) => `<li><a href="#${id}">${label}</a></li>`).join('')}</ul></div></nav>`;
  return page({ title: p.title, lead: p.tagline, description: p.tagline || [].concat(p.description || [])[0], image: photos[0]?.src, crumbs: [{ label: 'Programs', href: '/programs' }, { label: p.title }], body, subnav, after: mountPhotoCarousel });
}

/* ================= Section index pages (/videos, /programs) ================= */
export function sectionIndex(key) {
  const cfg = {
    videos: { title: 'Videos', file: 'videos', list: 'categories', base: '/videos', cta: 'Browse Videos', about: 'Video collections of the Center for Philippine Studies.', text: (c) => c.description },
    programs: { title: 'Programs', file: 'programs', list: 'programs', base: '/programs', cta: 'View Program', about: 'Programs of the Center for Philippine Studies.', text: (c) => c.tagline },
  }[key];
  return async () => {
    const data = await load(cfg.file);
    const cards = data[cfg.list].map((c) => ui.card({ href: `${cfg.base}/${c.slug}`, title: c.title, text: cfg.text(c), cta: cfg.cta }));
    return page({ title: cfg.title, description: cfg.about, crumbs: [{ label: cfg.title }], body: ui.section({ title: `All ${cfg.title}`, eyebrow: cfg.title, body: ui.grid(cards, 'people') }) });
  };
}

/* ================= Bulletin articles ================= */
const BULLETIN = { label: 'Bulletin', href: '/bulletin.html' };
const KINDS = { news: { label: 'News', href: '/bulletin.html#news' }, announcement: { label: 'Announcements', href: '/bulletin.html#announcements' } };
const postHref = (p) => `/bulletin/${encodeURIComponent(p.slug)}`;
const postMedia = (p) => ({ src: p.cover_image, settings: p.cover_settings, alt: '', label: 'No image', kind: 'thumb' });

export async function bulletinArticle({ slug }) {
  const db = window.cpsSupabase;
  if (!db) throw new Error('The news service is not available right now.');
  const feed = () => db.from('posts').select('*').in('status', ['published', 'scheduled']);
  const { data: post, error } = await feed().eq('slug', slug).maybeSingle();
  if (error) throw new Error('This article could not be loaded right now.');
  // A signed-in admin can read drafts; the public page still shows only live ones.
  need(post && window.cpsVisibility.isLive(post) ? post : null);
  const kind = KINDS[post.category] || KINDS.news;
  const { data: others } = await feed().eq('category', post.category).order('published_at', { ascending: false }).limit(20);
  const related = (others || []).filter((p) => p.slug !== post.slug && p.slug && window.cpsVisibility.isLive(p)).slice(0, 3);
  const cover = ui.safeUrl(post.cover_image);
  const postContent = String(post.content || '');
  // New articles use sanitized rich HTML; legacy plain-text articles keep their paragraph layout.
  const renderedPostContent = /<\/?[a-z][^>]*>/i.test(postContent)
    ? window.cpsBlocks.sanitizeToString(postContent)
    : ui.paragraphs(postContent.split(/\n\s*\n/).filter((t) => t.trim()));
  const body = ui.section({
    body: `<article class="article">
      ${cover ? `<figure class="article-cover"><img src="${esc(cover)}" alt="${esc(post.cover_settings?.alt || '')}"${post.cover_settings && Object.keys(post.cover_settings).length ? ` data-cms-image="${esc(JSON.stringify(post.cover_settings))}"` : ''}></figure>` : ''}
      ${ui.byline({ date: ui.fmtDate(post.published_at || post.publish_at), tags: [kind.label] })}
      ${post.excerpt ? `<p class="lead-text">${esc(post.excerpt)}</p>` : ''}
      <div class="prose">${renderedPostContent}</div>
      ${ui.blocks(post.blocks)}
      <div class="actions"><a class="btn btn-outline" href="${kind.href}">More ${kind.label.toLowerCase()}</a></div>
      ${ui.articleTools(ui.citation({ authors: '', year: ui.yearOf(post.published_at || post.publish_at), title: post.title }))}
    </article>`,
  }) + ui.relatedList(`More ${kind.label}`, related.map((p) => ({ href: postHref(p), title: p.title, date: ui.fmtDate(p.published_at) })));
  return page({ title: post.title, description: post.excerpt || String(post.content || '').split(/\n\s*\n/)[0], image: post.cover_image, type: 'article', crumbs: [BULLETIN, kind, { label: 'Article' }], body, after: ui.bindShare });
}

/* ================= Search ================= */
export function searchPage() {
  const body = ui.section({
    body: `<div class="search-page">
      <form class="search-form" id="pageSearchForm" role="search" action="/search" method="get">
        <label class="visually-hidden" for="pageSearchInput">Search the website</label>
        <span class="search-icon">${ui.ICON.search}</span>
        <input id="pageSearchInput" class="search-input" type="search" name="q" placeholder="Search articles, books, videos, news…" autocomplete="off" enterkeyhint="search">
        <button type="submit" class="search-submit"><span class="search-submit-text">Search</span><span class="search-submit-icon">${ui.ICON.search}</span></button>
      </form>
      <p class="placeholder-note" id="searchNotice" role="alert" hidden><span></span> <button type="button" class="chip">Try again</button></p>
      <div class="chips" id="searchTypes" role="group" aria-label="Filter results by type"></div>
      <p class="filter-status" id="searchResultStatus" role="status" aria-live="polite" tabindex="-1"></p>
      <ul class="result-list" id="searchResults"></ul>
      <nav class="pages" id="searchPages" aria-label="Search result pages"></nav>
    </div>`,
  });
  return page({ title: 'Search', description: 'Search the Center for Philippine Studies website.', crumbs: [{ label: 'Search' }], body, after: bindSearch });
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
        <a class="btn btn-outline" href="/insights">Insights</a>
        <a class="btn btn-outline" href="/videos">Videos</a>
        <a class="btn btn-outline" href="/programs">Programs</a>
      </div>
    </div>
  </section>`;
export const notFoundView = () => ({ title: `Page not found | ${SITE}`, html: errorPage({}), notFound: true });
export const errorView = (err) => ({
  title: `Something went wrong | ${SITE}`,
  html: errorPage({ code: '!', heading: 'Content could not be loaded', text: location.hostname === 'localhost' || location.protocol === 'file:'
    ? `${err.message} If you opened this site directly from your files, start the local server instead (node server.js).`
    : 'Please check your connection and refresh the page.' }),
});
