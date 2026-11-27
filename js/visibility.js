/* One rule, mirrored from supabase/cms-publishing.sql, for when a bulletin or
   event is public. The database enforces it for visitors; this also hides
   non-public items from a signed-in admin browsing the site. */
(() => {
  'use strict';
  function state(row, now = Date.now()) {
    if (row.status !== 'published' && row.status !== 'scheduled') return row.status;
    if (row.expires_at && Date.parse(row.expires_at) <= now) return 'expired';
    if (row.status === 'scheduled') return row.publish_at && Date.parse(row.publish_at) <= now ? 'published' : 'scheduled';
    return 'published';
  }
  const date = (r) => Date.parse(r.published_at || r.publish_at || r.created_at || 0) || 0;
  const rank = (a, b) => (b.pinned === true) - (a.pinned === true) || (b.featured === true) - (a.featured === true) || date(b) - date(a);
  window.cpsVisibility = { state, isLive: (r, now) => state(r, now) === 'published', rank };
})();
