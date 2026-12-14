/* Revision history: list saved versions, compare one with what is on screen, restore. */
import { db, h, button, modal, run, loading, empty, failure, confirmDialog } from './ui.js';
import { changes, describe } from './model.js';

const LABELS = { cover_image: 'Cover image', cover_settings: 'Image settings', show_on_home: 'Show on homepage', event_date: 'Date', start_time: 'Start time', end_time: 'End time' };
const nice = (k) => LABELS[k] || k.replace(/^_/, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());

/** `pick` extracts the comparable object from a revision (or null to skip it). */
export function showHistory({ source, recordKey, current, pick, onRestore, note }) {
  const body = h('div', {}, loading());
  const m = modal({ title: 'Revision history', body, wide: true });
  async function load() {
    try {
      const rows = await run(db.from('content_revisions').select('*').eq('source', source).eq('record_key', recordKey).order('id', { ascending: false }).limit(100));
      const versions = [];
      for (const row of rows) {
        const value = pick(row.data);
        if (!value) continue;
        // Consecutive publishes that did not touch this entry are listed once.
        const last = versions.at(-1);
        if (last && !changes(last.value, value).length) { last.row = row; continue; }
        versions.push({ row, value });
      }
      if (!versions.length) { body.replaceChildren(empty('No saved versions yet', 'A version is recorded each time this is saved or published.')); return; }
      const detail = h('div', { class: 'history-detail' }, h('p', { class: 'muted' }, 'Choose a version to compare it with what is on screen now.'));
      const show = (v, btn) => {
        body.querySelectorAll('.history-list button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        const diff = changes(v.value, current);
        detail.replaceChildren(diff.length ? h('table', { class: 'table diff' }, h('thead', {}, h('tr', {}, h('th', {}, 'Field'), h('th', {}, 'That version'), h('th', {}, 'On screen now'))),
          h('tbody', {}, diff.map((d) => h('tr', {}, h('td', { 'data-label': 'Field' }, nice(d.field)), h('td', { 'data-label': 'That version' }, h('pre', {}, describe(d.before))), h('td', { 'data-label': 'On screen now' }, h('pre', {}, describe(d.after)))))))
          : h('p', {}, 'This version matches what is on screen.'),
        diff.length ? button('Restore this version', async () => {
          if (!await confirmDialog('Restore this version?', 'It replaces the content on screen. The public website does not change until you publish.', 'Restore', 'primary')) return;
          m.close(); onRestore(v.value, v.row);
        }, 'primary') : '');
      };
      body.replaceChildren(note ? h('p', { class: 'muted' }, note) : '', h('ol', { class: 'history-list' }, versions.map((v) => {
        const b = h('button', { type: 'button', class: 'btn-a btn-a--secondary', 'aria-pressed': 'false' }, `${new Date(v.row.created_at).toLocaleString()} · ${v.row.created_email || 'before history began'}${v.row.data.status ? ` · ${v.row.data.status.replace('_', ' ')}` : ''}`);
        b.addEventListener('click', () => show(v, b));
        return h('li', {}, b);
      })), detail);
    } catch (e) { body.replaceChildren(failure(e, load)); }
  }
  load();
}

/** "What will change" before publishing. Resolves true to go ahead. Nothing to compare,
    or no differences, resolves true straight away so a plain re-publish is never slowed. */
export function confirmPublish({ before, after, label = 'Publish', first = false }) {
  const diff = changes(before || {}, after || {});
  if (!diff.length) return Promise.resolve(true);
  return new Promise((resolve) => {
    let ok = false;
    const rows = diff.map((d) => h('tr', {}, h('td', { 'data-label': 'Field' }, nice(d.field)),
      h('td', { 'data-label': 'On the website now' }, h('pre', {}, first ? '(not on the website yet)' : describe(d.before))),
      h('td', { 'data-label': 'After publishing' }, h('pre', {}, describe(d.after)))));
    const m = modal({
      title: 'Review before publishing', wide: true, onClose: () => resolve(ok),
      body: h('div', {}, h('p', {}, `${diff.length} ${diff.length === 1 ? 'field' : 'fields'} will change on the public website.`),
        h('table', { class: 'table diff' }, h('thead', {}, h('tr', {}, h('th', {}, 'Field'), h('th', {}, 'On the website now'), h('th', {}, 'After publishing'))), h('tbody', {}, rows))),
      actions: [button('Cancel', () => m.close()), button(label, () => { ok = true; m.close(); }, 'primary')],
    });
  });
}
