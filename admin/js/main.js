/* Admin shell: authentication, collapsible sidebar and routing. */
import { db, state, h, icon, confirmDialog, failure, errorText, empty, pageHead, can, isSuper, ROLE_LABEL } from './ui.js';
import { NAV, SETTING_PAGES } from './schemas.js';
import { usersPage, activityPage } from './accounts.js';
import { dashboard, heroPage, imageDisplayPage } from './pages.js';
import { collectionPage, singlePage } from './collections.js';
import { recordsPage } from './records.js';
import { mediaPage } from './media.js';

const $ = (id) => document.getElementById(id);
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* preference only */ } },
};
const mobile = window.matchMedia('(max-width: 900px)');
const allowed = (need) => !need || (need === 'super' ? isSuper() : can(need));
function needFor(page, a) {
  if (page === 'hero' || page === 'image-display' || (page === 'single' && SETTING_PAGES.includes(a))) return 'site.settings';
  if (page === 'users') return 'super';
  return page === 'activity' ? 'activity.view' : null;
}

function buildNav() {
  const tip = $('navTooltip');
  const withTip = (el, label) => {
    const show = () => {
      if (!$('app').classList.contains('is-collapsed') || mobile.matches) return;
      const r = el.getBoundingClientRect();
      tip.textContent = label; tip.style.top = `${r.top + r.height / 2}px`; tip.style.left = `${r.right + 10}px`; tip.hidden = false;
    };
    el.addEventListener('mouseenter', show); el.addEventListener('focus', show);
    el.addEventListener('mouseleave', () => { tip.hidden = true; }); el.addEventListener('blur', () => { tip.hidden = true; });
    return el;
  };
  // The Administration heading also covers the users page.
  const items = NAV.filter((n) => allowed(n.need) || (n.heading === 'Administration' && isSuper()));
  $('navList').replaceChildren(...items.map((n) => {
    if (n.heading) return h('li', { class: 'nav-heading' }, h('span', {}, n.heading));
    if (!n.children) return h('li', {}, withTip(h('a', { class: 'nav-item-a', href: n.href, 'aria-label': n.label }, icon(n.icon), h('span', { class: 'nav-label' }, n.label)), n.label));
    const sub = h('ul', { class: 'nav-sub', hidden: true }, n.children.map(([label, href]) => h('li', {}, h('a', { href }, label))));
    const toggle = withTip(h('button', { type: 'button', class: 'nav-item-a', 'aria-expanded': 'false', 'aria-label': n.label }, icon(n.icon), h('span', { class: 'nav-label' }, n.label), h('span', { class: 'nav-caret' }, icon('chevron'))), n.label);
    toggle.addEventListener('click', () => {
      tip.hidden = true;
      if ($('app').classList.contains('is-collapsed') && !mobile.matches) { setCollapsed(false); sub.hidden = false; } else sub.hidden = !sub.hidden;
      toggle.setAttribute('aria-expanded', String(!sub.hidden));
    });
    return h('li', {}, toggle, sub);
  }));
}

function markActive(hash) {
  document.querySelectorAll('#navList a').forEach((a) => {
    const href = a.getAttribute('href');
    const on = href === '#/' ? hash === '#/' : hash === href || hash.startsWith(`${href}/`);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    const sub = a.closest('.nav-sub');
    if (sub && on) { sub.hidden = false; sub.previousElementSibling.setAttribute('aria-expanded', 'true'); }
  });
  document.querySelectorAll('#navList .nav-sub').forEach((s) => s.previousElementSibling.classList.toggle('has-current', Boolean(s.querySelector('[aria-current]'))));
}

function setCollapsed(on) {
  $('app').classList.toggle('is-collapsed', on);
  $('collapseBtn').setAttribute('aria-expanded', String(!on));
  $('collapseBtn').setAttribute('aria-label', on ? 'Expand sidebar' : 'Collapse sidebar');
  store.set('cps-admin-collapsed', on ? '1' : '');
}
function setDrawer(open) {
  $('app').classList.toggle('drawer-open', open);
  $('menuBtn').setAttribute('aria-expanded', String(open));
  $('mainColumn').inert = open && mobile.matches;
  if (open) $('sidebar').querySelector('a').focus();
}

let renderId = 0;
async function route() {
  if (!state.user) return;
  const hash = location.hash || '#/';
  if (state.dirty && hash !== state.hash) {
    history.replaceState(null, '', state.hash);
    if (!await confirmDialog('Leave without saving?', 'Your unsaved changes will be lost.', 'Leave page')) return;
    history.replaceState(null, '', hash);
    state.dirty = false;
  }
  state.hash = hash;
  document.querySelectorAll('dialog').forEach((d) => d.close());
  setDrawer(false); markActive(hash);
  const [page = '', a, b, c] = hash.slice(2).split('/').map(decodeURIComponent);
  const mine = ++renderId;
  // Each visit gets its own container, so a slow earlier page cannot overwrite this one.
  const view = h('div');
  $('view').replaceChildren(view);
  try {
    if (!allowed(needFor(page, a))) view.replaceChildren(pageHead('No access'), empty('You don’t have access to this page', 'Your role does not include it. A super admin can change this under Users and Roles.', h('a', { href: '#/' }, 'Back to the dashboard')));
    else if (!page) await dashboard(view);
    else if (page === 'users') await usersPage(view);
    else if (page === 'activity') await activityPage(view);
    else if (page === 'collection') await collectionPage(view, a, b, c);
    else if (page === 'single') await singlePage(view, a);
    else if (page === 'bulletin' || page === 'events') await recordsPage(view, page, a, b);
    else if (page === 'media') mediaPage(view);
    else if (page === 'hero') await heroPage(view);
    else if (page === 'image-display') await imageDisplayPage(view);
    else location.hash = '#/';
  } catch (e) { view.replaceChildren(failure(e, route)); }
  if (mine === renderId) { view.querySelector('h1')?.focus({ preventScroll: true }); window.scrollTo(0, 0); }
}

/* Which parts of the optional upgrade migration are present? */
async function detectSetup() {
  const missing = async (table, column) => {
    const { error } = await db.from(table).select(column).limit(1);
    if (!error) return false;
    if (['42P01', '42703', 'PGRST205', 'PGRST204'].includes(error.code)) return true;
    throw error;
  };
  const [drafts, media, p, e, blocks, ...publishing] = await Promise.all([missing('content_drafts', 'content_key'), missing('media_assets', 'id'), missing('posts', 'cover_settings'), missing('events', 'cover_settings'), missing('posts', 'blocks'), missing('posts', 'publish_at'), missing('events', 'publish_at'), missing('content_revisions', 'id')]);
  state.setup = { drafts: !drafts, media: !media, imageColumns: !p && !e, postBlocks: !blocks, publishing: !publishing.some(Boolean) };
}

function showLogin(message = '') {
  state.user = null; state.dirty = false;
  document.querySelectorAll('dialog').forEach((d) => d.close());
  $('app').hidden = true; $('setPassword').hidden = true; $('login').hidden = false; $('view').replaceChildren();
  $('loginMessage').textContent = message; $('loginNotice').textContent = '';
}

/* A missing function means cms-roles.sql has not run. Any other error stops sign-in. */
async function detectAccess() {
  const { data, error } = await db.rpc('cps_my_access');
  if (!error) return { enabled: true, role: data?.role || null, permissions: data?.permissions || [] };
  if (['PGRST202', '42883'].includes(error.code)) return { enabled: false, role: null, permissions: [] };
  throw new Error(`Could not check your permissions: ${error.message}`);
}

async function authorize() {
  const { data: { user }, error } = await db.auth.getUser();
  if (error && error.name !== 'AuthSessionMissingError') throw error;
  if (!user) { showLogin(); return; }
  const { data: admin, error: adminError } = await db.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle();
  if (adminError) throw new Error(`Could not verify administrator access: ${adminError.message}`);
  if (!admin) { await db.auth.signOut(); showLogin('This account is not authorized as a website administrator.'); return; }
  await detectSetup();
  state.access = await detectAccess();
  if (state.access.enabled && !state.access.role) { await db.auth.signOut(); showLogin('This account is not authorized as a website administrator.'); return; }
  state.user = user;
  buildNav();
  $('profileRole').textContent = ROLE_LABEL[state.access.role] || 'Administrator';
  $('profileEmail').textContent = user.email; $('profileInitial').textContent = user.email[0].toUpperCase();
  const files = [(!state.setup.drafts || !state.setup.media || !state.setup.imageColumns) && 'supabase/cms-upgrade.sql', !state.setup.postBlocks && 'supabase/cms-blocks.sql', !state.setup.publishing && 'supabase/cms-publishing.sql', !state.access.enabled && 'supabase/cms-roles.sql'].filter(Boolean);
  $('setupFiles').textContent = files.join(', then ');
  $('setupBanner').hidden = !files.length;
  $('login').hidden = true; $('app').hidden = false;
  await route();
}

/* After an invitation or reset link: the person chooses a password, then the dashboard opens.
   The choice survives a reload of the tab. */
const PENDING = 'cps-set-password';
const session = {
  get: () => { try { return JSON.parse(sessionStorage.getItem(PENDING)); } catch { return null; } },
  set: (v) => { try { if (v) sessionStorage.setItem(PENDING, JSON.stringify(v)); else sessionStorage.removeItem(PENDING); } catch { /* reload will skip the step */ } },
};
const BAD_LINK = 'That link has expired or was already used. Enter your email and choose “Forgot password?” for a new one, or ask for a new invitation.';

let passwordUserId = '';
async function start() {
  const link = window.cpsAuthLink || session.get();
  if (!link) { await authorize(); return; }
  const { data, error } = await db.auth.getSession(); // waits until Supabase has read the link
  // Only now clear the address, so tokens do not stay in the history.
  if (window.cpsAuthLink) history.replaceState(null, '', location.pathname + location.search);
  if (link.failed) { session.set(null); showLogin(BAD_LINK); return; }
  const user = data?.session?.user;
  // Never change the password of some other account that was already signed in here.
  if (error || !user || user.id !== link.userId) { session.set(null); showLogin(BAD_LINK); return; }
  session.set(link);
  passwordUserId = user.id;
  $('passwordTitle').textContent = link.type === 'invite' ? 'Welcome! Choose a password' : 'Choose a new password';
  $('passwordFor').textContent = `For ${user.email}`;
  $('passwordUser').value = user.email;
  $('login').hidden = true; $('app').hidden = true; $('setPassword').hidden = false;
  $('newPassword').focus();
}

async function savePassword(e) {
  e.preventDefault();
  const btn = e.target.querySelector('button');
  const password = $('newPassword').value;
  $('passwordMessage').textContent = '';
  if (password.length < 10) { $('passwordMessage').textContent = 'Use at least 10 characters.'; return; }
  if (password !== $('repeatPassword').value) { $('passwordMessage').textContent = 'The two passwords do not match.'; return; }
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    // The sign-in must still belong to the person the link was for.
    const { data } = await db.auth.getSession();
    if (data?.session?.user?.id !== passwordUserId) { session.set(null); showLogin(BAD_LINK); return; }
    const { error } = await db.auth.updateUser({ password });
    if (error) throw error;
    session.set(null); window.cpsAuthLink = null; e.target.reset();
    $('setPassword').hidden = true;
    await authorize().catch((error2) => showLogin(errorText(error2)));
  } catch (error) { $('passwordMessage').textContent = errorText(error); }
  finally { btn.disabled = false; btn.textContent = 'Save password'; }
}

async function forgotPassword() {
  const email = $('loginEmail').value.trim();
  $('loginMessage').textContent = ''; $('loginNotice').textContent = '';
  if (!email || !$('loginEmail').checkValidity()) { $('loginMessage').textContent = 'Enter your email address above first.'; $('loginEmail').focus(); return; }
  $('forgotBtn').disabled = true;
  try {
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/admin/` });
    if (error) throw error;
    // The same message either way, so nobody can test which addresses have accounts.
    $('loginNotice').textContent = 'If an account uses that address, we have emailed it a link to choose a new password.';
  } catch (error) { $('loginMessage').textContent = error.status === 429 ? 'Too many emails were requested. Wait a while, then try again.' : 'The email could not be sent. Try again later.'; }
  finally { $('forgotBtn').disabled = false; }
}

function init() {
  if (!db) { showLogin('Unable to connect to Supabase. Check your connection and refresh the page.'); return; }
  $('collapseBtn').append(icon('collapse')); $('menuBtn').append(icon('menu'));
  $('logoutBtn').prepend(icon('logout')); $('viewSite').prepend(icon('external'));
  setCollapsed(store.get('cps-admin-collapsed') === '1');
  $('collapseBtn').addEventListener('click', () => setCollapsed(!$('app').classList.contains('is-collapsed')));
  $('menuBtn').addEventListener('click', () => setDrawer(true));
  $('scrim').addEventListener('click', () => setDrawer(false));
  $('drawerClose').addEventListener('click', () => { setDrawer(false); $('menuBtn').focus(); });
  mobile.addEventListener('change', () => setDrawer(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { setDrawer(false); $('navTooltip').hidden = true; } });
  document.addEventListener('click', (e) => document.querySelectorAll('details.menu[open]').forEach((d) => { if (!d.contains(e.target) || e.target.closest('button')) d.open = false; }));
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', (e) => { if (state.dirty) e.preventDefault(); });
  $('skipLink').addEventListener('click', (e) => { e.preventDefault(); $('view').focus(); });

  $('logoutBtn').addEventListener('click', async () => {
    if (state.dirty && !await confirmDialog('Log out without saving?', 'Your unsaved changes will be lost.', 'Log out')) return;
    const { error } = await db.auth.signOut();
    if (error) showLogin(error.message); else { $('loginPassword').value = ''; showLogin(); }
  });
  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.disabled = true; btn.textContent = 'Signing in…'; $('loginMessage').textContent = ''; $('loginNotice').textContent = '';
    try {
      const result = await Promise.race([db.auth.signInWithPassword({ email: $('loginEmail').value.trim(), password: $('loginPassword').value }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Sign-in is taking too long. Check your connection and try again.')), 15000))]);
      if (result.error) throw result.error;
      await authorize();
    } catch (error) { showLogin(errorText(error)); }
    finally { btn.disabled = false; btn.textContent = 'Sign in'; }
  });
  $('passwordForm').addEventListener('submit', savePassword);
  $('forgotBtn').addEventListener('click', forgotPassword);
  // Signed out in another tab, or the session expired.
  db.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT' && state.user) setTimeout(() => showLogin('You have been signed out.'), 0); });
  start().catch((e) => showLogin(errorText(e)));
}
init();
