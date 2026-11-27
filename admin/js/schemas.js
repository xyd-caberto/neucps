/* Field definitions for every JSON-backed website section.
   Field types: text, textarea, paragraphs (string[]), lines (string[]), date, url,
   image, file, authors, repeater, readonly. Image display settings are stored
   beside the image as "<name>Settings". */
const F = (name, label, type = 'text', extra = {}) => ({ name, label, type, ...extra });
const title = F('title', 'Title', 'text', { required: true });
const blocks = F('blocks', 'Content blocks', 'blocks');

export const COLLECTIONS = {
  volumes: {
    key: 'volumes', list: 'volumes', idKey: 'id', noun: 'volume',
    route: (id) => `/publication/volumes/${id}`,
    summary: (x) => [`Volume ${x.number || '?'}`, x.year].filter(Boolean).join(' · '), image: 'cover', ratio: 'cover',
    fields: [title, F('number', 'Volume number', 'text', { required: true }), F('year', 'Year'), F('description', 'Description', 'textarea'),
      F('cover', 'Cover image', 'image'), F('pdf', 'Full volume (PDF)', 'file'),
      F('articles', 'Articles', 'repeater', { noun: 'article', idKey: 'id', fields: [title, F('authors', 'Authors', 'authors'), F('pages', 'Pages'), F('abstract', 'Abstract', 'textarea'), F('pdf', 'Article (PDF)', 'file'), blocks] }), blocks],
  },
  books: {
    key: 'books', list: 'books', idKey: 'id', noun: 'book', route: (id) => `/publication/books/${id}`,
    summary: (x) => x.date, image: 'cover', ratio: 'cover',
    fields: [title, F('authors', 'Authors', 'authors'), F('date', 'Publication date', 'date'), F('description', 'Description', 'textarea'),
      F('cover', 'Cover image', 'image'), F('pdf', 'Book file (PDF)', 'file'), F('purchaseUrl', 'Purchase link', 'url'), blocks],
  },
  readings: {
    key: 'readings', groups: 'categories', list: 'articles', idKey: 'id', noun: 'article', route: (id, g) => `/readings/${g}/${id}`,
    summary: (x) => x.date, image: 'thumbnail', ratio: 'thumb',
    fields: [title, F('authors', 'Authors', 'authors'), F('date', 'Date', 'date'), F('description', 'Short description', 'textarea'),
      F('body', 'Article text', 'paragraphs'), F('thumbnail', 'Thumbnail', 'image'), F('document', 'Document (PDF)', 'file'), blocks],
    groupFields: [title, F('description', 'Category description', 'textarea')],
  },
  videos: {
    key: 'videos', groups: 'categories', list: 'videos', idKey: 'id', noun: 'video', route: (id, g) => `/videos/${g}/${id}`,
    summary: (x) => x.date, image: 'thumbnail', ratio: 'thumb',
    fields: [title, F('date', 'Date', 'date'), F('description', 'Description', 'textarea'), F('thumbnail', 'Thumbnail', 'image'),
      F('embedUrl', 'Embed link (YouTube or Vimeo)', 'url', { httpsOnly: true }), F('file', 'Or a video file', 'file', { accept: 'video' }), F('externalUrl', 'Or an external link', 'url'), blocks],
    groupFields: [title, F('description', 'Collection description', 'textarea')],
  },
  'editorial-board': {
    key: 'editorial-board', list: 'members', idKey: 'id', noun: 'member', titleKey: 'name', summary: (x) => x.position, image: 'photo', ratio: 'square',
    fields: [F('name', 'Name', 'text', { required: true }), F('position', 'Position'), F('affiliation', 'Affiliation'), F('photo', 'Photo', 'image'), F('profileUrl', 'Profile link', 'url')],
  },
  authors: {
    key: 'authors', list: 'authors', idKey: 'id', noun: 'author', titleKey: 'name', summary: (x) => x.affiliation, image: 'photo', ratio: 'square',
    fields: [F('name', 'Name', 'text', { required: true }), F('affiliation', 'Affiliation'), F('photo', 'Photo', 'image'), F('bio', 'Biography', 'textarea')],
  },
  programs: {
    key: 'programs', list: 'programs', idKey: 'slug', noun: 'program', summary: (x) => x.tagline, route: (id) => `/programs/${id}`,
    fields: [title, F('tagline', 'Tagline'), F('description', 'Description', 'paragraphs'), F('objectives', 'Objectives', 'lines'), F('activities', 'Activities', 'lines'),
      F('photos', 'Photographs', 'repeater', { noun: 'photograph', fields: [F('src', 'Image', 'image'), F('caption', 'Caption')] }),
      F('resources', 'Related resources', 'repeater', { noun: 'resource', fields: [F('label', 'Label', 'text', { required: true }), F('file', 'File', 'file'), F('url', 'Or a link', 'url')] }), blocks],
  },
};

/* Single documents (one form per page, not a list). `only` limits editing to
   those fields so a list in the same document is never overwritten. */
export const SINGLES = {
  about: { key: 'about', title: 'About page', route: '/about.html', fields: [
    F('lead', 'Page introduction'), F('heading', 'Overview heading', 'text', { required: true }), F('overview', 'Overview', 'paragraphs'),
    F('pillars', 'Pillars (first three keep their icons)', 'repeater', { noun: 'pillar', max: 3, fields: [F('title', 'Title', 'text', { required: true }), F('text', 'Text')] }),
    F('mission', 'Mission', 'textarea'), F('vision', 'Vision', 'textarea'),
    F('board', 'Board of Advisors', 'repeater', { noun: 'advisor', fields: [F('name', 'Name', 'text', { required: true }), F('position', 'Position'), F('affiliation', 'Affiliation'), F('photo', 'Photo', 'image')] }),
    F('timeline', 'Timeline', 'repeater', { noun: 'milestone', fields: [F('date', 'Year or date', 'text', { required: true }), F('title', 'Title', 'text', { required: true }), F('text', 'Details', 'textarea'), F('image', 'Image', 'image')] }), blocks] },
  journal: { key: 'journal', title: 'About the Journal', route: '/publication', fields: [F('title', 'Journal title', 'text', { required: true }), F('about', 'About the journal', 'paragraphs'),
    F('facts', 'Journal facts', 'repeater', { noun: 'fact', fields: [F('label', 'Label'), F('value', 'Value')] }), blocks] },
  'editorial-policy': { key: 'editorial-policy', title: 'Editorial Policy', route: '/publication/editorial-policy', fields: [F('intro', 'Introduction', 'textarea'),
    F('sections', 'Policy sections', 'repeater', { noun: 'section', idKey: 'id', fields: [F('title', 'Title', 'text', { required: true }), F('body', 'Text', 'paragraphs')] }),
    F('documents', 'Downloadable documents', 'repeater', { noun: 'document', fields: [F('label', 'Label'), F('file', 'File', 'file')] }), blocks] },
  'board-intro': { key: 'editorial-board', title: 'Editorial Board introduction', route: '/publication/editorial-board', only: true, fields: [F('intro', 'Introduction', 'textarea')] },
  contact: { key: 'contact', title: 'Contact information', route: '/', fields: [F('address', 'Address', 'textarea', { required: true }), F('email', 'Email address', 'text', { required: true }), F('phone', 'Telephone')] },
  branding: { key: 'branding', title: 'Logos and brand images', route: '/', fields: [F('logo', 'Header and footer logo', 'image', { note: 'Leave empty to keep the current NEU CPS logo.' }), F('heroLogo', 'Homepage banner logo', 'image', { note: 'Leave empty to keep the current New Era University logo.' })] },
};

/* Sidebar. Each leaf is a hash route handled in main.js. */
export const NAV = [
  { label: 'Dashboard', icon: 'home', href: '#/' },
  { heading: 'Website Content' },
  { label: 'About', icon: 'info', href: '#/single/about' },
  { label: 'Bulletin', icon: 'news', href: '#/bulletin' },
  { label: 'Publication', icon: 'journal', children: [['About the Journal', '#/single/journal'], ['Volumes', '#/collection/volumes'], ['Editorial Board', '#/collection/editorial-board'], ['Board introduction', '#/single/board-intro'], ['Editorial Policy', '#/single/editorial-policy'], ['Authors', '#/collection/authors']] },
  { label: 'Books', icon: 'book', href: '#/collection/books' },
  { label: 'Readings', icon: 'read', href: '#/collection/readings' },
  { label: 'Videos', icon: 'video', href: '#/collection/videos' },
  { label: 'Programs', icon: 'program', href: '#/collection/programs' },
  { label: 'Events and Calendar', icon: 'calendar', href: '#/events' },
  { label: 'Contact Information', icon: 'contact', href: '#/single/contact' },
  { heading: 'Assets' },
  { label: 'Media Library', icon: 'media', href: '#/media' },
  { heading: 'Website Appearance' },
  { label: 'Appearance', icon: 'look', children: [['Homepage banner', '#/hero'], ['Logos', '#/single/branding'], ['Image display', '#/image-display']] },
];
