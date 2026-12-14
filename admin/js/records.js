/* Bulletin (posts table) and Events (events table) managers. */
import { db, state, h, button, confirmDialog, toast, busy, run, loading, empty, failure, pageHead, pill, select, labelled, formatDate, modal, replaceUrl, can } from './ui.js';
import { imageField } from './media.js';
import { slugify, uniqueId } from './model.js';
import { previewCard } from './preview.js';
import { blocksField, richTextField, validateBlocks } from './blocks-editor.js';
import { createAutosave } from './autosave.js';
import { showHistory, confirmPublish } from './history.js';

const pad = (n) => String(n).padStart(2, '0');
export const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (v) => formatDate(`${v}T12:00:00`);
export const visibility = (row) => window.cpsVisibility.state(row);
/* "Committed" items are public now or will become public without another click,
   so autosave must never write to them directly. */
const committed = (status) => status === 'published' || status === 'scheduled';
const unfinished = (status) => status === 'draft' || status === 'in_review';
/* Mirrors the database rules in supabase/cms-roles.sql. */
const mayDelete = (r) => (can('content.delete') && (can('content.publish') || !committed(r.status))) || (unfinished(r.status) && r.author_id === state.user.id);
const CONTENT_SKIP = ['id', 'status', 'publish_at', 'expires_at', 'published_at', 'created_at', 'updated_at', 'author_id'];
const content = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => !CONTENT_SKIP.includes(k)));
const toLocalInput = (iso) => (iso ? `${localDate(new Date(iso))}T${pad(new Date(iso).getHours())}:${pad(new Date(iso).getMinutes())}` : '');
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);
const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const statusesFor = (cfg) => (state.setup.publishing
  ? [['draft', 'Draft'], ['in_review', 'In review'], ['scheduled', 'Scheduled'], ['published', 'Published'], ['expired', 'Expired'], ['archived', 'Archived'], ...(cfg.table === 'events' ? [['cancelled', 'Cancelled']] : [])]
  : cfg.statuses);
const FLAGS = { bulletin: [['pinned', 'Pin to the top'], ['featured', 'Feature (highlighted)'], ['show_on_home', 'Show on the homepage']], events: [['show_on_home', 'Show on the homepage']] };

export const TYPES = {
  bulletin: {
    table: 'posts', title: 'Bulletin', lead: 'News and announcements shown on the bulletin page and homepage.', noun: 'post', off: 'archived', offLabel: 'Archive',
    statuses: [['draft', 'Draft'], ['published', 'Published'], ['archived', 'Archived']],
    blank: () => ({ title: '', slug: '', category: 'news', excerpt: '', content: '', status: 'draft', cover_image: null, cover_settings: {} }),
    meta: (r) => `${r.category === 'news' ? 'News' : 'Announcement'} · Updated ${formatDate(r.updated_at)}`,
    fields: [['title', 'Title *', 'text', 180], ['category', 'Type', [['news', 'News'], ['announcement', 'Announcement']]], ['slug', 'URL slug *', 'text', 200], ['excerpt', 'Short summary', 'textarea', 400], ['content', 'Article text', 'richtext']],
  },
  events: {
    table: 'events', title: 'Events and Calendar', lead: 'Plan events and publish them to the homepage.', noun: 'event', off: 'cancelled', offLabel: 'Cancel event',
    statuses: [['draft', 'Draft'], ['published', 'Published'], ['cancelled', 'Cancelled']],
    blank: () => ({ title: '', event_date: localDate(), start_time: null, end_time: null, location: '', description: '', status: 'draft', cover_image: null, cover_settings: {} }),
    meta: (r) => [day(r.event_date), r.start_time?.slice(0, 5), r.location || 'No venue'].filter(Boolean).join(' · '),
    fields: [['title', 'Event title *', 'text', 180], ['event_date', 'Date *', 'date'], ['start_time', 'Start time', 'time'], ['end_time', 'End time', 'time'], ['location', 'Venue or location', 'text', 200], ['description', 'Description', 'richtext']],
  },
};

/* A published item has no separate draft row, so its autosave is a private copy. */
const recoveryKey = (type, id) => `autosave:${TYPES[type].table}:${id}`;

export function validateRecord(type, r) {
  const out = [];
  if (!r.title.trim()) out.push('Title is required.');
  if (type === 'bulletin' && !slugify(r.slug)) out.push('URL slug is required.');
  if (type === 'bulletin') out.push(...validateBlocks(r.blocks));
  if (type === 'events') {
    if (!r.event_date) out.push('Date is required.');
    if (r.start_time && r.end_time && r.end_time <= r.start_time) out.push('The end time must be later than the start time.');
  }
  if (committed(r.status)) {
    const start = r.status === 'scheduled' ? Date.parse(r.publish_at || '') : Date.now();
    if (r.status === 'scheduled' && !r.publish_at) out.push('Choose a “Publish at” date and time to schedule.');
    if (r.expires_at && Date.parse(r.expires_at) <= Math.max(start || 0, Date.now())) out.push('“Remove from website at” must be in the future and after the publish time.');
  }
  return out;
}

function toRow(type, r) {
  const keys = [...TYPES[type].fields.map((f) => f[0]), 'status', 'cover_image', ...(state.setup.imageColumns ? ['cover_settings'] : []), ...(type === 'bulletin' && state.setup.postBlocks ? ['blocks'] : []),
    ...(state.setup.publishing ? [...FLAGS[type].map((f) => f[0]), 'publish_at', 'expires_at'] : [])];
  const row = Object.fromEntries(keys.map((k) => [k, r[k]]));
  if ('blocks' in row) row.blocks ||= [];
  row.title = r.title.trim(); row.updated_at = new Date().toISOString();
  // The public date of a scheduled post is its scheduled time.
  if (type === 'bulletin') { row.slug = slugify(r.slug); row.published_at = r.status === 'scheduled' ? r.publish_at : r.status === 'published' ? (r.published_at || row.updated_at) : null; }
  else { row.start_time ||= null; row.end_time ||= null; }
  return row;
}

export async function recordsPage(root, type, action, id) {
  const cfg = TYPES[type];
  const base = `#/${type}`;
  root.replaceChildren(loading());
  let rows = await run(db.from(cfg.table).select('*').order(type === 'events' ? 'event_date' : 'created_at', { ascending: type === 'events' }));
  if (action) {
    const existing = action === 'new' ? null : rows.find((r) => r.id === id);
    const copy = existing && state.setup.drafts ? await run(db.from('content_drafts').select('content').eq('content_key', recoveryKey(type, existing.id)).maybeSingle()) : null;
    return editor(root, type, existing, action, copy?.content);
  }

  const filters = { q: '', status: '', category: '', when: type === 'events' ? 'upcoming' : '' };
  let view = 'list';
  let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const host = h('div');
  const reload = async () => { rows = await run(db.from(cfg.table).select('*').order(type === 'events' ? 'event_date' : 'created_at', { ascending: type === 'events' })); draw(); };

  const setStatus = (btn, r, status, message) => busy(btn, async () => {
    const issues = status === 'published' ? validateRecord(type, { ...r, status }) : [];
    if (issues.length) throw new Error(issues.join(' '));
    const patch = { status, updated_at: new Date().toISOString() };
    // "Publish" on a not-yet-live scheduled post means now, so its date is reset.
    if (type === 'bulletin') patch.published_at = status === 'published' ? (r.status === 'scheduled' && visibility(r) === 'scheduled' ? patch.updated_at : r.published_at || patch.updated_at) : null;
    if (state.setup.publishing) patch.publish_at = null;
    const hit = await run(db.from(cfg.table).update(patch).eq('id', r.id).select('id'));
    if (!hit?.length) throw new Error('Nothing changed. The item was removed, or your role does not allow this.');
    toast(message); await reload();
  });

  const duplicate = (btn, r) => busy(btn, async () => {
    const copy = { ...r, title: `${r.title} (copy)`.slice(0, 180), status: 'draft', published_at: null, publish_at: null, expires_at: null, pinned: false, featured: false };
    if (type === 'bulletin') copy.slug = uniqueId(`${r.slug}-copy`, rows.map((x) => x.slug));
    await run(db.from(cfg.table).insert({ ...toRow(type, copy), author_id: state.user.id })); toast('Duplicated as a draft.'); await reload();
  });

  const rowActions = (r) => h('div', { class: 'row-actions' },
    h('a', { class: 'btn-a btn-a--secondary', href: `${base}/edit/${r.id}`, 'aria-label': `Edit ${r.title}` }, 'Edit'),
    h('details', { class: 'menu' }, h('summary', { class: 'btn-a btn-a--secondary', 'aria-label': `More actions for ${r.title}` }, 'More'), h('div', {},
      button('Duplicate', (e) => duplicate(e.target, r)),
      !can('content.publish') ? null : !committed(r.status) ? button('Publish', (e) => setStatus(e.target, r, 'published', 'Published.')) : button('Move to draft', (e) => setStatus(e.target, r, 'draft', 'Moved to draft.')),
      can('content.publish') && r.status === 'scheduled' ? button('Publish now', (e) => setStatus(e.target, r, 'published', 'Published.')) : null,
      can('content.publish') && r.status !== cfg.off ? button(cfg.offLabel, async (e) => { const b = e.target; if (await confirmDialog(`${cfg.offLabel}?`, `"${r.title}" will no longer appear publicly.`, cfg.offLabel)) setStatus(b, r, cfg.off, 'Status updated.'); }) : null,
      !mayDelete(r) ? null : button('Delete', async (e) => {
        const b = e.target;
        if (await confirmDialog('Delete permanently?', `"${r.title}" will be deleted. This cannot be undone.`)) busy(b, async () => {
          const gone = await run(db.from(cfg.table).delete().eq('id', r.id).select('id'));
          if (!gone?.length) throw new Error('Nothing was deleted. Check your permissions.');
          if (state.setup.drafts) await run(db.from('content_drafts').delete().eq('content_key', recoveryKey(type, r.id)));
          toast('Deleted.'); await reload();
        });
      }, 'danger'))));

  const matches = (r) => (!filters.status || visibility(r) === filters.status) && (!filters.category || r.category === filters.category)
    && (!filters.q || [r.title, r.excerpt, r.content, r.description, r.location, r.slug].some((v) => (v || '').toLowerCase().includes(filters.q.toLowerCase())));

  function calendar() {
    const today = localDate();
    const start = month.getDay(); const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells = Array.from({ length: Math.ceil((start + count) / 7) * 7 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i - start + 1));
    const shift = (n) => () => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); draw(); };
    return h('div', { class: 'card' }, h('div', { class: 'cal-head' }, h('h2', {}, month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })),
      h('div', { class: 'row' }, button('Previous', shift(-1)), button('Today', () => { month = new Date(new Date().getFullYear(), new Date().getMonth(), 1); draw(); }), button('Next', shift(1)))),
    h('div', { class: 'calendar' }, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => h('div', { class: 'cal-day' }, d)), cells.map((d) => {
      const k = localDate(d);
      return h('div', { class: `cal-cell${d.getMonth() !== month.getMonth() ? ' is-outside' : ''}${k === today ? ' is-today' : ''}` }, h('span', {}, d.getDate()),
        rows.filter((r) => r.event_date === k && matches(r)).map((r) => h('a', { class: `cal-event cal-event--${visibility(r)}`, href: `${base}/edit/${r.id}`, title: `${r.title} (${visibility(r).replace('_', ' ')})` }, r.title)));
    })));
  }

  function draw() {
    if (view === 'calendar') { host.replaceChildren(calendar()); return; }
    const today = localDate();
    let shown = rows.filter((r) => matches(r) && (!filters.when || (filters.when === 'upcoming') === (r.event_date >= today)));
    if (filters.when === 'past') shown = [...shown].reverse();
    host.replaceChildren(shown.length ? h('table', { class: 'table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Title'), h('th', {}, 'Status'), h('th', {}, h('span', { class: 'sr-only' }, 'Actions')))),
      h('tbody', {}, shown.map((r) => h('tr', {}, h('td', { 'data-label': 'Title' }, h('div', { class: 'cell-title' }, h('span', { class: 'row-thumb' }, r.cover_image ? h('img', { src: r.cover_image, alt: '' }) : null), h('div', {}, h('strong', {}, r.title), h('small', {}, [cfg.meta(r), r.pinned && 'Pinned', r.featured && 'Featured', visibility(r) === 'scheduled' && `Goes live ${when(r.publish_at)}`, r.expires_at && committed(r.status) && `${visibility(r) === 'expired' ? 'Expired' : 'Expires'} ${when(r.expires_at)}`].filter(Boolean).join(' · '))))),
        h('td', { 'data-label': 'Status' }, pill(visibility(r))), h('td', {}, rowActions(r))))))
      : empty(`No ${cfg.noun}s to show`, rows.length ? 'Try a different search or filter.' : `Add your first ${cfg.noun}.`));
  }

  const bar = h('div', { class: 'toolbar' },
    labelled('Search', h('input', { type: 'search', onInput: (e) => { filters.q = e.target.value; draw(); } })),
    labelled('Status', select([['', 'All statuses'], ...statusesFor(cfg)], '', (v) => { filters.status = v; draw(); })),
    type === 'bulletin' ? labelled('Type', select([['', 'All types'], ['news', 'News'], ['announcement', 'Announcements']], '', (v) => { filters.category = v; draw(); }))
      : labelled('When (list view)', select([['upcoming', 'Upcoming'], ['past', 'Past'], ['', 'All events']], 'upcoming', (v) => { filters.when = v; draw(); })),
    type === 'events' ? labelled('View', select([['list', 'List'], ['calendar', 'Calendar']], 'list', (v) => { view = v; draw(); })) : null);
  root.replaceChildren(pageHead(cfg.title, cfg.lead, h('a', { class: 'btn-a btn-a--primary', href: `${base}/new` }, `Add ${cfg.noun}`)), bar, host);
  draw();
}

function editor(root, type, existing, action, recovery, restored = false) {
  const cfg = TYPES[type];
  if (action === 'edit' && !existing) { root.replaceChildren(empty('Not found', 'It may have been deleted.', h('a', { href: `#/${type}` }, 'Back to the list'))); return; }
  // Restoring overlays the recovery copy but never changes the public status by itself.
  const r = { ...cfg.blank(), ...(existing || {}), ...(restored ? { ...recovery.record, ...(recovery.schedule && state.setup.publishing ? recovery.schedule : {}), status: existing.status } : {}) };
  r.cover_settings ||= {};
  r.blocks = JSON.parse(JSON.stringify(r.blocks || []));
  let id = existing?.id || null;
  let slugTouched = Boolean(id);
  const saved = h('span', { class: 'save-state', role: 'status' });
  const status = h('span', {}, pill(visibility(r)));
  let storedStatus = existing?.status;
  let storedStart = existing?.publish_at;
  const publisher = can('content.publish');
  // Without publish rights, anything beyond draft or review can only be read.
  const locked = () => !publisher && Boolean(storedStatus) && !unfinished(storedStatus);
  const dropRecovery = () => (publisher && state.setup.drafts && id ? run(db.from('content_drafts').delete().eq('content_key', recoveryKey(type, id))) : null);
  const auto = createAutosave({ view: root, status: saved, enabled: () => Boolean(id) && !locked() && (!committed(storedStatus) || state.setup.drafts), persist: async () => {
    const issues = validateRecord(type, { ...r, status: 'draft' });
    if (issues.length) throw new Error(issues[0]);
    if (committed(storedStatus)) {
      const record = toRow(type, { ...r, status: storedStatus });
      await run(db.from('content_drafts').upsert({ content_key: recoveryKey(type, id), content: { record, at: new Date().toISOString() }, updated_by: state.user.id, updated_at: new Date().toISOString() }, { onConflict: 'content_key' }));
      return 'Private recovery copy autosaved (website unchanged)';
    }
    // The status filter stops an autosave touching an item that went public elsewhere.
    const row = toRow(type, { ...r, status: storedStatus });
    const hit = await run(db.from(cfg.table).update(row).eq('id', id).eq('status', storedStatus).select('id'));
    if (!hit?.length) throw new Error('This item was changed or deleted elsewhere. Reload the page.');
    return 'Autosaved';
  } });
  const changed = () => auto.touch();
  const controls = {};
  const form = h('form', { class: 'card editor', onSubmit: (e) => e.preventDefault() }, cfg.fields.map(([name, label, kind, max]) => {
    const onInput = (value) => {
      r[name] = value; changed();
      if (name === 'slug') slugTouched = true;
      if (name === 'title' && type === 'bulletin' && !slugTouched) { r.slug = slugify(value); controls.slug.value = r.slug; }
    };
    const el = Array.isArray(kind) ? select(kind, r[name], onInput)
      : kind === 'richtext' ? richTextField(label, r[name] || '', onInput)
        : h(kind === 'textarea' ? 'textarea' : 'input', { type: kind === 'textarea' ? null : kind, rows: name === 'content' ? 12 : 4, maxlength: max, onInput: (e) => onInput(e.target.value) });
    if (!Array.isArray(kind) && kind !== 'richtext') el.value = (kind === 'time' ? r[name]?.slice(0, 5) : r[name]) || '';
    controls[name] = el;
    return kind === 'richtext' ? el : labelled(label, el);
  }),
  imageField('Cover image', r.cover_image, r.cover_settings, (src, settings) => { r.cover_image = src || null; r.cover_settings = settings; changed(); },
    state.setup.imageColumns ? '' : 'Run the database setup to save alt text, fit and focal point for this image.', { adjust: state.setup.imageColumns, shape: 'thumb' }),
  type !== 'bulletin' ? null : state.setup.postBlocks ? blocksField('Content blocks', r, 'blocks', changed, {}) : h('p', { class: 'notice' }, 'Run supabase/cms-blocks.sql to add rich text and content blocks to bulletin posts.'));

  const dateTime = (name, label, hint) => {
    const el = h('input', { type: 'datetime-local', value: toLocalInput(r[name]), onInput: (e) => { r[name] = fromLocalInput(e.target.value); changed(); } });
    return labelled(label, el, hint);
  };
  if (state.setup.publishing) {
    if (!id) r.show_on_home = true;
    form.append(h('fieldset', {}, h('legend', {}, 'Publishing options'),
      h('div', { class: 'checks' }, FLAGS[type].map(([name, label]) => h('label', {}, h('input', { type: 'checkbox', checked: r[name] === true || (name === 'show_on_home' && r[name] !== false), onChange: (e) => { r[name] = e.target.checked; changed(); } }), ' ', label))),
      h('div', { class: 'toolbar' }, dateTime('publish_at', 'Publish at (for Schedule)'), dateTime('expires_at', 'Remove from website at (optional)')),
      h('small', {}, `Times use this device’s time zone (${Intl.DateTimeFormat().resolvedOptions().timeZone}).`)));
  } else form.append(h('p', { class: 'notice' }, 'Run supabase/cms-publishing.sql for scheduling, expiry, pinning, review and history.'));

  const save = (nextStatus, btn) => busy(btn, () => auto.exclusive(async () => {
    const previous = r.status;
    const previousStart = r.publish_at;
    const previousDate = r.published_at;
    r.status = nextStatus;
    if (nextStatus !== 'scheduled') {
      // Publishing now replaces any future schedule, including its public date.
      if (nextStatus === 'published' && Date.parse(r.publish_at || '') > Date.now()) r.published_at = null;
      if (state.setup.publishing && nextStatus === 'published') r.publish_at = null;
    }
    const issues = validateRecord(type, r);
    if (nextStatus === 'scheduled' && r.publish_at && Date.parse(r.publish_at) <= Date.now() && !(previous === 'scheduled' && r.publish_at === storedStart)) issues.push('“Publish at” has already passed. Choose a future time, or use Publish.');
    if (issues.length) { r.status = previous; r.publish_at = previousStart; r.published_at = previousDate; modal({ title: 'Please fix these first', body: h('ul', {}, issues.map((i) => h('li', {}, i))) }); return false; }
    const row = toRow(type, r);
    try {
      const data = id ? await run(db.from(cfg.table).update(row).eq('id', id).select().single())
        : await run(db.from(cfg.table).insert({ ...row, author_id: state.user.id }).select().single());
      id = data.id; Object.assign(r, data);
    } catch (e) { r.status = previous; r.publish_at = previousStart; r.published_at = previousDate; throw e; }
    const rebuild = !storedStatus || storedStatus !== r.status;
    storedStatus = r.status; storedStart = r.publish_at;
    await dropRecovery();
    status.replaceChildren(pill(visibility(r))); saved.textContent = `Saved at ${new Date().toLocaleTimeString()}`;
    replaceUrl(`#/${type}/edit/${id}`);
    toast(visibility(r) === 'published' ? 'Published. The public website is updated.' : visibility(r) === 'scheduled' ? `Scheduled. It goes live ${when(r.publish_at)}.` : 'Saved. This item is not visible to the public.');
    // Rebuild only when the buttons must change, and never over newer typing.
    if (rebuild) setTimeout(() => { if (root.isConnected && !state.dirty) editor(root, type, { ...r }, 'edit'); }, 0);
    return true;
  }));

  const preview = () => previewCard({ title: r.title, kicker: type === 'events' ? [r.event_date && day(r.event_date), r.location].filter(Boolean).join(' · ') : r.category,
    text: type === 'events' ? r.description : r.excerpt, body: type === 'events' ? [] : (r.content || '').split(/\n\s*\n/).filter(Boolean), blocks: type === 'events' ? [] : r.blocks, image: r.cover_image, imageSettings: r.cover_settings });
  const restoreFrom = (record, at) => editor(root, type, { ...r, id, status: storedStatus }, 'edit', { record, at }, true);
  const history = () => showHistory({ source: cfg.table, recordKey: id, current: content(r), pick: (row) => {
    // Only compare fields the editor can actually save.
    const keys = Object.keys(content(toRow(type, { ...cfg.blank(), ...row })));
    return Object.fromEntries(keys.map((k) => [k, row[k]]));
  }, onRestore: (old, row) => restoreFrom(old, row.created_at) });

  // What the website shows now, so publishing can list exactly what will change.
  let live = existing && storedStatus === 'published' ? content(existing) : null;
  const publishNow = async (e) => {
    const b = e.target;
    if (!await confirmPublish({ before: live, after: content(r), first: !live })) return;
    await save('published', b);
    if (storedStatus === 'published') live = content(r);
  };
  const main = storedStatus === 'published' ? ['Update published', 'published'] : storedStatus === 'scheduled' ? ['Update schedule', 'scheduled'] : ['Publish', 'published'];

  const offer = publisher && recovery?.record && !restored ? h('div', { class: 'notice' }, h('p', {}, `There are autosaved changes from ${new Date(recovery.at).toLocaleString()} that were never published.`),
    h('div', { class: 'row' }, button('Restore them', () => { editor(root, type, existing, action, { ...recovery, record: content(recovery.record), schedule: { publish_at: recovery.record.publish_at, expires_at: recovery.record.expires_at } }, true); }, 'primary'),
      button('Discard them', (e) => busy(e.target, async () => { await dropRecovery(); offer.remove(); }), 'danger'))) : '';
  const review = state.setup.publishing && !committed(storedStatus)
    ? button('Send for review', (e) => save('in_review', e.target), publisher ? 'secondary' : 'primary') : null;
  const actions = locked() ? [button('Preview', preview)] : [
    state.setup.publishing && id ? button('History', history) : null, button('Preview', preview),
    button('Save as draft', async (e) => { const b = e.target; if (committed(storedStatus) && !await confirmDialog('Take off the website?', 'This item is public or scheduled. Saving it as a draft stops that.', 'Save as draft')) return; save('draft', b); }, 'secondary', { 'data-shortcut': 'save', title: 'Save draft (Ctrl+S)' }),
    review,
    ...(publisher ? [
      state.setup.publishing && storedStatus !== 'scheduled' ? button('Schedule', async (e) => { const b = e.target; if (storedStatus === 'published' && !await confirmDialog('Hide until the scheduled time?', 'This item is public now. Scheduling it hides it until the new time.', 'Schedule')) return; save('scheduled', b); }) : null,
      storedStatus === 'scheduled' ? button('Publish now', publishNow) : null,
      button(main[0], (e) => (main[1] === 'published' ? publishNow(e) : save(main[1], e.target)), 'primary', { 'data-shortcut': 'publish', title: 'Publish (Ctrl+Enter)' })] : [])];
  // A disabled fieldset also disables the buttons inside image and block editors.
  const body = locked() ? h('fieldset', { class: 'readonly', disabled: true }, form) : form;
  const notice = publisher ? '' : h('p', { class: 'notice' }, locked() ? 'You can view this item. Changing it needs publishing permission.' : 'You can save drafts and send them for review. Someone with publishing permission publishes them.');
  root.replaceChildren(offer, pageHead(id ? `Edit ${cfg.noun}` : `New ${cfg.noun}`, publisher ? 'Saving a published item as a draft takes it off the public website.' : '', h('a', { class: 'btn-a btn-a--secondary', href: `#/${type}` }, 'Back to list')), notice, body,
    h('div', { class: 'action-bar' }, h('div', {}, status, saved), h('div', { class: 'row' }, actions)));
  if (restored) { auto.touch(); saved.textContent = 'Restored. Not yet published.'; }
}
