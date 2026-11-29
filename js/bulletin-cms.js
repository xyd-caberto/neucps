/* Bulletin page: news and announcements with search, category filter and pages.
   The choice is kept in the address (?q=&category=&page=) so it can be shared. */
(() => {
  'use strict';
  const client = window.cpsSupabase;
  const form = document.getElementById('bulletinFilters');
  if (!form) return;
  const input = document.getElementById('bulletinSearch');
  const status = document.getElementById('bulletinStatus');
  const chips = Array.from(form.querySelectorAll('[data-category]'));
  const GROUPS = [
    { key: 'news', section: 'news', host: 'newsPosts', noun: 'news articles', empty: ['News', 'News articles will be posted here.'] },
    { key: 'announcement', section: 'announcements', host: 'announcementPosts', noun: 'announcements', empty: ['Announcements', 'Institutional announcements will be posted here.'] },
  ];
  const OVERVIEW = 6; // posts per section when both are shown
  const PER_PAGE = 9; // posts per page within one category
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  let posts = null;
  let view = read();
  let typing = null;

  function read() {
    const p = new URLSearchParams(location.search);
    const wanted = p.get('category') === 'announcements' ? 'announcement' : p.get('category');
    return { q: (p.get('q') || '').slice(0, 200), category: GROUPS.some((g) => g.key === wanted) ? wanted : '', page: Math.max(1, parseInt(p.get('page'), 10) || 1) };
  }
  function address(next) {
    const p = new URLSearchParams(location.search);
    for (const [key, value] of [['q', next.q.trim()], ['category', next.category], ['page', next.page > 1 ? next.page : '']]) { if (value) p.set(key, value); else p.delete(key); }
    const query = p.toString();
    return `${location.pathname}${query ? `?${query}` : ''}`;
  }
  function go(next, { replace = false, hash = '' } = {}) {
    view = { ...view, ...next };
    history[replace ? 'replaceState' : 'pushState'](null, '', address(view) + hash);
    draw();
  }

  function emptyCard(title, text) {
    const card = el('div', 'empty-card'); const copy = el('div');
    copy.append(el('h3', '', title), el('p', '', text)); card.append(copy); return card;
  }

  function pageLinks(group, page, total) {
    const nav = el('nav', 'pages'); nav.setAttribute('aria-label', `${group.empty[0]} pages`);
    const link = (label, target) => {
      const a = el('a', 'chip', label); a.href = address({ ...view, page: target });
      a.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault(); go({ page: target });
        const heading = document.getElementById(`${group.section}Title`);
        heading.setAttribute('tabindex', '-1'); heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: 'start' });
      });
      return a;
    };
    if (page > 1) nav.append(link('Previous', page - 1));
    nav.append(el('span', '', `Page ${page} of ${total}`));
    if (page < total) nav.append(link('Next', page + 1));
    return nav;
  }

  function draw() {
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.category === view.category)));
    if (document.activeElement !== input) input.value = view.q;
    if (!posts) return;
    const terms = fold(view.q).split(/\s+/).filter(Boolean);
    let found = 0;
    for (const group of GROUPS) {
      const section = document.getElementById(group.section);
      const host = document.getElementById(group.host);
      const wanted = !view.category || view.category === group.key;
      section.hidden = !wanted;
      section.querySelector('.bulletin-extra')?.remove();
      if (!wanted) continue;
      const all = posts.filter((p) => p.record.category === group.key);
      const matching = all.filter((p) => terms.every((t) => p.text.includes(t)));
      found += matching.length;
      const single = Boolean(view.category);
      const pages = Math.max(1, Math.ceil(matching.length / PER_PAGE));
      const page = single ? Math.min(view.page, pages) : 1;
      const top = matching[0]?.record;
      const highlight = !terms.length && Boolean(top?.pinned || top?.featured);
      // A wide highlighted post leaves room for one more, so the rows below stay full.
      const shown = single ? matching.slice((page - 1) * PER_PAGE, page * PER_PAGE) : matching.slice(0, highlight ? OVERVIEW + 1 : OVERVIEW);
      if (!shown.length) {
        host.className = '';
        host.replaceChildren(all.length ? emptyCard('No matches', `No ${group.noun} match “${view.q.trim()}”.`) : emptyCard(...group.empty));
        continue;
      }
      host.className = 'cards';
      const lead = page === 1 && highlight;
      host.replaceChildren(...shown.map((p, i) => window.cpsCards.post(p.record, { lead: lead && i === 0, action: 'Read article' })));
      const extra = el('div', 'bulletin-extra');
      if (single && pages > 1) extra.append(pageLinks(group, page, pages));
      if (!single && matching.length > shown.length) {
        const more = el('button', 'chip', `Show all ${matching.length} ${group.noun}`); more.type = 'button';
        more.addEventListener('click', () => { go({ category: group.key, page: 1 }); chips.find((c) => c.dataset.category === group.key)?.focus(); });
        extra.append(more);
      }
      if (extra.childElementCount) host.after(extra);
    }
    status.textContent = view.q.trim() ? `${found} ${found === 1 ? 'result' : 'results'} for “${view.q.trim()}”` : '';
  }

  let fold = (s) => String(s ?? '').toLowerCase();

  /* A menu link to a section that the filter is hiding shows that section again. */
  function revealSection() {
    const group = GROUPS.find((g) => `#${g.section}` === location.hash);
    if (!group) return;
    if (view.category && view.category !== group.key) { go({ category: '', page: 1 }, { replace: true, hash: location.hash }); document.getElementById(group.section).scrollIntoView(); }
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(typing); go({ q: input.value, page: 1 }, { replace: true }); });
  input.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => go({ q: input.value, page: 1 }, { replace: true }), 250); });
  // A filter button also applies any search still waiting to run, so typed text is never lost.
  chips.forEach((chip) => chip.addEventListener('click', () => { clearTimeout(typing); go({ category: chip.dataset.category, q: input.value, page: 1 }); }));
  window.addEventListener('popstate', () => { view = read(); input.value = view.q; draw(); });
  window.addEventListener('hashchange', revealSection);

  function failed() {
    status.textContent = '';
    for (const group of GROUPS) {
      const host = document.getElementById(group.host);
      const card = emptyCard('Unable to load updates', 'Please check your connection and try again.');
      const retry = el('button', 'chip', 'Try again'); retry.type = 'button'; retry.addEventListener('click', load);
      card.firstChild.append(retry);
      host.className = ''; host.replaceChildren(card);
    }
  }

  async function load() {
    posts = null;
    for (const group of GROUPS) {
      const host = document.getElementById(group.host);
      host.className = 'cards';
      const note = el('p', 'visually-hidden', 'Loading…'); note.setAttribute('role', 'status');
      host.replaceChildren(note, ...[1, 2, 3].map(() => { const s = el('div', 'skeleton skeleton--post'); s.setAttribute('aria-hidden', 'true'); return s; }));
    }
    try {
      if (!client) throw new Error('unavailable');
      const [{ data, error }, tools] = await Promise.all([
        client.from('posts').select('*').in('status', ['published', 'scheduled']).order('published_at', { ascending: false }),
        import('/js/search.js'),
      ]);
      if (error) throw error;
      fold = tools.fold;
      posts = data.filter((p) => window.cpsVisibility.isLive(p)).sort(window.cpsVisibility.rank)
        .map((record) => ({ record, text: fold([record.title, record.excerpt, record.content, tools.blockText(record.blocks)].join(' ')) }));
      draw();
      revealSection();
      window.cpsRealign?.();
    } catch (error) { console.warn('Bulletin content error:', error.message); failed(); }
  }

  input.value = view.q;
  draw();
  load();
})();
