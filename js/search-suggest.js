/* Live suggestions under the header search box. The index is the same one the Search page uses
   (published content only); it is loaded the first time someone types, not on page load. */
(() => {
  'use strict';
  const input = document.getElementById('headerSearchInput');
  const panel = document.getElementById('siteSearchPanel');
  if (!input || !panel) return;
  const form = input.closest('form');
  const list = document.createElement('ul');
  list.className = 'search-suggest'; list.id = 'searchSuggest'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Search suggestions'); list.hidden = true;
  const live = document.createElement('p');
  live.className = 'visually-hidden'; live.setAttribute('role', 'status');
  form.after(list, live);
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', 'searchSuggest');

  let index = null; let timer = 0; let active = -1; let seq = 0;
  const TYPES = { article: 'Article', book: 'Book', video: 'Video', news: 'News', event: 'Event', page: 'Page' };
  const load = () => (index ||= import('/js/search.js').then(async (m) => ({ m, ...(await m.buildIndex()) })).catch(() => ({ m: null, entries: [] })));

  const close = () => { list.hidden = true; list.replaceChildren(); active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const mark = (text, terms) => {
    const frag = document.createDocumentFragment();
    const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
    String(text).split(re).forEach((part, i) => { if (!part) return; if (i % 2) { const m = document.createElement('mark'); m.textContent = part; frag.append(m); } else frag.append(part); });
    return frag;
  };
  const row = (id, href, type, title, terms) => {
    const li = document.createElement('li'); li.id = id; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
    const a = document.createElement('a'); a.href = href; a.tabIndex = -1;
    if (type) { const t = document.createElement('span'); t.className = 'sg-type'; t.textContent = TYPES[type] || type; a.append(t); }
    const s = document.createElement('span'); s.className = 'sg-title'; s.append(terms ? mark(title, terms) : title); a.append(s); li.append(a); return li;
  };
  const setActive = (n) => {
    const items = [...list.children]; if (!items.length) return;
    active = (n + items.length) % items.length;
    items.forEach((li, i) => { li.setAttribute('aria-selected', String(i === active)); li.classList.toggle('is-active', i === active); });
    input.setAttribute('aria-activedescendant', items[active].id); items[active].scrollIntoView({ block: 'nearest' });
  };
  async function run() {
    const q = input.value.trim(); const mine = ++seq;
    if (q.length < 2) { close(); return; }
    const { m, entries } = await load();
    if (mine !== seq || !m) return;
    const found = m.find(entries, q); const terms = m.fold(q).split(/\s+/).filter(Boolean);
    const rows = found.slice(0, 6).map((e, i) => row(`sg-${i}`, e.href, e.type, e.title, terms));
    rows.push(row('sg-all', `/search?q=${encodeURIComponent(q)}`, '', found.length ? `See all ${found.length} result${found.length === 1 ? '' : 's'} for “${q}”` : `No quick matches. Press Enter to search the whole site for “${q}”`, null));
    rows[rows.length - 1].classList.add('sg-all');
    list.replaceChildren(...rows); list.hidden = false; active = -1; input.setAttribute('aria-expanded', 'true'); input.removeAttribute('aria-activedescendant');
    live.textContent = found.length ? `${Math.min(found.length, 6)} suggestions. Use the up and down arrow keys.` : 'No quick matches.';
  }
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 140); });
  input.addEventListener('focus', () => { if (input.value.trim().length >= 2 && list.hidden) run(); else load(); });
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); list.children[active].querySelector('a').click(); }
  });
  list.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the box while clicking
  list.addEventListener('click', (e) => { if (e.target.closest('a')) { setTimeout(() => { close(); input.value = ''; panel.hidden = true; document.getElementById('searchToggle')?.setAttribute('aria-expanded', 'false'); }); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  new MutationObserver(() => { if (panel.hidden) { close(); } }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
})();
