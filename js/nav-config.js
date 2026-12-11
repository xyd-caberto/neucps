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
  { key: 'news', label: 'News', href: '/bulletin.html#news' },
  { key: 'events', label: 'Upcoming Events', href: '/events' },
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

/* Menus saved in the admin before this structure existed (Bulletin, Publication, Readings) are
   moved to it when read. Other menus, and menus already saved in the new structure, are untouched.
   supabase/nav-research-publication.sql does the same once in the database. */
window.CPS_UPGRADE_MENUS = (menus) => {
  if (!Array.isArray(menus)) return menus;
  const legacy = menus.some((m) => m && (m.key === 'readings' || m.key === 'publication'));
  if (!legacy || menus.some((m) => m && m.key === 'research-publication')) return menus;
  const copy = (key) => JSON.parse(JSON.stringify(window.CPS_NAV.find((m) => m.key === key)));
  const out = [];
  for (const m of menus) {
    if (!m || m.key === 'readings') continue;
    if (m.key === 'bulletin') out.push(copy('news'), copy('events'));
    else if (m.key === 'publication') out.push(copy('research-publication'));
    else out.push(m);
  }
  if (!out.some((m) => m.key === 'research-publication')) out.push(copy('research-publication'));
  return out;
};
