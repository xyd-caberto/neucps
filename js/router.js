/* =========================================================
   Client-side router (History API, no dependencies).
   The server maps /publication, /research, /insights, /features,
   /events, /readings (old address), /videos and /programs (and everything below them) to app.html – see
   server.js and _redirects.
   ========================================================= */
import * as V from './views.js';
import { esc } from './components.js';

const app = document.getElementById('app');
const announcer = document.getElementById('routeAnnouncer');
const SPA_PATH = /^\/(?:(?:publication|research|insights|features|events|readings|videos|programs|search)(?:\/|$)|bulletin\/.)/;

/* Route table: pattern -> view. ":name" segments become params. */
const ROUTES = [
  ['/search', V.searchPage],
  ['/bulletin/:slug', V.bulletinArticle],
  ['/publication', V.publicationHome],
  ['/publication/editorial-board', V.editorialBoard],
  ['/publication/editorial-policy', V.editorialPolicy],
  ['/publication/volumes', V.volumesIndex],
  ['/publication/volumes/:volumeId', V.volumeDetail],
  ['/publication/volumes/:volumeId/:articleId', V.volumeArticle],
  ['/publication/books', V.booksIndex],
  ['/publication/books/:bookId', V.bookDetail],
  // Old Digital Publications addresses lead to the Publication home.
  ['/publication/library', V.legacyLibrary],
  ['/publication/library/:slug', V.legacyLibrary],
  ['/research', V.listIndex('research')],
  ['/research/:id', V.listDetail('research')],
  ['/insights', V.listIndex('insights')],
  ['/insights/:id', V.listDetail('insights')],
  ['/features', V.listIndex('features')],
  ['/features/:id', V.listDetail('features')],
  ['/events', V.eventsPage],
  // Readings became Insights, which has no categories.
  ['/readings', V.legacyReadings],
  ['/readings/:category', V.legacyReadings],
  ['/readings/:category/:articleId', V.legacyReadings],
  ['/videos', V.sectionIndex('videos')],
  ['/videos/:category', V.videoGallery],
  ['/videos/:category/:videoId', V.videoDetail],
  ['/programs', V.sectionIndex('programs')],
  ['/programs/:slug', V.programPage],
].map(([pattern, view]) => {
  const keys = [];
  const source = pattern.split('/').map((seg) => (seg.startsWith(':') ? (keys.push(seg.slice(1)), '([^/]+)') : seg)).join('/');
  return { re: new RegExp(`^${source}$`), keys, view };
});

const normalize = (p) => (p.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1'));

function match(pathname) {
  for (const r of ROUTES) {
    const m = r.re.exec(pathname);
    if (m) {
      try { return { view: r.view, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) }; }
      catch { return null; }
    }
  }
  return null;
}

/* Keep unknown URLs out of search indexes (the server can't return a 404 status for them on static hosts) */
function setRobots(noindex) {
  let meta = document.querySelector('meta[name="robots"]:not([data-cms])');
  if (noindex && !meta) { meta = document.createElement('meta'); meta.name = 'robots'; meta.content = 'noindex'; document.head.append(meta); }
  else if (!noindex && meta) meta.remove();
}

/* ---------- Render ---------- */
let renderToken = 0;
let leavePage = null; // stops timers and listeners belonging to the page on screen
let onScreen = ''; // path and query of the page being shown
const here = () => normalize(location.pathname) + location.search;
document.addEventListener('cps:url', () => { onScreen = here(); });

async function render(pathname, { focus = true, scrollY = null } = {}) {
  const token = ++renderToken;
  onScreen = here();
  const found = match(pathname);
  const spinner = setTimeout(() => {
    if (token === renderToken) app.innerHTML = '<div class="page-skeleton" role="status" aria-busy="true"><span class="visually-hidden">Loading…</span><div class="page-skeleton__hero" aria-hidden="true"><div class="container"><i class="sk sk--crumb"></i><i class="sk sk--title"></i></div></div><div class="container page-skeleton__body" aria-hidden="true"><i class="sk sk--line"></i><i class="sk sk--line sk--short"></i><div class="page-skeleton__cards"><i class="sk sk--card"></i><i class="sk sk--card"></i><i class="sk sk--card"></i></div></div></div>';
  }, 150);

  let view;
  try {
    view = found ? await found.view(found.params) : V.notFoundView();
  } catch (err) {
    view = err instanceof V.NotFound ? V.notFoundView() : (console.error(err), V.errorView(err));
  }
  if (view.redirect) {
    clearTimeout(spinner);
    if (token !== renderToken) return;
    history.replaceState({}, '', view.redirect);
    return render(view.redirect, { focus, scrollY });
  }
  if (view.notFound && await window.cpsRedirect?.follow()) return;
  clearTimeout(spinner);
  if (token !== renderToken) return; // a newer navigation superseded this one

  leavePage?.();
  leavePage = null;
  app.innerHTML = view.html;
  document.title = view.title;
  announcer.textContent = view.title.split(' | ')[0];
  window.CPS_LAYOUT?.setActive(pathname);
  setRobots(view.notFound || pathname === '/search');
  window.cpsPageMeta = { description: view.description, image: view.image, type: view.type, notFound: view.notFound };
  window.cpsApplySeo?.();
  // A fault in one widget must not leave the rest of the page unfinished.
  try {
    const leave = view.after?.(app);
    if (typeof leave === 'function') leavePage = leave;
  } catch (err) { console.error(err); }
  initReveal(app);

  const hashTarget = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (hashTarget) hashTarget.scrollIntoView();
  else window.scrollTo(0, scrollY ?? 0);
  if (focus) document.getElementById('pageTitle')?.focus({ preventScroll: true });
}

/* ---------- Scroll-in animation (fade + one-off sheen on volume/book covers) ---------- */
function initReveal(root) {
  const items = Array.from(root.querySelectorAll('.reveal'));
  const settle = (el, delay) => setTimeout(() => { el.style.transitionDelay = ''; el.classList.add('is-settled'); }, delay + 900);
  if (!('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('is-visible', 'is-settled')); return; }
  let batch = 0;
  const io = new IntersectionObserver((entries) => {
    batch = 0;
    entries.filter((e) => e.isIntersecting).forEach((e) => {
      const el = e.target;
      const delay = Math.min(batch++, 8) * 80;
      el.style.transitionDelay = `${delay}ms`;
      el.style.setProperty('--d', `${delay}ms`);
      el.classList.add('is-visible');
      settle(el, delay);
      io.unobserve(el);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
  items.forEach((el) => io.observe(el));
}

/* ---------- Navigation ---------- */
function navigate(to) {
  history.replaceState({ scrollY: window.scrollY }, '');
  history.pushState({}, '', to);
  render(normalize(location.pathname));
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest('a[href]');
  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !SPA_PATH.test(url.pathname)) return; // normal page load
  if (url.pathname === location.pathname && url.search === location.search) {
    if (url.hash) return; // in-page anchor: let the browser scroll
    e.preventDefault();
    return;
  }
  e.preventDefault();
  navigate(url.pathname + url.search + url.hash);
});

window.addEventListener('popstate', () => {
  if (here() !== onScreen) { render(normalize(location.pathname), { focus: false, scrollY: history.state?.scrollY ?? 0 }); return; }
  if (!location.hash) window.scrollTo(0, history.state?.scrollY ?? 0); // back from a link within the page
});
// A program page restored from the browser's back/forward cache is read again.
window.addEventListener('pageshow', (e) => {
  if (e.persisted && location.pathname.startsWith('/programs/')) render(normalize(location.pathname), { focus: false, scrollY: window.scrollY });
});
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/* Images whose file is missing fall back to the labelled placeholder */
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.parentElement) return;
  if (img.dataset.ph !== undefined) {
    const holder = img.parentElement;
    holder.classList.add('is-placeholder');
    holder.insertAdjacentHTML('afterbegin', `<span class="placeholder-label">${esc(img.dataset.ph)}</span>`);
    img.remove();
  } else if (img.hasAttribute('data-ph-avatar')) {
    img.parentElement.classList.add('is-placeholder');
    img.remove();
  }
}, true);

/* The header search stays on the page when it is already inside the app. */
document.addEventListener('submit', (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement) || !form.closest('.search-panel')) return;
  e.preventDefault();
  navigate(`/search?q=${encodeURIComponent(form.elements.q.value.trim())}`);
});

/* ---------- Start ---------- */
const initial = normalize(location.pathname);
// Legacy CMS menus may still link to /app. Canonicalize that obsolete shell URL
// to the journal landing page instead of rendering the SPA's 404 view.
if (initial === '/app') {
  history.replaceState({}, '', '/publication' + location.search + location.hash);
  render('/publication', { focus: false });
} else {
  if (initial !== location.pathname) history.replaceState({}, '', initial + location.search + location.hash); // drop trailing slash
  render(initial, { focus: false });
}
