/* =========================================================
   Website search. The index is built in the browser from the
   same published content the pages show (CMS or /content),
   so it needs no extra tables.
   ========================================================= */
import { load, insightItems } from './content.js';
import * as ui from './components.js';

const { esc } = ui;
const PER_PAGE = 10;
export const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Visible words of saved content blocks (text only, no markup or addresses). */
export function blockText(list) {
  const out = [];
  const walk = (value, key) => {
    if (Array.isArray(value)) value.forEach((v) => walk(v, key));
    else if (value && typeof value === 'object') { if (value.visibility !== 'hidden') Object.entries(value).forEach(([k, v]) => walk(v, k)); }
    else if (typeof value === 'string') {
      if (key === 'html') out.push(new DOMParser().parseFromString(value.replace(/</g, ' <'), 'text/html').body.textContent);
      else if (['heading', 'title', 'text', 'caption', 'label', 'value'].includes(key)) out.push(value);
    }
  };
  walk(list);
  return out.join(' ');
}
const words = (...parts) => parts.flat().filter(Boolean).join(' ');
const entry = (type, title, href, summary, ...more) => ({
  type, title: String(title || 'Untitled'), href, summary: String(summary || ''),
  head: fold(title), text: fold(words(title, summary, ...more)),
});

async function bulletinsAndEvents() {
  const db = window.cpsSupabase;
  if (!db) throw new Error('The news service is not available.');
  const query = (table) => db.from(table).select('*').in('status', ['published', 'scheduled']).limit(1000);
  const [posts, events] = await Promise.all([query('posts'), query('events')]);
  if (posts.error) throw posts.error;
  if (events.error) throw events.error;
  const live = (rows) => rows.filter((r) => window.cpsVisibility.isLive(r));
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return [
    ...live(posts.data).sort(window.cpsVisibility.rank).map((p) => entry(
      p.category === 'announcement' ? 'Announcements' : 'News', p.title,
      p.slug ? `/bulletin/${encodeURIComponent(p.slug)}` : '/bulletin.html', p.excerpt, p.content, blockText(p.blocks))),
    ...live(events.data).filter((e) => e.event_date >= today).map((e) => entry('Events', e.title, `/events#event-${encodeURIComponent(e.id)}`, words(ui.fmtDate(e.event_date), e.location), e.description)),
  ];
}

/* Each source is independent: one failing leaves the others searchable. */
const SOURCES = [
  bulletinsAndEvents,
  async () => {
    const a = await load('about');
    return [
      entry('Pages', 'About the Center', '/about.html', a.lead, a.heading, a.overview, (a.pillars || []).map((p) => words(p.title, p.text)), blockText(a.blocks)),
      entry('Pages', 'Mission and Vision', '/about.html#mission', a.mission, a.vision),
      entry('Pages', 'Current Board of Advisors', '/about.html#board', 'The Center’s Board of Advisors.', (a.board || []).map((m) => words(m.name, m.position, m.affiliation))),
      entry('Pages', 'Timeline', '/about.html#timeline', 'Milestones in the Center’s history.', (a.timeline || []).map((t) => words(t.date, t.title, t.text))),
    ];
  },
  async () => {
    const j = await load('journal');
    return [entry('Journal', j.title || 'Kaningningan Journal', '/publication', (j.about || [])[0], 'Kaningningan Journal about', j.about, blockText(j.blocks))];
  },
  async () => {
    const d = await load('editorial-board');
    return [entry('Journal', 'Editorial Board', '/publication/editorial-board', d.intro, (d.members || []).map((m) => words(m.name, m.position, m.affiliation)))];
  },
  async () => {
    const d = await load('editorial-policy');
    return (d.sections || []).map((s) => entry('Journal', s.title, `/publication/editorial-policy#${encodeURIComponent(s.id)}`, (s.body || [])[0], 'Editorial Policy', s.body));
  },
  async () => {
    const [{ volumes }, names] = await Promise.all([load('volumes'), authorNames()]);
    return (volumes || []).flatMap((v) => {
      const base = `/publication/volumes/${encodeURIComponent(v.id)}`;
      return [
        entry('Journal', words(`Volume ${v.number}:`, v.title), base, v.description, v.year, blockText(v.blocks)),
        ...(v.articles || []).map((a) => entry('Journal', a.title, `${base}/${encodeURIComponent(a.id)}`, a.abstract, names(a.authors), a.tags, blockText(a.blocks))),
      ];
    });
  },
  async () => {
    const [{ books }, names] = await Promise.all([load('books'), authorNames()]);
    return (books || []).map((b) => entry('Books', b.title, `/publication/books/${encodeURIComponent(b.id)}`, b.description, names(b.authors), b.tags, blockText(b.blocks)));
  },
  async () => {
    const [doc, names] = await Promise.all([load('readings'), authorNames()]);
    return insightItems(doc).map((a) => entry('Insights', a.title, `/insights/${encodeURIComponent(a.key)}`, a.description, names(a.authors), a.tags, a.body, blockText(a.blocks)));
  },
  async () => {
    const [{ research }, names] = await Promise.all([load('research'), authorNames()]);
    return (research || []).map((a) => entry('Research', a.title, `/research/${encodeURIComponent(a.id)}`, a.description, names(a.authors), a.tags, a.body, blockText(a.blocks)));
  },
  async () => {
    const [{ features }, names] = await Promise.all([load('features'), authorNames()]);
    return (features || []).map((a) => entry('Features', a.title, `/features/${encodeURIComponent(a.id)}`, a.description, names(a.authors), a.tags, a.body, blockText(a.blocks)));
  },
  async () => {
    const { categories } = await load('videos');
    return (categories || []).flatMap((c) => [
      entry('Videos', c.title, `/videos/${c.slug}`, c.description),
      ...(c.videos || []).map((v) => entry('Videos', v.title, `/videos/${c.slug}/${encodeURIComponent(v.id)}`, v.description, c.title, v.tags, blockText(v.blocks))),
    ]);
  },
  async () => {
    const { programs } = await load('programs');
    return (programs || []).map((p) => entry('Programs', p.title, `/programs/${p.slug}`, p.tagline, p.description, p.objectives, p.activities, blockText(p.blocks)));
  },
];
async function authorNames() {
  const { authors } = await load('authors').catch(() => ({ authors: [] }));
  const map = new Map((authors || []).map((a) => [a.id, a.name]));
  return (ids) => (ids || []).map((id) => map.get(id) || '').join(' ');
}

export async function buildIndex() {
  const results = await Promise.allSettled(SOURCES.map((source) => source()));
  return {
    entries: results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])),
    failed: results.filter((r) => r.status === 'rejected').length,
    total: results.length,
  };
}

/** Every word must appear; matches in the title rank first. */
export function find(entries, query) {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return entries
    .filter((e) => terms.every((t) => e.text.includes(t)))
    .map((e, order) => ({ e, order, score: terms.reduce((n, t) => n + (e.head.includes(t) ? 1 : 0), 0) }))
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((x) => x.e);
}

const clip = (s) => (s.length > 170 ? `${s.slice(0, 167).trimEnd()}…` : s);

/** Behaviour for the /search page. The address keeps the query, type and page, so results can be shared. */
export function bindSearch(root) {
  const $ = (s) => root.querySelector(s);
  const input = $('#pageSearchInput');
  const status = $('#searchResultStatus');
  const chips = $('#searchTypes');
  const list = $('#searchResults');
  const pages = $('#searchPages');
  const params = new URLSearchParams(location.search);
  let type = params.get('type') || '';
  let page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  let index = null;
  input.value = params.get('q') || '';

  const remember = () => {
    const next = new URLSearchParams(location.search);
    for (const [key, value] of [['q', input.value.trim()], ['type', type], ['page', page > 1 ? String(page) : '']]) {
      if (value) next.set(key, value); else next.delete(key);
    }
    const query = next.toString();
    history.replaceState(history.state, '', `/search${query ? `?${query}` : ''}`);
  };

  function draw() {
    const query = input.value.trim();
    list.innerHTML = ''; chips.innerHTML = ''; pages.innerHTML = '';
    if (!index) return;
    if (!query) { status.textContent = 'Type a word or phrase to search the website.'; return; }
    const matches = find(index.entries, query);
    const counts = new Map();
    matches.forEach((m) => counts.set(m.type, (counts.get(m.type) || 0) + 1));
    if (type && !counts.has(type)) type = '';
    const shown = type ? matches.filter((m) => m.type === type) : matches;
    const last = Math.max(1, Math.ceil(shown.length / PER_PAGE));
    page = Math.min(page, last);

    status.textContent = shown.length
      ? `${shown.length} result${shown.length === 1 ? '' : 's'} for “${query}”${type ? ` in ${type}` : ''}`
      : `No results for “${query}”. Check the spelling or try fewer words.`;
    if (counts.size > 1) {
      chips.innerHTML = [['', 'All', matches.length], ...[...counts].map(([name, n]) => [name, name, n])]
        .map(([value, label, n]) => `<button type="button" class="chip" data-type="${esc(value)}" aria-pressed="${value === type}">${esc(label)} (${n})</button>`).join('');
    }
    list.innerHTML = shown.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((m) => `<li><a class="list-row" href="${esc(m.href)}"><span class="list-row__main"><small>${esc(m.type)}</small><strong>${esc(m.title)}</strong>${m.summary ? `<span>${esc(clip(m.summary))}</span>` : ''}</span><span class="list-row__aside arrow" aria-hidden="true">${ui.ICON.arrow}</span></a></li>`).join('');
    if (last > 1) {
      pages.innerHTML = `<button type="button" class="btn btn-outline" data-page="${page - 1}"${page === 1 ? ' disabled' : ''}>Previous</button><span>Page ${page} of ${last}</span><button type="button" class="btn btn-outline" data-page="${page + 1}"${page === last ? ' disabled' : ''}>Next</button>`;
    }
  }

  async function start() {
    status.textContent = 'Loading search…';
    const built = await buildIndex();
    if (!root.contains(status) || !status.isConnected) return; // the visitor moved on
    const notice = $('#searchNotice');
    if (built.failed === built.total) {
      status.textContent = '';
      notice.hidden = false;
      notice.querySelector('span').textContent = 'Search could not load. Check your connection and try again.';
      return;
    }
    index = built;
    notice.hidden = !built.failed;
    if (built.failed) notice.querySelector('span').textContent = 'Some content could not be loaded, so results may be incomplete.';
    draw();
  }

  const changed = () => { page = 1; draw(); remember(); };
  input.addEventListener('input', changed);
  $('#pageSearchForm').addEventListener('submit', (e) => { e.preventDefault(); changed(); });
  chips.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-type]');
    if (!chip) return;
    type = chip.dataset.type; changed();
    chips.querySelector('[aria-pressed="true"]')?.focus();
  });
  pages.addEventListener('click', (e) => {
    const button = e.target.closest('[data-page]');
    if (!button) return;
    page = Number(button.dataset.page); draw(); remember();
    status.scrollIntoView({ block: 'center' });
    status.focus({ preventScroll: true });
  });
  $('#searchNotice button').addEventListener('click', () => location.reload());
  start();
}
