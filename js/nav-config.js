/* =========================================================
   Navigation – single source of truth.
   Used by js/layout.js (header) and js/router.js (breadcrumbs,
   section index pages). Edit labels / routes here only.
   ========================================================= */
window.CPS_NAV = [
  { key: 'home', label: 'Home', href: '/' },
  {
    key: 'about', label: 'About',
    items: [
      { label: 'Mission and Vision', href: '/about.html#mission' },
      { label: 'Current Board of Advisors', href: '/about.html#board' },
      { label: 'Timeline', href: '/about.html#timeline' },
    ],
  },
  {
    key: 'bulletin', label: 'Bulletin',
    items: [
      { label: 'News', href: '/bulletin.html#news' },
      { label: 'Upcoming Events', href: '/events' },
    ],
  },
  {
    key: 'research-publication', label: 'Research and Publication',
    items: [
      { label: 'Research', href: '/research' },
      { label: 'Kaningningan Journal', href: '/publication' },
      { label: 'Books', href: '/publication/books' },
      { label: 'Insights', href: '/insights' },
      { label: 'Features', href: '/features' },
    ],
  },
  {
    key: 'videos', label: 'Videos', href: '/videos',
    items: [
      { label: 'Rizal Lecture Series', href: '/videos/rizal-lecture-series' },
      { label: 'Kasaysayan at Kulturang Pilipino', href: '/videos/kasaysayan-at-kulturang-pilipino' },
    ],
  },
  {
    key: 'programs', label: 'Programs', href: '/programs',
    items: [
      { label: 'HAMM', href: '/programs/hamm' },
      { label: 'Level Up', href: '/programs/level-up' },
    ],
  },
];

/* Menus saved in the admin in an earlier structure (Bulletin with News and Announcements, Publication,
   Readings, or News and Upcoming Events as separate menus) are moved to the current one when read.
   Other menus, and menus already in the current structure, are untouched.
   supabase/nav-research-publication.sql does the same once in the database. */
window.CPS_UPGRADE_MENUS = (menus) => {
  if (!Array.isArray(menus)) return menus;
  const keys = menus.map((m) => m && m.key);
  const hasRP = keys.includes('research-publication');
  const bulletinDone = (m) => m.key === 'bulletin' && (m.items || []).some((i) => i.href === '/events');
  const stale = keys.includes('readings') || keys.includes('news') || keys.includes('events')
    || (keys.includes('publication') && !hasRP) || menus.some((m) => m && m.key === 'bulletin' && !bulletinDone(m));
  if (!stale) return menus;
  const copy = (key) => JSON.parse(JSON.stringify(window.CPS_NAV.find((m) => m.key === key)));
  const out = [];
  let bulletin = false;
  for (const m of menus) {
    if (!m || m.key === 'readings' || m.key === 'events') continue;
    if (m.key === 'news' || m.key === 'bulletin') {
      if (bulletin) continue;
      bulletin = true;
      out.push(m.key === 'bulletin' && bulletinDone(m) ? m : copy('bulletin'));
    } else if (m.key === 'publication' && !hasRP) out.push(copy('research-publication'));
    else if (m.key === 'publication') continue;
    else out.push(m);
  }
  if (!hasRP && !out.some((m) => m.key === 'research-publication')) out.push(copy('research-publication'));
  return out;
};
