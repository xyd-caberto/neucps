/* The "Explore" cards on /publication until an admin saves their own list
   (Admin → Publication → About the Journal). Used by the website and the editor.
   A saved empty list means no cards; only a missing list falls back to these. */
export const EXPLORE_CARDS = [
  { title: 'Editorial Board', text: 'Members, positions and affiliations.', label: 'View Editorial Board', href: '/publication/editorial-board' },
  { title: 'Editorial Policy', text: 'Publication ethics, peer review and submission policies.', label: 'View Editorial Policy', href: '/publication/editorial-policy' },
  { title: 'Volumes', text: 'Browse journal volumes and their articles.', label: 'Browse Volumes', href: '/publication/volumes' },
  { title: 'Books', text: 'Books published by the Center.', label: 'Browse Books', href: '/publication/books' },
];
