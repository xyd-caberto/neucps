/* Administration: admin accounts, role permissions and the activity log.
   Every change goes through database functions that check the caller (cms-roles.sql). */
import { db, state, h, button, confirmDialog, toast, busy, run, loading, empty, failure, pageHead, select, labelled, ROLE_LABEL } from './ui.js';

const PERMISSIONS = [
  ['content.publish', 'Publish content', 'Publish, schedule, unpublish, archive and reorder content.'],
  ['content.delete', 'Delete content', 'Delete content. Deleting something public also needs “Publish content”. Everyone can delete their own draft bulletins and events.'],
  ['media.delete', 'Delete media', 'Delete or overwrite files in the media library.'],
  ['site.settings', 'Website settings', 'Menus, homepage, announcement, logos, contact details, SEO and redirects.'],
  ['activity.view', 'View activity log', 'See who changed what. This includes admin email addresses.'],
];
const ROLES = Object.entries(ROLE_LABEL);
const needsSetup = () => empty('One-time database setup needed', 'Run supabase/cms-roles.sql in the website’s Supabase SQL Editor, then reload this page.');
const date = (v) => new Date(v).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/* The email is sent by the "invite-admin" Edge Function, which holds the secret key. */
async function sendInvite(email, role) {
  const { data, error } = await db.functions.invoke('invite-admin', { body: { email, role } });
  if (!error) return data || {};
  let message = '';
  try { message = (await error.context.json()).error || ''; } catch { /* no readable reply */ }
  throw new Error(message || 'The invitation service did not answer. If this is the first invitation, check that the “invite-admin” function is deployed in Supabase (see the README).');
}

export async function usersPage(root) {
  const head = pageHead('Users and Roles', 'Who can sign in to this dashboard and what they can do.');
  if (!state.access.enabled) { root.replaceChildren(head, needsSetup()); return; }
  const host = h('div');
  root.replaceChildren(head, host);

  async function load() {
    host.replaceChildren(loading());
    try {
      const [admins, granted] = await Promise.all([run(db.rpc('cps_list_admins')), run(db.from('role_permissions').select('role,permission'))]);
      draw(admins, granted);
    } catch (e) { host.replaceChildren(failure(e, load)); }
  }

  function draw(admins, granted) {
    const changeRole = async (user, role, control) => {
      const self = user.user_id === state.user.id;
      const ok = await confirmDialog('Change role?', `${user.email} will become ${ROLE_LABEL[role]}.${self ? ' This is your own account, and the page will reload.' : ''}`, 'Change role', 'primary');
      if (!ok) { control.value = user.role; return; }
      await busy(control, async () => {
        try { await run(db.rpc('cps_set_admin', { p_email: user.email, p_role: role })); }
        catch (e) { control.value = user.role; throw e; }
        if (self) { location.reload(); return; }
        toast('Role changed.'); await load();
      });
    };
    const people = h('table', { class: 'table people' }, h('thead', {}, h('tr', {}, h('th', {}, 'Account'), h('th', {}, 'Role'), h('th', {}, h('span', { class: 'sr-only' }, 'Actions')))),
      h('tbody', {}, admins.map((u) => {
        const control = select(ROLES, u.role, (v) => changeRole(u, v, control), { 'aria-label': `Role for ${u.email}` });
        return h('tr', {}, h('td', { 'data-label': 'Account' }, h('strong', {}, u.email), h('small', { class: 'block' }, `Added ${date(u.created_at)}${u.user_id === state.user.id ? ' · You' : ''}`)),
          h('td', { 'data-label': 'Role' }, control),
          h('td', {}, u.user_id === state.user.id ? null : button('Remove access', async (e) => {
            const b = e.target;
            if (await confirmDialog('Remove access?', `${u.email} will no longer be able to use the dashboard. Their sign-in account is not deleted; remove it in Supabase if it is no longer needed.`, 'Remove access')) busy(b, async () => { await run(db.rpc('cps_remove_admin', { p_user: u.user_id })); toast('Access removed.'); await load(); });
          }, 'danger', { 'aria-label': `Remove access for ${u.email}` })));
      })));

    const inviteEmail = h('input', { type: 'email', autocomplete: 'off', required: true });
    let inviteRole = 'author';
    const invite = h('form', { class: 'card editor', onSubmit: (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button');
      busy(btn, async () => {
        const address = inviteEmail.value.trim();
        if (!address) throw new Error('Enter an email address.');
        const label = ROLE_LABEL[inviteRole];
        if (!await confirmDialog('Send invitation?', `${address} will be emailed a link to join the dashboard as ${label}. Check the address carefully.`, 'Send invitation', 'primary')) return;
        const result = await sendInvite(address, inviteRole);
        inviteEmail.value = '';
        toast(result.resent ? 'Invitation sent again.' : 'Invitation sent.'); await load();
      });
    } },
    h('h2', {}, 'Invite by email'),
    h('p', { class: 'muted' }, 'They get an email with a link to choose a password. Their role appears in the list at once. To send the email again before they accept, invite the same address again. You can make them a super admin after they accept.'),
    h('div', { class: 'toolbar' }, labelled('Email to invite', inviteEmail), labelled('Invite as', select(ROLES.filter(([role]) => role !== 'super_admin'), inviteRole, (v) => { inviteRole = v; }))),
    h('div', { class: 'row' }, h('button', { type: 'submit', class: 'btn-a btn-a--primary' }, 'Send invitation')));

    const email = h('input', { type: 'email', autocomplete: 'off', required: true });
    let newRole = 'author';
    const add = h('form', { class: 'card editor', onSubmit: (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button');
      busy(btn, async () => {
        const address = email.value.trim();
        if (!address) throw new Error('Enter an email address.');
        if (admins.some((u) => u.email.toLowerCase() === address.toLowerCase())) throw new Error('That person already has access. Change their role in the list.');
        await run(db.rpc('cps_set_admin', { p_email: address, p_role: newRole }));
        toast('Access granted.'); await load();
      });
    } },
    h('h2', {}, 'Give access to an existing account'),
    h('p', { class: 'muted' }, 'For someone who already has a sign-in account (see Supabase → Authentication → Users). First check that the account is really theirs. If they were invited, they must accept first.'),
    h('div', { class: 'toolbar' }, labelled('Email address', email), labelled('Role', select(ROLES, newRole, (v) => { newRole = v; }))),
    h('div', { class: 'row' }, h('button', { type: 'submit', class: 'btn-a btn-a--primary' }, 'Give access')));

    const chosen = new Set(granted.map((g) => `${g.role}:${g.permission}`));
    const box = (role, key, label) => h('input', { type: 'checkbox', 'aria-label': `${ROLE_LABEL[role]}: ${label}`, checked: role === 'super_admin' || chosen.has(`${role}:${key}`), disabled: role === 'super_admin',
      onChange: (e) => { if (e.target.checked) chosen.add(`${role}:${key}`); else chosen.delete(`${role}:${key}`); } });
    const matrix = h('section', { class: 'card editor' }, h('h2', {}, 'Role permissions'),
      h('p', { class: 'muted' }, 'Every role can create and edit drafts, upload media and send work for review. Only super admins manage accounts and permissions.'),
      h('div', { class: 'matrix-wrap' }, h('table', { class: 'matrix' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Permission'), ROLES.map(([, label]) => h('th', { scope: 'col' }, label)))),
        h('tbody', {}, PERMISSIONS.map(([key, label, help]) => h('tr', {}, h('th', { scope: 'row' }, label, h('small', {}, help)), ROLES.map(([role]) => h('td', {}, box(role, key, label)))))))),
      h('div', { class: 'row' }, button('Save permissions', (e) => busy(e.target, async () => {
        for (const role of ['editor', 'author']) {
          const next = PERMISSIONS.map(([key]) => key).filter((key) => chosen.has(`${role}:${key}`));
          const before = granted.filter((g) => g.role === role).map((g) => g.permission);
          if (next.length !== before.length || next.some((p) => !before.includes(p))) await run(db.rpc('cps_set_permissions', { p_role: role, p_permissions: next }));
        }
        toast('Permissions saved. People already signed in see new buttons after reloading; database rules apply at once.'); await load();
      }), 'primary')));
    host.replaceChildren(people, invite, add, matrix);
  }
  await load();
}

const TYPE_LABEL = { bulletin: 'Bulletin', event: 'Event', entry: 'Section entry', page: 'Page', setting: 'Website setting', media: 'Media file', template: 'Block template', account: 'Admin account', permissions: 'Permissions' };
const PAGE_SIZE = 50;
const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1).replaceAll('super_admin', 'super admin');

function itemLink(row) {
  if (/delete|removed/.test(row.action)) return null;
  if (row.item_type === 'bulletin') return `#/bulletin/edit/${row.item_key}`;
  if (row.item_type === 'event') return `#/events/edit/${row.item_key}`;
  if (row.item_type === 'entry') { const [key, ...id] = row.item_key.split('/'); return `#/collection/${key}/edit/${encodeURIComponent(id.join('/').split('>')[0])}`; }
  return null;
}

export async function activityPage(root) {
  const head = pageHead('Activity Log', 'Who created, edited, published or deleted content. Entries cannot be changed from the dashboard.');
  if (!state.access.enabled) { root.replaceChildren(head, needsSetup()); return; }
  const filters = { type: '', person: '', item: '' };
  const host = h('div');
  let rows = [];
  let request = 0;

  async function load(more = false) {
    const mine = ++request;
    if (!more) { rows = []; host.replaceChildren(loading()); }
    try {
      let query = db.from('activity_log').select('*');
      if (filters.type) query = query.eq('item_type', filters.type);
      // % and _ are wildcards in a search pattern, so they are matched literally.
      const like = (v) => `%${v.replace(/[\\%_]/g, '\\$&')}%`;
      if (filters.person) query = query.ilike('actor_email', like(filters.person));
      if (filters.item) query = query.ilike('title', like(filters.item));
      // Paging by id keeps pages stable while new entries arrive.
      if (more && rows.length) query = query.lt('id', rows[rows.length - 1].id);
      const next = await run(query.order('id', { ascending: false }).limit(PAGE_SIZE));
      if (mine !== request) return;
      rows = [...rows, ...next];
      draw(next.length === PAGE_SIZE);
    } catch (e) { if (mine === request) host.replaceChildren(failure(e, () => load())); }
  }

  function draw(hasMore) {
    if (!rows.length) { host.replaceChildren(empty('No activity to show', filters.type || filters.person || filters.item ? 'Try different filters.' : 'Changes made from now on appear here.')); return; }
    host.replaceChildren(h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['When', 'Who', 'What happened', 'Item'].map((t) => h('th', {}, t)))),
      h('tbody', {}, rows.map((r) => {
        const href = itemLink(r);
        return h('tr', {}, h('td', { 'data-label': 'When' }, date(r.at)), h('td', { 'data-label': 'Who' }, r.actor_email || 'Database (SQL editor)'), h('td', { 'data-label': 'What happened' }, sentence(r.action)),
          h('td', { 'data-label': 'Item' }, href ? h('a', { href }, r.title || r.item_key) : h('strong', {}, r.title || r.item_key), h('small', { class: 'block' }, TYPE_LABEL[r.item_type] || r.item_type)));
      }))), hasMore ? h('div', { class: 'row' }, button('Show older entries', (e) => busy(e.target, () => load(true)))) : '');
  }

  let timer;
  const search = (label, key) => labelled(label, h('input', { type: 'search', onInput: (e) => { filters[key] = e.target.value.trim(); clearTimeout(timer); timer = setTimeout(() => load(), 300); } }));
  root.replaceChildren(head, h('div', { class: 'toolbar' },
    labelled('Item type', select([['', 'All types'], ...Object.entries(TYPE_LABEL)], '', (v) => { filters.type = v; load(); })),
    search('Person (email)', 'person'), search('Item name', 'item'), button('Refresh', () => load())), host);
  await load();
}
