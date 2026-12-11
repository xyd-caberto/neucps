/* Pure content-model helpers (no DOM, no network) so they can be unit tested.
   A "collection" is a list inside a JSON document, optionally split into groups
   (e.g. readings.categories[].articles). The published document lives in
   site_content; the admin working copy lives in content_drafts. */
export const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

const stable = (v) => (Array.isArray(v) ? v.map(stable)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v);
export const same = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));

export function lists(doc, def) {
  if (!def.groups) return [{ group: null, items: (doc[def.list] ||= []) }];
  return (doc[def.groups] || []).map((g) => ({ group: g, items: (g[def.list] ||= []) }));
}
const gid = (group) => (group ? group.slug : '');

/* A "flat" collection (Insights) is stored in categories but has none in the dashboard.
   Existing entries stay where they are; new ones go to the first stored category. */
export const defaultGroup = (doc, def) => (doc[def.groups] || [])[0]?.slug ?? def.flat.slug;
function groupList(doc, def, slug) {
  const find = () => lists(doc, def).find((l) => gid(l.group) === slug);
  if (!find() && def.flat) (doc[def.groups] ||= []).push({ slug, title: def.flat.title, description: '', [def.list]: [] });
  return find();
}

export function find(doc, def, id) {
  for (const { group, items } of lists(doc, def)) {
    const index = items.findIndex((x) => x[def.idKey] === id);
    if (index >= 0) return { group: gid(group), items, index, item: items[index] };
  }
  return null;
}

export const allIds = (doc, def) => lists(doc, def).flatMap((l) => l.items.map((x) => x[def.idKey]));

export function uniqueId(base, taken) {
  const root = slugify(base) || 'item';
  let id = root;
  for (let n = 2; taken.includes(id); n += 1) id = `${root}-${n}`;
  return id;
}
export const slugify = (v) => String(v ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

/** 'draft' (not public), 'published', or 'changed' (public, with unpublished edits). */
export function statusOf(working, published, def, id) {
  const flag = working._workflow?.[id];
  if (flag) return flag;
  const w = find(working, def, id);
  const p = find(published, def, id);
  if (!p) return 'draft';
  return w && w.group === p.group && same(w.item, p.item) ? 'published' : 'changed';
}

export function remove(doc, def, id) {
  const next = clone(doc);
  const hit = find(next, def, id);
  if (hit) hit.items.splice(hit.index, 1);
  return next;
}

/** Insert or replace one entry. New entries go at `at` (default: end). */
export function put(doc, def, item, group = '', at) {
  const next = clone(doc);
  const hit = find(next, def, item[def.idKey]);
  if (hit && hit.group === group) { hit.items[hit.index] = clone(item); return next; }
  if (hit) hit.items.splice(hit.index, 1);
  const target = groupList(next, def, group);
  if (!target) throw new Error('That category no longer exists. Reload the page.');
  target.items.splice(at ?? target.items.length, 0, clone(item));
  return next;
}

/** Copy ONE entry from the working copy into the published document, leaving
    every other entry's unpublished edits private. */
export function publishEntry(published, working, def, id) {
  const w = find(working, def, id);
  if (!w) throw new Error('Entry not found.');
  const p = find(published, def, id);
  if (p && p.group === w.group) return put(published, def, w.item, w.group);
  const base = remove(published, def, id);
  const target = groupList(base, def, w.group);
  if (!target) throw new Error('That category is not on the public site.');
  // Place it after the closest earlier sibling that is already public.
  let at = 0;
  for (let i = w.index - 1; i >= 0; i -= 1) {
    const j = target.items.findIndex((x) => x[def.idKey] === w.items[i][def.idKey]);
    if (j >= 0) { at = j + 1; break; }
  }
  return put(base, def, w.item, w.group, at);
}

export function move(doc, def, id, step) {
  const next = clone(doc);
  const hit = find(next, def, id);
  if (!hit) return next;
  const to = hit.index + step;
  if (to < 0 || to >= hit.items.length) return next;
  [hit.items[hit.index], hit.items[to]] = [hit.items[to], hit.items[hit.index]];
  return next;
}

/** Apply the working order to the published list without publishing anything else. */
export function syncOrder(published, working, def) {
  const next = clone(published);
  for (const { group, items } of lists(next, def)) {
    const source = lists(working, def).find((l) => gid(l.group) === gid(group));
    const order = (source?.items || []).map((x) => x[def.idKey]);
    const rank = (x) => { const i = order.indexOf(x[def.idKey]); return i < 0 ? order.length : i; };
    items.sort((a, b) => rank(a) - rank(b));
  }
  return next;
}

const isHttp = (v) => /^https?:\/\//i.test(v);
export function validUrl(v, { httpsOnly = false } = {}) {
  if (!v) return true;
  if (httpsOnly) return /^https:\/\/\S+$/i.test(v);
  return isHttp(v) || (!/^[a-z][a-z0-9+.-]*:/i.test(v) && !v.startsWith('//'));
}

/** Every place a stored file URL is referenced, for safe deletion. */
export function findUsage(url, sources) {
  const hits = [];
  for (const { label, value } of sources) if (JSON.stringify(value ?? '').includes(url)) hits.push(label);
  return hits;
}

/** Review/archive labels live only in the private working copy. */
export function setFlag(doc, id, flag) {
  const next = clone(doc);
  const flags = { ...(next._workflow || {}) };
  if (flag) flags[id] = flag; else delete flags[id];
  if (Object.keys(flags).length) next._workflow = flags; else delete next._workflow;
  return next;
}

const blank = (v) => v === undefined || v === null || v === '' || (typeof v === 'object' && !Object.keys(v).length);
/** Top-level fields that differ. Missing, empty and null all count as the same. */
export function changes(before, after) {
  return [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])]
    .filter((k) => !(blank(before?.[k]) && blank(after?.[k])) && !same(before?.[k] ?? null, after?.[k] ?? null))
    .map((field) => ({ field, before: before?.[field], after: after?.[field] }));
}

/** Readable text for a value, used when comparing versions. */
export function describe(v, depth = 0) {
  if (blank(v)) return '(empty)';
  const pad = '  '.repeat(depth);
  if (Array.isArray(v)) return v.map((x, i) => (typeof x === 'object' && x ? `${pad}${i + 1}.\n${describe(x, depth + 1)}` : `${pad}• ${x}`)).join('\n');
  if (typeof v === 'object') return Object.entries(v).filter(([k, x]) => k !== 'id' && !blank(x)).map(([k, x]) => (typeof x === 'object' ? `${pad}${k}:\n${describe(x, depth + 1)}` : `${pad}${k}: ${describe(x)}`)).join('\n');
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return String(v).replace(/<\/(p|h2|h3|h4|li|tr|blockquote)>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();
}

/* ---------- Site settings checks (menus, SEO, redirects, categories) ---------- */
const trimPath = (p) => String(p || '').trim().replace(/(.)\/+$/, '$1');
const isLink = (v) => /^(https?:\/\/|mailto:|tel:)/i.test(v) || (!/^[a-z][a-z0-9+.-]*:/i.test(v) && !String(v).startsWith('//'));

export function checkMenus({ menus = [], footerLinks = [] }) {
  const problems = [];
  const bad = (v) => v && !isLink(v);
  if (!menus.some((g) => !g.hidden)) problems.push('Keep at least one menu visible.');
  for (const g of menus) {
    if (!g.hidden && !g.href && !(g.items || []).some((i) => !i.hidden)) problems.push(`Menu "${g.label || '(no label)'}" needs a link or at least one visible dropdown link.`);
    for (const link of [g, ...(g.items || [])]) if (bad(link.href)) problems.push(`"${link.label}" has a link that is not allowed.`);
    for (const i of g.items || []) if (!i.href) problems.push(`Dropdown link "${i.label || '(no label)'}" needs a link.`);
  }
  for (const l of footerLinks) if (!l.href || bad(l.href)) problems.push(`Footer link "${l.label || '(no label)'}" needs a valid link.`);
  return problems;
}

export function checkHero({ slides = [], interval }) {
  const problems = [];
  const seconds = (v) => v === undefined || v === '' || (/^\d+$/.test(String(v).trim()) && Number(v) >= 3 && Number(v) <= 60);
  if (!slides.some((s) => !s.hidden)) problems.push('Keep at least one slide visible.');
  if (slides.length > 8) problems.push('Use no more than 8 slides.');
  if (!seconds(interval)) problems.push('Seconds per slide must be a whole number from 3 to 60.');
  slides.forEach((s, i) => {
    const name = `Slide ${i + 1}`;
    if (!s.hidden && !s.src) problems.push(`${name} needs an image (or hide it).`);
    if (!seconds(s.duration)) problems.push(`${name}: time on screen must be a whole number from 3 to 60 seconds.`);
    if (Boolean(s.buttonLabel) !== Boolean(s.buttonLink)) problems.push(`${name}: a button needs both a label and a link.`);
    if (s.buttonLink && !isLink(s.buttonLink)) problems.push(`${name}: the button link is not allowed.`);
    if ((s.text || s.buttonLabel) && !s.title) problems.push(`${name}: add a slide heading to show its own text or button.`);
  });
  return problems;
}

/** Turn a saved banner, old (three fixed positions) or new, into editable slides. */
export function heroSlides(doc, defaults) {
  if (doc?.version === 2) return clone(doc);
  return { version: 2, slides: defaults.map((d, i) => {
    const old = doc?.slides?.[i];
    const base = { id: `slide-${i + 1}` };
    if (!old?.src) return { ...base, src: d.src, imageSettings: { alt: old?.alt || d.alt } };
    return { ...base, src: old.src, imageSettings: { ...old.imageSettings, alt: old.alt || old.imageSettings?.alt || '', fit: old.imageSettings?.fit ?? old.fit } };
  }) };
}

export function checkDates({ startDate, endDate, enabled, message }) {
  const problems = [];
  if (enabled && !String(message || '').trim()) problems.push('Write a message before turning the announcement on.');
  if (startDate && endDate && endDate < startDate) problems.push('The last day cannot be before the first day.');
  return problems;
}

export function checkSeo({ pages = [] }) {
  const problems = [];
  const seen = new Set();
  for (const { path } of pages) {
    const p = trimPath(path);
    if (!p.startsWith('/') || p.startsWith('//') || /[?#\s]/.test(p)) problems.push(`"${path || ''}" is not a page address. Start with /, for example /about.html.`);
    else if (seen.has(p)) problems.push(`${p} is listed twice.`);
    seen.add(p);
  }
  return problems;
}

/* Addresses that always exist, so a redirect from them would never run. */
const REAL_PAGES = ['/', '/index.html', '/about.html', '/about', '/bulletin.html', '/bulletin', '/search', '/publication', '/readings', '/videos', '/programs'];
export function checkRedirects({ rules = [] }, resolve) {
  const problems = [];
  const seen = new Set();
  for (const rule of rules) {
    const from = trimPath(rule.from);
    const to = String(rule.to || '').trim();
    const name = from || '(empty)';
    if (!from.startsWith('/') || from.startsWith('//') || /[?#\s]/.test(from)) problems.push(`Old address "${name}" must start with / and have no ? or #.`);
    else if (REAL_PAGES.includes(from)) problems.push(`${from} is an existing page, so a redirect from it would never run.`);
    else if (from === '/admin' || from.startsWith('/admin/')) problems.push('Admin addresses cannot be redirected.');
    if (seen.has(from)) problems.push(`${name} is listed twice.`);
    seen.add(from);
    if (!(/^https:\/\/\S+$/i.test(to) || (to.startsWith('/') && !to.startsWith('//') && !/\s/.test(to)))) problems.push(`New address for ${name} must start with / or https://.`);
    else if (resolve && !resolve(rules, from)) problems.push(`${name} leads back to itself.`);
  }
  return problems;
}

export function checkCategories(rows) {
  const problems = [];
  const seen = new Set();
  for (const row of rows) {
    const label = String(row.title || '').trim();
    if (!label) problems.push('Every category needs a title.');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(row.slug || '')) problems.push(`The URL slug for "${label || '(no title)'}" may use lowercase letters, numbers and single hyphens.`);
    else if (seen.has(row.slug)) problems.push(`The URL slug "${row.slug}" is used twice.`);
    seen.add(row.slug);
  }
  return problems;
}

/** Apply edited category rows to a document. `original` is the slug a row started with. */
export function applyCategories(doc, def, rows) {
  const next = clone(doc);
  const before = next[def.groups] || [];
  const used = new Set(rows.map((r) => r.original).filter(Boolean));
  const kept = rows.map((r) => {
    const old = before.find((g) => g.slug === r.original) || { [def.list]: [] };
    return { ...old, slug: r.slug, title: r.title.trim(), description: r.description || '' };
  });
  for (const g of before) {
    if (used.has(g.slug)) continue;
    if (g[def.list]?.length) throw new Error(`"${g.title}" still has entries. Move or delete them before deleting the category.`);
  }
  next[def.groups] = kept;
  return next;
}
