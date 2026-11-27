/* One management page per website section: list, search, edit, duplicate,
   reorder, draft/publish and delete. */
import { state, h, button, modal, confirmDialog, toast, busy, loading, empty, failure, pageHead, pill, select, labelled, replaceUrl } from './ui.js';
import { COLLECTIONS, SINGLES } from './schemas.js';
import * as M from './model.js';
import { loadDoc, update } from './store.js';
import { renderFields, validate } from './forms.js';
import { previewPage } from './preview.js';
import { createAutosave } from './autosave.js';
import { showHistory } from './history.js';

const TITLES = { volumes: 'Volumes', books: 'Books', readings: 'Readings', videos: 'Videos', 'editorial-board': 'Editorial Board', authors: 'Authors', programs: 'Programs' };
const titleOf = (def, x) => x[def.titleKey || 'title'] || '(untitled)';
const draftNotice = () => (state.setup.drafts ? null : h('p', { class: 'notice' }, 'Drafts are off until supabase/cms-upgrade.sql has been run. For now, saving publishes straight to the website.'));
const problems = (list) => modal({ title: 'Please fix these first', body: h('ul', {}, list.map((p) => h('li', {}, p))) });

export async function collectionPage(root, key, action, id) {
  const def = COLLECTIONS[key];
  if (!def) throw new Error('Unknown section.');
  if (action) return entryEditor(root, def, key, action === 'new' ? null : id);
  const filters = { q: '', status: '', group: '' };
  const host = h('div');
  const bar = h('div', { class: 'toolbar' });
  root.replaceChildren(pageHead(TITLES[key], `Add, edit and publish ${def.noun} entries.`, h('a', { class: 'btn-a btn-a--primary', href: `#/collection/${key}/new` }, `Add ${def.noun}`)), draftNotice() || '', bar, host);
  let doc;

  const act = (btn, change, message) => busy(btn, async () => { doc = await update(key, change); toast(message); draw(); });

  function actions(entry, group, status, index, total) {
    const eid = entry[def.idKey]; const name = titleOf(def, entry);
    const duplicate = (e) => {
      if (!state.setup.drafts) { toast('Run the database setup to use drafts before duplicating.', 'error'); return; }
      act(e.target, ({ published, working }) => {
        const hit = M.find(working, def, eid);
        if (!hit) throw new Error('This entry was removed. Reload the page.');
        const copy = M.clone(hit.item);
        copy[def.idKey] = M.uniqueId(`${eid}-copy`, [...M.allIds(working, def), ...M.allIds(published, def)]);
        copy[def.titleKey || 'title'] = `${name} (copy)`;
        return { published, working: M.put(working, def, copy, hit.group, hit.index + 1) };
      }, 'Duplicated as a draft.');
    };
    const reorder = (step) => (e) => act(e.target, ({ published, working }) => { const next = M.move(working, def, eid, step); return { working: next, published: M.syncOrder(published, next, def) }; }, 'Order updated (applies to the live site).');
    return h('div', { class: 'row-actions' },
      h('a', { class: 'btn-a btn-a--secondary', href: `#/collection/${key}/edit/${encodeURIComponent(eid)}`, 'aria-label': `Edit ${name}` }, 'Edit'),
      h('details', { class: 'menu' }, h('summary', { class: 'btn-a btn-a--secondary', 'aria-label': `More actions for ${name}` }, 'More'), h('div', {},
        button('Duplicate', duplicate),
        status !== 'published' ? button('Publish', async (e) => {
          const issues = validate(def.fields, entry);
          if (issues.length) return problems(issues);
          return act(e.target, ({ published, working }) => ({ working: M.setFlag(working, eid, null), published: M.publishEntry(published, working, def, eid) }), 'Published.');
        }) : null,
        M.find(doc.published, def, eid) && state.setup.drafts ? button('Unpublish', async (e) => {
          const btn = e.target;
          if (await confirmDialog('Unpublish?', `"${name}" will be removed from the public website and kept as a draft.`, 'Unpublish')) act(btn, ({ published, working }) => ({ working, published: M.remove(published, def, eid) }), 'Unpublished.');
        }) : null,
        state.setup.drafts && status !== 'in_review' && status !== 'published' && status !== 'archived' ? button('Send for review', (e) => act(e.target, ({ published, working }) => ({ published, working: M.setFlag(working, eid, 'in_review') }), 'Marked as in review.')) : null,
        status === 'in_review' || status === 'archived' ? button('Remove review/archive label', (e) => act(e.target, ({ published, working }) => ({ published, working: M.setFlag(working, eid, null) }), 'Label removed.')) : null,
        state.setup.drafts && status !== 'archived' ? button('Archive', async (e) => {
          const btn = e.target;
          if (await confirmDialog('Archive?', `"${name}" will be removed from the public website and kept in the archive.`, 'Archive')) act(btn, ({ published, working }) => ({ working: M.setFlag(working, eid, 'archived'), published: M.remove(published, def, eid) }), 'Archived.');
        }) : null,
        button('Move up', reorder(-1), 'secondary', { disabled: index === 0 }), button('Move down', reorder(1), 'secondary', { disabled: index === total - 1 }),
        button('Delete', async (e) => {
          const btn = e.target;
          const extra = key === 'authors' ? ' Entries that credit this author will show "Author placeholder".' : '';
          if (await confirmDialog('Delete permanently?', `"${name}" will be deleted from the website and from drafts.${extra} This cannot be undone.`)) act(btn, ({ published, working }) => ({ published: M.remove(published, def, eid), working: M.setFlag(M.remove(working, def, eid), eid, null) }), 'Deleted.');
        }, 'danger'))));
  }

  function draw() {
    const rows = [];
    for (const { group, items } of M.lists(doc.working, def)) {
      if (filters.group && group?.slug !== filters.group) continue;
      items.forEach((entry, index) => {
        const status = M.statusOf(doc.working, doc.published, def, entry[def.idKey]);
        if (filters.status && status !== filters.status) return;
        if (filters.q && !JSON.stringify(entry).toLowerCase().includes(filters.q.toLowerCase())) return;
        const src = def.image && entry[def.image];
        rows.push(h('tr', {},
          h('td', { 'data-label': 'Title' }, h('div', { class: 'cell-title' }, def.image ? h('span', { class: 'row-thumb' }, src ? h('img', { src: /^(https?:)?\//.test(src) ? src : `/${src}`, alt: '' }) : null) : null,
            h('div', {}, h('strong', {}, titleOf(def, entry)), h('small', {}, [group?.title, def.summary?.(entry)].filter(Boolean).join(' · '))))),
          h('td', { 'data-label': 'Status' }, pill(status)),
          h('td', {}, actions(entry, group, status, index, items.length))));
      });
    }
    host.replaceChildren(rows.length ? h('table', { class: 'table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Title'), h('th', {}, 'Status'), h('th', {}, h('span', { class: 'sr-only' }, 'Actions')))), h('tbody', {}, rows))
      : empty(`No ${def.noun} entries to show`, filters.q || filters.status || filters.group ? 'Try a different search or filter.' : `Add your first ${def.noun}.`));
  }

  function categorySettings() {
    const group = M.lists(doc.working, def).find((l) => l.group.slug === filters.group)?.group;
    if (!group) { toast('Choose a category first.', 'error'); return; }
    const data = { title: group.title, description: group.description };
    const m = modal({ title: 'Category settings', body: renderFields(def.groupFields, data, () => {}), actions: [button('Cancel', () => m.close()), button('Save and publish', (e) => busy(e.target, async () => {
      if (!data.title.trim()) throw new Error('Title is required.');
      doc = await update(key, (d) => { for (const side of [d.published, d.working]) Object.assign(side[def.groups].find((g) => g.slug === group.slug) || {}, data); return d; });
      m.close(); toast('Category saved.'); build();
    }), 'primary')] });
  }

  function build() {
    const groups = def.groups ? M.lists(doc.working, def).map((l) => [l.group.slug, l.group.title]) : null;
    bar.replaceChildren(
      labelled('Search', h('input', { type: 'search', placeholder: 'Search all fields', value: filters.q, onInput: (e) => { filters.q = e.target.value; draw(); } })),
      labelled('Status', select([['', 'All statuses'], ['published', 'Published'], ['changed', 'Unpublished changes'], ['draft', 'Draft'], ['in_review', 'In review'], ['archived', 'Archived']], filters.status, (v) => { filters.status = v; draw(); })),
      ...(groups ? [labelled('Category', select([['', 'All categories'], ...groups], filters.group, (v) => { filters.group = v; draw(); })), button('Category settings', categorySettings)] : []));
    draw();
  }

  async function load() {
    host.replaceChildren(loading());
    try { doc = await loadDoc(key); build(); } catch (e) { host.replaceChildren(failure(e, load)); }
  }
  await load();
}

async function entryEditor(root, def, key, id, restore) {
  root.replaceChildren(loading());
  const doc = await loadDoc(key);
  const authors = def.fields.some((f) => f.type === 'authors' || f.fields?.some((g) => g.type === 'authors'))
    ? (await loadDoc('authors')).working.authors || [] : [];
  const hit = id ? M.find(doc.working, def, id) : null;
  if (id && !hit) { root.replaceChildren(empty('Entry not found', 'It may have been deleted.', h('a', { href: `#/collection/${key}` }, 'Back to the list'))); return; }
  const groups = def.groups ? M.lists(doc.working, def).map((l) => [l.group.slug, l.group.title]) : null;
  const item = restore ? M.clone(restore.item) : hit ? M.clone(hit.item) : {};
  let group = restore && (!groups || groups.some(([g]) => g === restore.group)) ? restore.group : hit ? hit.group : groups?.[0]?.[0] || '';
  let isNew = !hit;
  const status = h('span');
  const saved = h('span', { class: 'save-state', role: 'status' });
  const showStatus = (d) => status.replaceChildren(pill(isNew ? 'draft' : M.statusOf(d.working, d.published, def, item[def.idKey])));
  let current = doc;
  // New entries are not autosaved: their web address is fixed by the first save.
  const auto = createAutosave({ view: root, status: saved, enabled: () => state.setup.drafts && !isNew, persist: async () => {
    const issues = validate(def.fields, item);
    if (issues.length) throw new Error(issues[0]);
    current = await update(key, ({ published, working }) => {
      if (!M.find(working, def, item[def.idKey])) throw new Error('This entry was deleted elsewhere.');
      return { published, working: M.put(working, def, item, group) };
    });
    showStatus(current);
    return 'Draft autosaved';
  } });
  const changed = () => auto.touch();

  const ensureId = (d) => {
    if (item[def.idKey]) return;
    item[def.idKey] = M.uniqueId(titleOf(def, item), [...M.allIds(d.working, def), ...M.allIds(d.published, def)]);
  };

  async function save(publish, btn) {
    const issues = validate(def.fields, item);
    if (issues.length) return problems(issues);
    return busy(btn, () => auto.exclusive(async () => {
      const wasNew = isNew;
      current = await update(key, ({ published, working }) => {
        if (wasNew) ensureId({ working, published });
        else if (!M.find(working, def, item[def.idKey])) throw new Error('This entry was deleted elsewhere. Copy your text, then reload.');
        let next = M.put(working, def, item, group);
        if (publish) next = M.setFlag(next, item[def.idKey], null);
        return { working: next, published: publish ? M.publishEntry(published, next, def, item[def.idKey]) : published };
      });
      isNew = false; saved.textContent = `Saved at ${new Date().toLocaleTimeString()}`; showStatus(current);
      toast(publish ? 'Published. The public website is updated.' : 'Draft saved. The public website is unchanged.');
      if (wasNew) { replaceUrl(`#/collection/${key}/edit/${encodeURIComponent(item[def.idKey])}`); }
      return true;
    }));
  }

  const history = () => showHistory({
    source: 'site_content', recordKey: key, current: { ...item, _category: group },
    note: 'History lists published versions. Unpublished drafts are not kept as versions.',
    pick: (row) => { const found = M.find(M.clone(row.content || {}), def, item[def.idKey]); return found ? { ...found.item, _category: found.group } : null; },
    onRestore: async ({ _category, ...old }) => {
      await entryEditor(root, def, key, item[def.idKey], { item: old, group: _category });
    },
  });

  function preview() {
    const copy = M.clone(item);
    copy[def.idKey] ||= 'preview-entry';
    const next = M.put(current.working, def, copy, group);
    const docs = { [key]: next };
    if (authors.length) docs.authors = { authors };
    const routes = { 'editorial-board': '/publication/editorial-board' };
    const route = def.route ? def.route(encodeURIComponent(copy[def.idKey]), group) : routes[key];
    if (route) previewPage(route, docs); else toast('Author profiles appear on the pages of their books and articles. Preview one of those.', 'error');
  }

  root.replaceChildren(
    pageHead(isNew ? `New ${def.noun}` : `Edit ${def.noun}`, '', h('a', { class: 'btn-a btn-a--secondary', href: `#/collection/${key}` }, 'Back to list')),
    draftNotice() || '',
    h('form', { class: 'card editor', onSubmit: (e) => e.preventDefault() },
      groups ? labelled('Category', select(groups, group, (v) => { group = v; changed(); })) : null,
      !isNew ? h('p', { class: 'muted' }, `Web address ID: ${item[def.idKey]} (fixed so existing links keep working)`) : null,
      renderFields(def.fields, item, changed, { authors }),
      item.placeholder ? h('label', {}, h('input', { type: 'checkbox', checked: true, onChange: (e) => { item.placeholder = e.target.checked; changed(); } }), ' Show the “Placeholder” label on the website') : null),
    h('div', { class: 'action-bar' }, h('div', {}, status, saved),
      h('div', { class: 'row' }, state.setup.publishing && !isNew ? button('History', history) : null, button('Preview', preview), state.setup.drafts ? button('Save draft', (e) => save(false, e.target)) : null, button('Publish', (e) => save(true, e.target), 'primary'))));
  showStatus(doc);
  if (restore) { changed(); saved.textContent = 'Restored. Publish to update the website.'; }
}

export async function singlePage(root, name, restore) {
  const def = SINGLES[name];
  if (!def) throw new Error('Unknown page.');
  root.replaceChildren(loading());
  let doc = await loadDoc(def.key);
  const data = { ...M.clone(doc.working), ...(restore || {}) };
  if (restore) for (const f of def.fields) for (const n of [f.name, `${f.name}Settings`]) if (!(n in restore)) delete data[n];
  const status = h('span'); const saved = h('span', { class: 'save-state', role: 'status' });
  const auto = createAutosave({ view: root, status: saved, enabled: () => state.setup.drafts, persist: async () => {
    const issues = validate(def.fields, data);
    if (issues.length) throw new Error(issues[0]);
    doc = await update(def.key, ({ published, working }) => ({ published, working: merge(working) }));
    showStatus();
    return 'Draft autosaved';
  } });
  const touched = () => auto.touch();
  const mine = (source) => Object.fromEntries(def.fields.flatMap((f) => [f.name, `${f.name}Settings`]).map((n) => [n, source[n]]));
  // An empty list means the same as no list, so it is not an "unpublished change".
  const filled = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));
  const showStatus = () => status.replaceChildren(pill(M.same(filled(mine(doc.working)), filled(mine(doc.published))) ? 'published' : 'changed'));
  // Only this page's fields are written, so lists sharing the document are left alone.
  const merge = (target) => {
    const next = { ...target };
    for (const f of def.fields) for (const n of [f.name, `${f.name}Settings`]) { if (data[n] === undefined) delete next[n]; else next[n] = M.clone(data[n]); }
    return next;
  };
  const save = (publish, btn) => {
    const issues = validate(def.fields, data);
    if (issues.length) return problems(issues);
    return busy(btn, () => auto.exclusive(async () => {
      doc = await update(def.key, ({ published, working }) => ({ working: merge(working), published: publish ? merge(published) : published }));
      saved.textContent = `Saved at ${new Date().toLocaleTimeString()}`; showStatus();
      toast(publish ? 'Published. The public website is updated.' : 'Draft saved. The public website is unchanged.');
      return true;
    }));
  };
  const discard = async (e) => {
    const btn = e.target;
    if (!await confirmDialog('Discard draft changes?', 'This page returns to the published version.', 'Discard')) return;
    for (const f of def.fields) for (const n of [f.name, `${f.name}Settings`]) { if (doc.published[n] === undefined) delete data[n]; else data[n] = M.clone(doc.published[n]); }
    state.dirty = true;
    await save(false, btn);
    if (!state.dirty) await singlePage(root, name);
  };
  const preview = () => previewPage(def.route, { [def.key]: merge(doc.working) });
  const history = () => showHistory({
    source: 'site_content', recordKey: def.key, current: mine(data),
    note: 'History lists published versions. Unpublished drafts are not kept as versions.',
    pick: (row) => Object.fromEntries(Object.entries(mine(row.content || {})).filter(([, v]) => v !== undefined)),
    onRestore: (old) => singlePage(root, name, old),
  });
  root.replaceChildren(pageHead(def.title, 'Changes reach the public website only when you publish.'), draftNotice() || '',
    h('form', { class: 'card editor', onSubmit: (e) => e.preventDefault() }, renderFields(def.fields, data, touched)),
    h('div', { class: 'action-bar' }, h('div', {}, status, saved), h('div', { class: 'row' }, state.setup.publishing ? button('History', history) : null, state.setup.drafts ? button('Discard draft', discard) : null, button('Preview', preview),
      state.setup.drafts ? button('Save draft', (e) => save(false, e.target)) : null, button('Publish', (e) => save(true, e.target), 'primary'))));
  showStatus();
  if (restore) { touched(); saved.textContent = 'Restored. Publish to update the website.'; }
}
