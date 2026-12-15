/* Approved readers: people who may open restricted Digital Publications. Super admins only. */
import { db, h, button, confirmDialog, toast, busy, run, loading, empty, pageHead, labelled, formatDate } from './ui.js';

async function reasonOf(error) {
  // A rejected Edge Function call carries the function's own message in its response body.
  try { const body = await error.context?.json?.(); if (body?.error) return new Error(body.error); } catch { /* fall back to the generic text */ }
  return error;
}

export async function readersPage(root) {
  root.replaceChildren(loading());
  let readers = [];
  const host = h('div');
  const load = async () => { readers = await run(db.from('publication_readers').select('user_id,email,created_at').order('created_at', { ascending: false })); draw(); };
  const remove = (btn, r) => busy(btn, async () => {
    if (!await confirmDialog('Remove this reader?', `${r.email} will no longer be able to open restricted publications. Their account is kept.`, 'Remove')) return;
    const hit = await run(db.from('publication_readers').delete().eq('user_id', r.user_id).select('user_id'));
    if (!hit?.length) throw new Error('Nothing was removed. Only super admins can do this.');
    toast('Reader removed.'); await load();
  });
  function draw() {
    host.replaceChildren(readers.length ? h('table', { class: 'table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Email'), h('th', {}, 'Approved'), h('th', {}, h('span', { class: 'sr-only' }, 'Actions')))),
      h('tbody', {}, readers.map((r) => h('tr', {}, h('td', { 'data-label': 'Email' }, r.email), h('td', { 'data-label': 'Approved' }, formatDate(r.created_at)),
        h('td', {}, button('Remove', (e) => remove(e.target, r), 'danger', { 'aria-label': `Remove ${r.email}` }))))))
      : empty('No approved readers yet', 'Approve someone below to let them open publications marked Restricted.'));
  }
  const email = h('input', { type: 'email', autocomplete: 'off', required: true });
  const form = h('form', { class: 'card editor', onSubmit: (e) => {
    e.preventDefault();
    busy(e.target.querySelector('button'), async () => {
      const address = email.value.trim();
      if (!address) throw new Error('Enter an email address.');
      if (readers.some((r) => r.email.toLowerCase() === address.toLowerCase())) throw new Error('That person is already an approved reader.');
      const { data, error } = await db.functions.invoke('invite-reader', { body: { email: address } });
      if (error) throw await reasonOf(error);
      toast(data?.message || 'Reader approved.'); email.value = ''; await load();
    });
  } },
  h('h2', {}, 'Approve a reader'),
  h('p', { class: 'muted' }, 'Readers can open publications marked Restricted. They cannot edit anything or enter this dashboard. A new person gets an invitation email; someone who already has an account is approved straight away.'),
  h('div', { class: 'toolbar' }, labelled('Email address', email)),
  h('div', { class: 'row' }, h('button', { type: 'submit', class: 'btn-a btn-a--primary' }, 'Approve reader')));
  root.replaceChildren(pageHead('Approved Readers', 'People who may open restricted digital publications.'), form, host);
  await load();
}
