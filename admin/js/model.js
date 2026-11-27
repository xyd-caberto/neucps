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
  const target = lists(next, def).find((l) => gid(l.group) === group);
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
  const target = lists(base, def).find((l) => gid(l.group) === w.group);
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
