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
      { label: 'Announcements', href: '/bulletin.html#announcements' },
    ],
  },
  {
    key: 'publication', label: 'Publication', href: '/publication',
    items: [
      { label: 'About the Journal', href: '/publication' },
      { label: 'Editorial Board', href: '/publication/editorial-board' },
      { label: 'Editorial Policy', href: '/publication/editorial-policy' },
      { label: 'Volumes', href: '/publication/volumes' },
      { label: 'Books', href: '/publication/books' },
    ],
  },
  {
    key: 'readings', label: 'Readings', href: '/readings',
    items: [
      { label: 'History and Culture', href: '/readings/history-and-culture' },
      { label: 'Economy and Governance', href: '/readings/economy-and-governance' },
      { label: 'Literature', href: '/readings/literature' },
      { label: 'Sports and Leisure', href: '/readings/sports-and-leisure' },
      { label: 'Feature Articles', href: '/readings/feature-articles' },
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
