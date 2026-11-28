/* Shared admin UI helpers. All dynamic text goes through DOM nodes, never innerHTML. */
export const db = window.cpsSupabase;
export const state = { user: null, dirty: false, hash: '', setup: { drafts: true, media: true, imageColumns: true, postBlocks: true, publishing: true } };

/* Roles are enforced by database rules (supabase/cms-roles.sql). These checks only
   decide what to show. Before that file has run, every admin can do everything. */
state.access = { enabled: false, role: null, permissions: [] };
export const can = (permission) => !state.access.enabled || state.access.permissions.includes(permission);
export const isSuper = () => !state.access.enabled || state.access.role === 'super_admin';
export const ROLE_LABEL = { super_admin: 'Super admin', editor: 'Editor', author: 'Author' };

/** Change the address after a save without re-rendering the page. */
export function replaceUrl(hash) { state.hash = hash; history.replaceState(null, '', hash); }

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (['value', 'checked', 'selected', 'disabled', 'hidden'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

const PATHS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7h.01',
  news: 'M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2M8 9h5M8 13h5', journal: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  book: 'M4 5.5A2.5 2.5 0 016.5 3H20v15H6.500A2.5 2.5 0 004 20.500zM4 20.500A2.500 2.500 0 006.500 22H20v-4', read: 'M2 5c4-1 7 0 10 2 3-2 6-3 10-2v14c-4-1-7 0-10 2-3-2-6-3-10-2zM12 7v14',
  video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3', calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4', contact: 'M3 6h18v12H3zM3 7l9 6 9-6',
  program: 'M2 9l10-5 10 5-10 5zM6 11v5c0 4 12 4 12 0v-5', media: 'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M15 9h.01',
  look: 'M4 4h16v6H4zM4 14h7v6H4zM15 14h5v6h-5z', menu: 'M4 6h16M4 12h16M4 18h16', logout: 'M10 4H4v16h6M15 8l4 4-4 4M19 12H9',
  seo: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16.5 16.5L21 21', redirect: 'M4 7h11a4 4 0 010 8H8M11 12l-3 3 3 3',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 010 7M18 15c3 .5 4 3 4 6', activity: 'M3 12h4l3-8 4 16 3-8h4',
  chevron: 'M9 6l6 6-6 6', collapse: 'M4 4h16v16H4zM9 4v16M16 9l-3 3 3 3', external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
};
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'icon' })) svg.setAttribute(k, v);
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', PATHS[name] || PATHS.info);
  svg.append(p);
  return svg;
}

export const button = (label, onClick, kind = 'secondary', extra = {}) =>
  h('button', { type: 'button', class: `btn-a btn-a--${kind}`, onClick, ...extra }, label);

export function toast(text, type = 'success') {
  const host = document.getElementById('toasts');
  const note = h('div', { class: `toast toast--${type}`, role: type === 'error' ? 'alert' : 'status' }, h('span', {}, text),
    h('button', { type: 'button', 'aria-label': 'Dismiss', onClick: () => note.remove() }, '×'));
  host.append(note);
  while (host.children.length > 3) host.firstElementChild.remove();
  setTimeout(() => note.remove(), type === 'error' ? 12000 : 5000);
}

export const errorText = (e) => (e?.code === '23505' ? 'That URL slug or file is already in use.'
  : /row-level security/i.test(e?.message || '') ? 'Your role does not allow this. Ask a super admin if you need access.' : e?.message || String(e));

/** Throw on a Supabase error, otherwise return data. */
export async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

/** Disable a button while an async action runs and report failures. */
export async function busy(btn, work) {
  if (btn) { btn.disabled = true; btn.classList.add('is-busy'); }
  try { return await work(); }
  catch (e) { console.error(e); toast(errorText(e), 'error'); return undefined; }
  finally { if (btn) { btn.disabled = false; btn.classList.remove('is-busy'); } }
}

export function modal({ title, body, actions = [], wide = false, onClose }) {
  const dlg = h('dialog', { class: `modal${wide ? ' modal--wide' : ''}`, 'aria-label': title });
  const close = () => { if (dlg.open) dlg.close(); };
  dlg.addEventListener('close', () => { dlg.remove(); onClose?.(); });
  dlg.append(h('header', { class: 'modal-head' }, h('h2', {}, title), h('button', { type: 'button', class: 'modal-x', 'aria-label': 'Close', onClick: close }, '×')),
    h('div', { class: 'modal-body' }, body),
    ...(actions.length ? [h('footer', { class: 'modal-foot' }, actions)] : []));
  document.body.append(dlg);
  dlg.showModal();
  return { close, el: dlg };
}

export function confirmDialog(title, message, label = 'Delete', kind = 'danger') {
  return new Promise((resolve) => {
    let answer = false;
    const m = modal({
      title, body: h('p', {}, message), onClose: () => resolve(answer),
      actions: [button('Cancel', () => m.close()), button(label, () => { answer = true; m.close(); }, kind)],
    });
  });
}

export const loading = (text = 'Loading…') => h('p', { class: 'state state--loading', role: 'status' }, text);
export const empty = (title, text, action) => h('div', { class: 'state' }, h('strong', {}, title), h('p', {}, text), action);
export const failure = (e, retry) => h('div', { class: 'state state--error', role: 'alert' }, h('strong', {}, 'Something went wrong'), h('p', {}, errorText(e)), retry ? button('Try again', retry) : null);

export const pageHead = (title, lead, ...actions) => h('header', { class: 'page-head' },
  h('div', {}, h('h1', { tabindex: '-1' }, title), lead ? h('p', {}, lead) : null), h('div', { class: 'page-actions' }, actions));

export const STATUS_LABEL = { draft: 'Draft', published: 'Published', changed: 'Unpublished changes', archived: 'Archived', cancelled: 'Cancelled', in_review: 'In review', scheduled: 'Scheduled', expired: 'Expired' };
export const pill = (s) => h('span', { class: `pill pill--${s}` }, STATUS_LABEL[s] || s);

let uid = 0;
export function labelled(label, control, hint) {
  const id = control.id || `f${++uid}`;
  control.id = id;
  return h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('small', {}, hint) : null);
}
export const select = (options, value, onChange, extra = {}) => {
  const el = h('select', { ...extra, onChange: (e) => onChange?.(e.target.value) }, options.map(([v, l]) => h('option', { value: v }, l)));
  el.value = value;
  return el;
};
export const formatDate = (v) => (v ? new Date(v).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
