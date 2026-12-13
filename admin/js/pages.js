/* Dashboard overview and website appearance pages. */
import { db, state, h, toast, busy, run, loading, empty, failure, button, pageHead, pill, select, labelled, formatDate, icon } from './ui.js';
import { COLLECTIONS } from './schemas.js';
import * as M from './model.js';
import { loadDoc, update } from './store.js';
import { renderFields } from './forms.js';
import { localDate, visibility } from './records.js';
import { previewPage } from './preview.js';

export async function dashboard(root) {
  root.replaceChildren(pageHead('Dashboard', `Signed in as ${state.user.email}`), loading());
  try {
    const [posts, events, docs] = await Promise.all([
      run(db.from('posts').select('*')),
      run(db.from('events').select('*')),
      Promise.all(Object.entries(COLLECTIONS).map(async ([key, def]) => ({ key, def, doc: await loadDoc(key) }))),
    ]);
    const records = [...posts.map((p) => ({ ...p, status: visibility(p), href: `#/bulletin/edit/${p.id}`, kind: 'Bulletin' })), ...events.map((e) => ({ ...e, status: visibility(e), href: `#/events/edit/${e.id}`, kind: 'Event' }))];
    const scheduled = records.filter((r) => r.status === 'scheduled').sort((a, b) => a.publish_at.localeCompare(b.publish_at));
    const review = records.filter((r) => r.status === 'in_review');
    const pending = [];
    let live = 0;
    for (const { key, def, doc } of docs) {
      live += M.allIds(doc.published, def).length;
      for (const eid of M.allIds(doc.working, def)) {
        const s = M.statusOf(doc.working, doc.published, def, eid);
        if (s !== 'published' && s !== 'archived') pending.push({ title: M.find(doc.working, def, eid).item[def.titleKey || 'title'] || '(untitled)', kind: def.noun, status: s, href: `#/collection/${key}/edit/${encodeURIComponent(eid)}` });
      }
    }
    const drafts = [...records.filter((r) => r.status === 'draft'), ...pending.filter((r) => r.status !== 'in_review')];
    review.push(...pending.filter((r) => r.status === 'in_review'));
    const upcoming = events.filter((e) => visibility(e) === 'published' && e.event_date >= localDate()).sort((a, b) => a.event_date.localeCompare(b.event_date));
    const stats = [['Published section entries', live], ['Published bulletins', posts.filter((p) => visibility(p) === 'published').length], ['Upcoming events', upcoming.length], ['Drafts and pending edits', drafts.length]];
    const list = (title, items, sub, none) => h('section', { class: 'card' }, h('h2', {}, title), items.length
      ? h('ul', { class: 'link-list' }, items.slice(0, 6).map((r) => h('li', {}, h('a', { href: r.href }, h('span', {}, h('strong', {}, r.title), h('small', {}, sub(r))), pill(r.status)))))
      : empty(none, ''));
    const quick = [['Add bulletin post', '#/bulletin/new', 'news'], ['Add event', '#/events/new', 'calendar'], ['Add insight', '#/collection/readings/new', 'read'], ['Add video', '#/collection/videos/new', 'video'], ['Add carousel images', '#/collection/programs', 'image'], ['Upload media', '#/media', 'media']];
    root.lastChild.replaceWith(h('div', {},
      h('div', { class: 'stats' }, stats.map(([label, n]) => h('div', { class: 'stat' }, h('strong', {}, n), h('span', {}, label)))),
      h('section', { class: 'card' }, h('h2', {}, 'Quick actions'), h('div', { class: 'row' }, quick.map(([label, href, i]) => h('a', { class: 'btn-a btn-a--secondary', href }, icon(i), label)))),
      h('div', { class: 'columns' },
        list('Recently updated bulletins and events', [...records].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))), (r) => `${r.kind} · ${formatDate(r.updated_at)}`, 'No activity yet'),
        list('Drafts and pending edits', drafts, (r) => r.kind, 'Nothing waiting'),
        list('Scheduled', scheduled, (r) => `${r.kind} · ${new Date(r.publish_at).toLocaleString()}`, 'Nothing scheduled'),
        list('Waiting for review', review, (r) => r.kind, 'Nothing to review'),
        list('Upcoming events', upcoming.map((e) => ({ ...e, status: 'published', href: `#/events/edit/${e.id}` })), (r) => formatDate(`${r.event_date}T12:00:00`), 'No upcoming events'))));
  } catch (e) { root.lastChild.replaceWith(failure(e, () => dashboard(root))); }
}

/* No photos are built in. The heritage artwork is the fixed frame at the bottom of the banner, not a slide. */
const DEFAULT_SLIDES = [];
const isArtwork = (src) => /^\/?assets\/banner(-\d+)?\.(png|webp)$/.test(String(src || ''));
const SLIDE_FIELDS = [
  { name: 'src', label: 'Slide image', type: 'image', note: 'Alt text, cropping, focus point and a separate phone image are set here.' },
  { name: 'title', label: 'Slide heading (optional)', type: 'text', note: 'Leave empty to show the shared heading, tagline and button from Homepage sections.' },
  { name: 'text', label: 'Slide text (optional)', type: 'textarea' },
  { name: 'buttonLabel', label: 'Button label (optional)', type: 'text' },
  { name: 'buttonLink', label: 'Button link', type: 'url' },
  { name: 'duration', label: 'Seconds on screen (optional)', type: 'text', note: 'From 3 to 60. Leave empty to use the time above.' },
  { name: 'hidden', label: 'Hide this slide', type: 'checkbox' },
];
const HERO_FIELDS = [
  { name: 'interval', label: 'Seconds per slide', type: 'text', note: 'From 3 to 60. Empty means 6.' },
  { name: 'frameOff', label: 'Hide the heritage frame at the bottom of the banner', type: 'checkbox' },
  { name: 'autoplayOff', label: 'Do not change slides automatically', type: 'checkbox' },
  { name: 'slides', label: 'Slides', type: 'repeater', noun: 'slide', idKey: 'id', max: 8, fields: SLIDE_FIELDS },
];

/* The form keeps image settings beside the image as "srcSettings"; the saved banner calls them "imageSettings". */
const toForm = (doc) => ({ ...doc, slides: doc.slides.filter((s) => !isArtwork(s.src)).map(({ imageSettings, alt, fit, ...s }) => ({ ...s, srcSettings: { ...(alt ? { alt } : {}), ...imageSettings } })) });
const fromForm = (data) => ({ ...data, version: 2, slides: data.slides.map(({ srcSettings = {}, ...s }) => ({ ...s, src: s.src || '', imageSettings: srcSettings, alt: srcSettings.alt || '', fit: srcSettings.fit === 'contain' ? 'contain' : 'cover' })) });

export async function heroPage(root) {
  root.replaceChildren(loading());
  const doc = await loadDoc('homepage-hero');
  const data = toForm(M.heroSlides(doc.published, DEFAULT_SLIDES));
  const saved = h('span', { class: 'save-state', role: 'status' });
  const problems = h('div', { class: 'notice', role: 'alert', hidden: true });
  const changed = () => { state.dirty = true; saved.textContent = 'Unsaved changes'; };
  const publish = (e) => {
    const found = M.checkHero(fromForm(data));
    problems.hidden = !found.length;
    problems.replaceChildren(...found.map((t) => h('p', {}, t)));
    if (found.length) { problems.scrollIntoView({ block: 'center' }); return; }
    busy(e.target, async () => {
      const next = fromForm(data);
      await update('homepage-hero', () => ({ published: next, working: next }));
      state.dirty = false; saved.textContent = 'Published'; toast('Homepage banner published.');
    });
  };
  const empty = h('div', { class: 'notice' }, h('p', {}, h('strong', {}, 'No photos yet. '), 'The banner shows the empty frame until you add photos. Add a slide below, then press Publish.'));
  const syncEmpty = () => { empty.hidden = data.slides.some((s) => s.src && !s.hidden); };
  syncEmpty();
  const changedAndSync = () => { changed(); syncEmpty(); };
  root.replaceChildren(pageHead('Homepage banner', 'Photos that rotate above the fixed heritage frame at the top of the homepage. Open a slide to edit it; use Move up and Move down to reorder.'), empty,
    h('div', { class: 'card editor' }, renderFields(HERO_FIELDS, data, changedAndSync)), problems,
    h('div', { class: 'action-bar' }, h('div', {}, saved), h('div', { class: 'row' }, button('Preview', () => previewPage('/index.html', { 'homepage-hero': fromForm(data) })), button('Publish', publish, 'primary'))));
}

export async function imageDisplayPage(root) {
  root.replaceChildren(loading());
  const doc = await loadDoc('site-image-settings');
  let fit = doc.published.fit === 'contain' ? 'contain' : 'cover';
  root.replaceChildren(pageHead('Image display', 'The default for content images. A setting chosen on an individual image takes priority.'),
    h('div', { class: 'card editor' }, labelled('Default image fit', select([['cover', 'Fill the frame (crops edges)'], ['contain', 'Contain (show whole image)']], fit, (v) => { fit = v; state.dirty = true; }))),
    h('div', { class: 'action-bar' }, h('div'), button('Publish', (e) => busy(e.target, async () => { await update('site-image-settings', () => ({ published: { fit }, working: { fit } })); state.dirty = false; toast('Image display setting published.'); }), 'primary')));
}
