/* URL redirect rules, used when an address no longer exists (404 and unknown routes).
   Static hosting cannot send a real 301 from the database, so the browser moves the visitor. */
(() => {
  'use strict';
  const tidy = (p) => String(p || '').trim().replace(/(.)\/+$/, '$1');

  function step(rules, path) {
    const exact = rules.find((r) => tidy(r.from) === path);
    if (exact) return String(exact.to || '').trim();
    // Longest matching "and everything under it" rule wins.
    const under = rules.filter((r) => r.subpages && path.startsWith(`${tidy(r.from)}/`)).sort((a, b) => tidy(b.from).length - tidy(a.from).length)[0];
    if (!under) return '';
    const to = String(under.to || '').trim();
    return /[?#]/.test(to) ? to : tidy(to).replace(/\/$/, '') + path.slice(tidy(under.from).length);
  }

  /** Final destination for a path, or '' when there is none (or the rules loop). */
  function resolve(rules, pathname) {
    const start = tidy(pathname);
    const seen = new Set([start]);
    let target = '';
    for (let path = start; ;) {
      const next = step(rules || [], path);
      if (!next) return target;
      if (/^https:\/\//i.test(next)) return next;
      if (!next.startsWith('/') || next.startsWith('//')) return '';
      target = next;
      path = tidy(next.split(/[?#]/)[0]);
      if (seen.has(path) || seen.size > 10) return '';
      seen.add(path);
    }
  }

  async function follow() {
    const db = window.cpsSupabase;
    if (!db) return false;
    try {
      const { data } = await db.from('site_content').select('content').eq('content_key', 'redirects').maybeSingle();
      const to = resolve(data?.content?.rules, location.pathname);
      if (!to) return false;
      location.replace(to);
      return true;
    } catch { return false; }
  }

  window.cpsRedirect = { resolve, follow };
})();
