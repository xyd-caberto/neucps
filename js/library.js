/* Digital Publications: the public archive and the page where a publication is read online.
   Data comes from the `publications` table (see supabase/publications.sql). Row level security
   decides what each visitor may see; nothing here is trusted to hide anything. */
import * as ui from './components.js';
import { NotFound } from './views.js';
import { openReader } from './reader.js';

const { esc } = ui;
const BUCKET = 'cps-publications';
const SITE = 'Center for Philippine Studies';
const PAGE = 12;
const COLS = 'id,title,slug,subtitle,authors,editors,abstract,pub_type,pub_year,volume,issue,doi,keywords,category,cover_path,pdf_path,access,allow_download,published_at';
const TYPES = { journal: 'Journal', journal_issue: 'Journal issue', research_paper: 'Research paper', article: 'Article', other: 'Other' };
const RESEARCH = { label: 'Research and Publication', href: '/publication' };
const LIB = { label: 'Digital Publications', href: '/publication/library' };
const db = () => window.cpsSupabase;
const cover = (p) => { const s = ui.safeUrl(p.cover_path); return s ? (/^(https?:)?\//.test(s) ? s : `/${s}`) : ''; };
const names = (a) => (a || []).join(', ');
const slugHref = (p, read) => `/publication/library/${encodeURIComponent(p.slug)}${read ? '?read=1' : ''}`;
const line = (p) => [TYPES[p.pub_type] || p.pub_type, p.pub_year, p.volume && `Vol. ${p.volume}`, p.issue && `No. ${p.issue}`].filter(Boolean).join(' · ');
const badge = (p) => (p.access === 'restricted' ? '<span class="lib-badge lib-badge--lock">Approved readers</span>' : '<span class="lib-badge">Open access</span>');

async function session() { try { return (await db().auth.getSession()).data.session; } catch { return null; } }

/** Small sign-in box for restricted publications: a one-time link by email, for existing reader accounts only. */
function signInBox(root, message) {
  const box = root.querySelector('[data-signin]'); if (!box) return;
  box.hidden = false;
  box.innerHTML = `<p>${esc(message)}</p><form class="lib-signin"><label for="libEmail">Email address</label><div><input id="libEmail" type="email" required autocomplete="email"><button class="btn btn-primary" type="submit">Email me a sign-in link</button></div><p class="lib-note" role="status"></p></form>`;
  box.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const note = box.querySelector('.lib-note'); note.textContent = 'Sending…';
    const { error } = await db().auth.signInWithOtp({ email: e.target.elements[0].value.trim(), options: { shouldCreateUser: false, emailRedirectTo: location.href } });
    note.textContent = error ? 'We could not send a link to that address. Check it, or ask the Center for reader access.' : 'Check your email for the sign-in link, then return to this page.';
  });
}

/* ------------------------------ archive ------------------------------ */
export async function libraryIndex() {
  const q = new URLSearchParams(location.search);
  const html = ui.pageHero({ title: 'Digital Publications', lead: 'Journal issues and research papers from the Center, to read online.', crumbs: [RESEARCH, { label: 'Digital Publications' }] }) + `
    <section class="section page-section"><div class="container">
      <form class="lib-filters" role="search" aria-label="Search publications">
        <label class="lib-field lib-field--grow"><span>Search</span><input type="search" name="q" value="${esc(q.get('q') || '')}" placeholder="Title, author, keyword or DOI"></label>
        <label class="lib-field"><span>Type</span><select name="type"><option value="">All types</option>${Object.entries(TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
        <label class="lib-field"><span>Category</span><select name="category"><option value="">All categories</option></select></label>
        <label class="lib-field"><span>Year</span><select name="year"><option value="">All years</option></select></label>
        <label class="lib-field"><span>Sort by</span><select name="sort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option></select></label>
      </form>
      <p class="lib-count" role="status" aria-live="polite"></p>
      <ul class="lib-list" aria-busy="true"></ul>
      <div class="lib-more"><button type="button" class="btn btn-outline" hidden>Show more</button></div>
    </div></section>`;
  return { title: `Digital Publications | ${SITE}`, description: 'Journal issues and research papers from the Center for Philippine Studies.', html, after: mountArchive };
}

function mountArchive(root) {
  const form = root.querySelector('.lib-filters'); const list = root.querySelector('.lib-list'); const count = root.querySelector('.lib-count'); const more = root.querySelector('.lib-more button');
  let loaded = 0; let total = 0; let token = 0; let timer = 0;
  for (const k of ['type', 'category', 'year', 'sort']) { const v = new URLSearchParams(location.search).get(k); if (v) form.elements[k].value = v; }
  const state = () => Object.fromEntries(['q', 'type', 'category', 'year', 'sort'].map((k) => [k, form.elements[k].value.trim()]));

  const row = (p) => `<li class="lib-item">
    <a class="lib-cover" href="${esc(slugHref(p))}" tabindex="-1" aria-hidden="true">${cover(p) ? `<img src="${esc(cover(p))}" alt="" loading="lazy" width="150" height="200">` : '<span class="lib-cover__blank">PDF</span>'}</a>
    <div class="lib-body">
      <p class="lib-kicker">${esc(line(p))} ${badge(p)}</p>
      <h2 class="lib-title"><a href="${esc(slugHref(p))}">${esc(p.title)}</a></h2>
      ${p.subtitle ? `<p class="lib-sub">${esc(p.subtitle)}</p>` : ''}
      ${p.authors?.length ? `<p class="lib-authors">${esc(names(p.authors))}</p>` : ''}
      ${p.abstract ? `<p class="lib-abstract">${esc(p.abstract.length > 220 ? `${p.abstract.slice(0, 217).trimEnd()}…` : p.abstract)}</p>` : ''}
      <p class="lib-actions"><a class="btn btn-primary" href="${esc(slugHref(p, true))}">Read online</a>${p.allow_download ? `<button type="button" class="btn btn-outline" data-dl="${esc(p.pdf_path || '')}" data-name="${esc(p.slug)}">Download</button>` : ''}</p>
    </div></li>`;

  async function facets() {
    const { data } = await db().from('publications').select('pub_year,category').eq('status', 'published').limit(2000);
    const years = [...new Set((data || []).map((r) => r.pub_year).filter(Boolean))].sort((a, b) => b - a);
    const cats = [...new Set((data || []).map((r) => r.category).filter(Boolean))].sort();
    const keep = new URLSearchParams(location.search);
    form.elements.year.insertAdjacentHTML('beforeend', years.map((y) => `<option value="${y}">${y}</option>`).join(''));
    form.elements.category.insertAdjacentHTML('beforeend', cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join(''));
    for (const k of ['year', 'category']) if (keep.get(k)) form.elements[k].value = keep.get(k);
  }

  async function fetchMore(reset) {
    const mine = ++token; const s = state();
    if (reset) { loaded = 0; list.replaceChildren(); list.setAttribute('aria-busy', 'true'); count.textContent = 'Loading…'; }
    more.hidden = true;
    const u = new URLSearchParams(Object.entries(s).filter(([, v]) => v && !(v === 'newest'))); history.replaceState(history.state, '', `${location.pathname}${u.size ? `?${u}` : ''}`);
    let query = db().from('publications').select(COLS, { count: 'exact' }).eq('status', 'published');
    if (s.type) query = query.eq('pub_type', s.type);
    if (s.category) query = query.eq('category', s.category);
    if (s.year) query = query.eq('pub_year', Number(s.year));
    if (s.q) query = query.ilike('search_text', `%${s.q.toLowerCase().replace(/[%_,()]/g, ' ')}%`);
    query = s.sort === 'title' ? query.order('title', { ascending: true }) : query.order('pub_year', { ascending: s.sort === 'oldest', nullsFirst: false }).order('title', { ascending: true });
    const { data, error, count: n } = await query.range(loaded, loaded + PAGE - 1);
    if (mine !== token) return;
    list.removeAttribute('aria-busy');
    if (error) { count.textContent = ''; list.innerHTML = `<li class="empty-card"><div><p class="empty-card__title">The publications could not be loaded</p><p>Check your connection and <a href="${esc(location.pathname)}">try again</a>.</p></div></li>`; return; }
    total = n ?? data.length; loaded += data.length;
    list.insertAdjacentHTML('beforeend', data.map(row).join(''));
    count.textContent = total ? `Showing ${loaded} of ${total} ${total === 1 ? 'publication' : 'publications'}` : '';
    if (!total) list.innerHTML = `<li class="empty-card"><div><p class="empty-card__title">${Object.values(s).some((v) => v && v !== 'newest') ? 'No publications match your search' : 'No publications yet'}</p><p>${Object.values(s).some((v) => v && v !== 'newest') ? 'Try fewer words or clear a filter.' : 'Digital publications will appear here once they are published.'}</p></div></li>`;
    more.hidden = loaded >= total;
  }
  const refresh = () => { clearTimeout(timer); timer = setTimeout(() => fetchMore(true), 250); };
  form.addEventListener('input', refresh); form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); fetchMore(true); });
  more.addEventListener('click', () => fetchMore(false));
  list.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-dl]'); if (!b) return;
    b.disabled = true;
    const { data, error } = await db().storage.from(BUCKET).createSignedUrl(b.dataset.dl, 60, { download: `${b.dataset.name}.pdf` });
    b.disabled = false;
    if (error) { count.textContent = 'You need reader access to download this publication.'; return; }
    location.href = data.signedUrl;
  });
  facets().then(() => fetchMore(true), () => fetchMore(true));
  return () => { token += 1; clearTimeout(timer); };
}

/* ------------------------------ one publication ------------------------------ */
export async function libraryDetail({ slug }) {
  const { data, error } = await db().from('publications').select(COLS).eq('slug', slug).maybeSingle();
  if (error) throw error;
  const crumbs = [RESEARCH, LIB];
  if (!data) {
    const user = await session();
    if (user) throw new NotFound();
    return { title: `Publication | ${SITE}`, html: ui.pageHero({ title: 'Publication not available', lead: 'It may not exist, or it may be open only to approved readers.', crumbs: [...crumbs, { label: 'Publication' }] })
      + `<section class="section page-section"><div class="container"><div data-signin class="lib-signin-box"></div><p><a class="btn btn-outline" href="/publication/library">Back to all publications</a></p></div></section>`,
    after: (root) => signInBox(root, 'If you have reader access, sign in to continue.') };
  }
  const p = data;
  const doi = p.doi && (/^10\./.test(p.doi) ? `<a href="https://doi.org/${esc(encodeURI(p.doi))}" rel="noopener noreferrer">${esc(p.doi)}</a>` : esc(p.doi));
  const facts = [['Authors', names(p.authors)], ['Editors', names(p.editors)], ['Publication', [TYPES[p.pub_type], p.pub_year].filter(Boolean).join(', ')], ['Volume', p.volume], ['Issue', p.issue], ['Category', p.category], ['Keywords', names(p.keywords)], ['DOI', doi, true], ['Access', p.access === 'restricted' ? 'Approved readers only' : 'Open access']]
    .filter(([, v]) => v).map(([k, v, raw]) => `<div><dt>${k}</dt><dd>${raw ? v : esc(v)}</dd></div>`).join('');
  const html = ui.pageHero({ title: p.title, lead: p.subtitle || '', crumbs: [...crumbs, { label: 'Publication' }] }) + `
    <section class="section page-section"><div class="container">
      <div class="detail">
        <div class="detail__media">${cover(p) ? `<img class="lib-detail-cover" src="${esc(cover(p))}" alt="Cover of ${esc(p.title)}" width="300" height="400">` : ''}</div>
        <div class="detail__body">
          <dl class="lib-facts">${facts}</dl>
          ${p.abstract ? `<h2 class="lib-h">Abstract</h2><p class="lib-abstract-full">${esc(p.abstract)}</p>` : ''}
          <p class="lib-actions"><button type="button" class="btn btn-primary" data-read ${p.pdf_path ? '' : 'disabled'}>${p.pdf_path ? 'Read online' : 'PDF not yet available'}</button>${p.allow_download && p.pdf_path ? '<button type="button" class="btn btn-outline" data-download>Download PDF</button>' : ''}</p>
          <div data-signin class="lib-signin-box" hidden></div>
        </div>
      </div>
      <div id="readerHost" class="reader-host"></div>
    </div></section>`;
  return { title: `${p.title} | ${SITE}`, description: p.abstract ? p.abstract.slice(0, 200) : p.subtitle || p.title, type: 'article', html, after: (root) => mountDetail(root, p) };
}

function mountDetail(root, p) {
  const host = root.querySelector('#readerHost'); const readBtn = root.querySelector('[data-read]'); let reader = null; let gone = false;
  const sign = async (seconds, opts) => { const { data, error } = await db().storage.from(BUCKET).createSignedUrl(p.pdf_path, seconds, opts); if (error) throw error; return data.signedUrl; };
  async function read() {
    if (reader || !p.pdf_path) return;
    readBtn.disabled = true; host.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    try {
      await sign(60); // fail early, with a clear message, when the visitor may not open it
    } catch { readBtn.disabled = false; host.innerHTML = '<p class="reader-status is-error" role="alert">You need reader access to open this publication.</p>'; signInBox(root, 'Sign in with the email address that was approved for reading.'); return; }
    reader = await openReader(host, { title: p.title, getUrl: () => sign(3600), getDownloadUrl: p.allow_download ? () => sign(60, { download: `${p.slug}.pdf` }) : null,
      onClose: () => { reader = null; readBtn.disabled = false; readBtn.focus(); } });
    if (gone) reader.close();
  }
  readBtn?.addEventListener('click', read);
  root.querySelector('[data-download]')?.addEventListener('click', async (e) => { e.target.disabled = true; try { location.href = await sign(60, { download: `${p.slug}.pdf` }); } catch { signInBox(root, 'Sign in to download this publication.'); } e.target.disabled = false; });
  if (new URLSearchParams(location.search).has('read')) read();
  return () => { gone = true; reader?.close(); };
}
