/* Field definitions for every JSON-backed website section.
   Field types: text, textarea, paragraphs (string[]), lines (string[]), date, url,
   image, file, authors, repeater, readonly. Image display settings are stored
   beside the image as "<name>Settings". */
import { EXPLORE_CARDS } from '../../js/explore-cards.js';

const F = (name, label, type = 'text', extra = {}) => ({ name, label, type, ...extra });
const title = F('title', 'Title', 'text', { required: true });
const blocks = F('blocks', 'Content blocks', 'blocks');
const tags = F('tags', 'Tags', 'lines');
const hidden = F('hidden', 'Hide from the website', 'checkbox');
const link = [F('label', 'Label', 'text', { required: true }), F('href', 'Link', 'text', { note: 'For example /about.html#mission or https://…' }), hidden];

const ARTICLE_FIELDS = [title, F('authors', 'Authors', 'authors'), F('date', 'Date', 'date'), F('description', 'Description', 'richtext'),
  F('body', 'Article text', 'richtext'), F('thumbnail', 'Thumbnail', 'image'), F('document', 'Document (PDF)', 'file'), tags, blocks];

export const COLLECTIONS = {
  volumes: {
    key: 'volumes', list: 'volumes', idKey: 'id', noun: 'volume',
    route: (id) => `/publication/volumes/${id}`,
    summary: (x) => [`Volume ${x.number || '?'}`, x.year].filter(Boolean).join(' · '), image: 'cover', ratio: 'cover',
    fields: [title, F('number', 'Volume number', 'text', { required: true }), F('year', 'Year'), F('description', 'Description', 'richtext'),
      F('cover', 'Cover image', 'image'), F('pdf', 'Full volume (PDF)', 'file'),
      F('articles', 'Articles', 'repeater', { noun: 'article', idKey: 'id', fields: [title, F('authors', 'Authors', 'authors'), F('pages', 'Pages'), F('abstract', 'Abstract', 'richtext'), F('pdf', 'Article (PDF)', 'file'), blocks] }), blocks],
  },
  books: {
    key: 'books', list: 'books', idKey: 'id', noun: 'book', route: (id) => `/publication/books/${id}`,
    summary: (x) => x.date, image: 'cover', ratio: 'cover',
    fields: [title, F('authors', 'Authors', 'authors'), F('date', 'Publication date', 'date'), F('description', 'Description', 'richtext'),
      F('cover', 'Cover image', 'image'), F('pdf', 'Book file (PDF)', 'file'), F('purchaseUrl', 'Purchase link', 'url'), tags, blocks],
  },
  // Insights. Stored in the existing "readings" document so no saved article moves; the saved
  // categories are not shown or edited (flat). New articles join the first stored category.
  readings: {
    key: 'readings', groups: 'categories', flat: { slug: 'insights', title: 'Insights' }, list: 'articles', idKey: 'id', noun: 'insight', route: (id) => `/insights/${id}`,
    summary: (x) => x.date, image: 'thumbnail', ratio: 'thumb', fields: ARTICLE_FIELDS,
  },
  research: {
    key: 'research', list: 'research', idKey: 'id', noun: 'research item', route: (id) => `/research/${id}`,
    summary: (x) => x.date, image: 'thumbnail', ratio: 'thumb', fields: ARTICLE_FIELDS,
  },
  features: {
    key: 'features', list: 'features', idKey: 'id', noun: 'feature', route: (id) => `/features/${id}`,
    summary: (x) => x.date, image: 'thumbnail', ratio: 'thumb', fields: ARTICLE_FIELDS,
  },
  videos: {
    key: 'videos', groups: 'categories', list: 'videos', idKey: 'id', noun: 'video', route: (id, g) => `/videos/${g}/${id}`,
    summary: (x) => x.date, image: 'thumbnail', ratio: 'thumb',
    fields: [title, F('date', 'Date', 'date'), F('description', 'Description', 'richtext'), F('thumbnail', 'Thumbnail', 'image'),
      F('embedUrl', 'Embed link (YouTube or Vimeo)', 'url', { httpsOnly: true }), F('file', 'Or a video file', 'file', { accept: 'video' }), F('externalUrl', 'Or an external link', 'url'), tags, blocks],
    groupFields: [title, F('description', 'Collection description', 'richtext')],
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
    fields: [title, F('tagline', 'Tagline'), F('description', 'Description', 'richtext'), F('objectives', 'Objectives', 'lines'), F('activities', 'Activities', 'lines'),
      F('photos', 'Carousel images', 'repeater', { noun: 'slide image', note: 'Images in this program’s full-screen carousel, shown in this order (use Move up / Move down). Press Publish to update the website; saving a draft does not. Slides without an image, hidden slides and repeats of the same image are not shown.', fields: [F('src', 'Slide image', 'image'), F('caption', 'Caption (optional)'), F('hidden', 'Hide this slide', 'checkbox')] }),
      F('resources', 'Related resources', 'repeater', { noun: 'resource', fields: [F('label', 'Label', 'text', { required: true }), F('file', 'File', 'file'), F('url', 'Or a link', 'url')] }), blocks],
  },
};

/* Single documents (one form per page, not a list). `only` limits editing to
   those fields so a list in the same document is never overwritten. */
export const SINGLES = {
  about: { key: 'about', title: 'About page', route: '/about.html', fields: [
    F('lead', 'Page introduction'), F('heading', 'Overview heading', 'text', { required: true }), F('overview', 'Overview', 'richtext'),
    F('pillars', 'Pillars (first three keep their icons)', 'repeater', { noun: 'pillar', max: 3, fields: [F('title', 'Title', 'text', { required: true }), F('text', 'Text')] }),
    F('mission', 'Mission', 'richtext'), F('vision', 'Vision', 'richtext'),
    F('goals', 'Goals', 'repeater', { noun: 'goal', fields: [F('text', 'Goal', 'richtext', { required: true })] }),
    F('board', 'Board of Advisors', 'repeater', { noun: 'advisor', fields: [F('name', 'Name', 'text', { required: true }), F('position', 'Position'), F('affiliation', 'Affiliation'), F('photo', 'Photo', 'image')] }),
    F('timeline', 'Timeline', 'repeater', { noun: 'milestone', fields: [F('date', 'Year or date', 'text', { required: true }), F('title', 'Title', 'text', { required: true }), F('text', 'Details', 'richtext'), F('image', 'Image', 'image')] }), blocks] },
  // `defaults` fills the form when the saved page has no such list yet.
  journal: { key: 'journal', title: 'About the Journal', route: '/publication', defaults: { exploreCards: EXPLORE_CARDS }, fields: [F('title', 'Journal title', 'text', { required: true }), F('about', 'About the journal', 'richtext'),
    F('facts', 'Journal facts', 'repeater', { noun: 'fact', fields: [F('label', 'Label'), F('value', 'Value')] }),
    F('exploreCards', 'Explore cards', 'repeater', { noun: 'card', note: 'The cards under “Explore” on the Publication page. Open a card to hide or remove it. If every card is hidden or removed, the whole section disappears. Removing a card does not delete the page it links to.',
      fields: [title, F('text', 'Short text', 'textarea'), F('label', 'Link wording', 'text', { note: 'For example Browse Books.' }), F('href', 'Link', 'url'), hidden] }), blocks] },
  'editorial-policy': { key: 'editorial-policy', title: 'Editorial Policy', route: '/publication/editorial-policy', fields: [F('intro', 'Introduction', 'richtext'),
    F('sections', 'Policy sections', 'repeater', { noun: 'section', idKey: 'id', fields: [F('title', 'Title', 'text', { required: true }), F('body', 'Text', 'richtext')] }),
    F('documents', 'Downloadable documents', 'repeater', { noun: 'document', fields: [F('label', 'Label'), F('file', 'File', 'file')] }), blocks] },
  'board-intro': { key: 'editorial-board', title: 'Editorial Board introduction', route: '/publication/editorial-board', only: true, fields: [F('intro', 'Introduction', 'richtext')] },
  contact: { key: 'contact', title: 'Contact information', route: '/', fields: [F('address', 'Address', 'textarea', { required: true }), F('email', 'Email address', 'text', { required: true }), F('phone', 'Telephone', 'text', { note: 'Leave empty to leave it out of the footer.' }),
    F('social', 'Social media links', 'repeater', { noun: 'social link', fields: [F('label', 'Name (for example Facebook)', 'text', { required: true }), F('href', 'Web address', 'url', { required: true, httpsOnly: true })] })] },
  navigation: { key: 'navigation', title: 'Navigation menus', route: '/', check: 'menus', fields: [
    F('menus', 'Header menus', 'repeater', { noun: 'menu', idKey: 'key', fields: [...link, F('items', 'Dropdown links', 'repeater', { noun: 'dropdown link', fields: link })] }),
    F('footerLinks', 'Footer links', 'repeater', { noun: 'footer link', fields: link })] },
  homepage: { key: 'homepage', title: 'Homepage sections', route: '/index.html', lead: 'Show, hide and rename homepage sections. Empty text keeps what is built into the page. Carousel slides are under Homepage banner.', fields: [
    F('hideCarousel', 'Hide the banner carousel (including its heading and button)', 'checkbox'), F('heroTitle', 'Banner heading'), F('heroTagline', 'Banner tagline', 'textarea'),
    F('hideHeroButton', 'Hide the banner button', 'checkbox'), F('heroButtonLabel', 'Banner button label'), F('heroButtonLink', 'Banner button link', 'url'),
    F('hideHeroButton2', 'Hide the second banner button', 'checkbox'), F('heroButton2Label', 'Second banner button label'), F('heroButton2Link', 'Second banner button link', 'url'),
    F('hideQuickLinks', 'Hide the quick links under the banner', 'checkbox'),
    F('quickLinks', 'Quick links', 'repeater', { noun: 'quick link', note: 'Tiles under the banner. Leave the list empty to keep the four built-in tiles (Research, Publications, Events, Videos).', fields: [
      F('label', 'Title', 'text', { required: true }), F('text', 'Short description'), F('href', 'Link', 'url', { required: true }),
      F('icon', 'Icon', 'select', { options: [['research', 'Search / research'], ['book', 'Book'], ['calendar', 'Calendar'], ['video', 'Video'], ['news', 'News'], ['people', 'People'], ['info', 'Information']] }), hidden] }),
    F('hideStats', 'Hide the At a glance band', 'checkbox'),
    F('stats', 'At a glance figures', 'repeater', { noun: 'figure', note: 'Shown in a navy band under About the Center when at least two are entered. Nothing is shown by default; enter only figures you can stand behind, such as “120 · Publications”.', fields: [
      F('value', 'Figure', 'text', { required: true, note: 'For example 120, 35+ or 1975.' }), F('label', 'What it counts', 'text', { required: true }), hidden] }),
    F('hideIntro', 'Hide the About the Center section', 'checkbox'), F('introEyebrow', 'About small heading'), F('introTitle', 'About heading'), F('introText', 'About text', 'textarea'),
    F('hideIntroLink', 'Hide the About link', 'checkbox'), F('introLinkLabel', 'About link label'), F('introLink', 'About link', 'url'),
    F('hideBulletin', 'Hide the Bulletin section', 'checkbox'), F('bulletinEyebrow', 'Bulletin small heading'), F('bulletinTitle', 'Bulletin heading'),
    F('hideEvents', 'Hide the Upcoming Events section', 'checkbox'), F('eventsEyebrow', 'Events small heading'), F('eventsTitle', 'Events heading')] },
  announcement: { key: 'announcement', title: 'Announcement bar', route: '/', check: 'dates', lead: 'A short notice shown above the header on every public page.', fields: [
    F('enabled', 'Show the announcement bar', 'checkbox'), F('message', 'Message', 'textarea'), F('linkLabel', 'Link label'), F('link', 'Link', 'url'),
    F('startDate', 'First day shown (optional)', 'date'), F('endDate', 'Last day shown (optional)', 'date', { note: 'Dates follow the visitor’s device calendar.' }), F('dismissible', 'Visitors can close it', 'checkbox')] },
  'site-info': { key: 'site-info', title: 'Site information', route: '/', lead: 'Names shown in the header and footer. Empty text keeps the built-in wording.', fields: [
    F('name', 'Center name'), F('university', 'University name'), F('description', 'Short description in the footer', 'textarea'), F('copyright', 'Copyright line', 'text', { note: 'Shown after “© year”.' })] },
  seo: { key: 'seo', title: 'SEO and sharing', route: '/', check: 'seo', noPreview: true, lead: 'Search titles, descriptions, sharing images and search indexing.', fields: [
    F('hideSite', 'Ask search engines not to index the whole website', 'checkbox'),
    F('shareImage', 'Default sharing image', 'image'),
    F('pages', 'Page settings', 'repeater', { noun: 'page', fields: [F('path', 'Page address', 'text', { required: true, note: 'For example / or /about.html or /publication/books' }),
      F('title', 'Search title', 'text', { note: 'About 60 characters or fewer.' }), F('description', 'Search description', 'textarea'), F('shareImage', 'Sharing image', 'image'), F('noindex', 'Ask search engines not to index this page', 'checkbox')] })] },
  redirects: { key: 'redirects', title: 'URL redirects', route: '/', check: 'redirects', noPreview: true, lead: 'Send visitors from an address that no longer exists to a new one. These work in the browser; they are not server (301) redirects and do not replace a page that still exists.', fields: [
    F('rules', 'Redirects', 'repeater', { noun: 'redirect', fields: [F('from', 'Old address', 'text', { required: true, note: 'For example /readings/old-category' }), F('to', 'New address', 'text', { required: true, note: 'A path starting with / or an https:// address.' }), F('subpages', 'Also redirect pages under the old address', 'checkbox')] })] },
  branding: { key: 'branding', title: 'Logos and brand images', route: '/', fields: [F('logo', 'Header and footer logo', 'image', { note: 'Leave empty to keep the current NEU CPS logo.' }), F('heroLogo', 'Homepage banner logo', 'image', { note: 'Leave empty to keep the current New Era University logo.' })] },
};

/* Sidebar. Each leaf is a hash route handled in main.js. */
export const NAV = [
  { label: 'Dashboard', icon: 'home', href: '#/' },
  { heading: 'Website Content' },
  { label: 'About', icon: 'info', href: '#/single/about' },
  { label: 'Bulletin', icon: 'news', children: [['News', '#/bulletin'], ['Upcoming Events', '#/events']] },
  { label: 'Research and Publication', icon: 'journal', children: [
    ['Research', '#/collection/research'],
    ['Kaningningan Journal', '#/single/journal', [['Volumes', '#/collection/volumes'], ['Editorial Board', '#/collection/editorial-board'], ['Board introduction', '#/single/board-intro'], ['Editorial Policy', '#/single/editorial-policy']]],
    ['Books', '#/collection/books'],
    ['Insights', '#/collection/readings'],
    ['Features', '#/collection/features']] },
  { label: 'Authors', icon: 'info', href: '#/collection/authors' },
  { label: 'Videos', icon: 'video', href: '#/collection/videos' },
  { label: 'Programs', icon: 'program', href: '#/collection/programs' },
  { label: 'Contact Information', need: 'site.settings', icon: 'contact', href: '#/single/contact' },
  { heading: 'Assets' },
  { label: 'Media Library', icon: 'media', href: '#/media' },
  { heading: 'Website Appearance', need: 'site.settings' },
  { label: 'Appearance', need: 'site.settings', icon: 'look', children: [['Homepage sections', '#/single/homepage'], ['Homepage banner', '#/hero'], ['Navigation menus', '#/single/navigation'], ['Announcement bar', '#/single/announcement'], ['Logos', '#/single/branding'], ['Image display', '#/image-display']] },
  { heading: 'SEO and Settings', need: 'site.settings' },
  { label: 'SEO and Sharing', need: 'site.settings', icon: 'seo', href: '#/single/seo' },
  { label: 'URL Redirects', need: 'site.settings', icon: 'redirect', href: '#/single/redirects' },
  { label: 'Site Information', need: 'site.settings', icon: 'info', href: '#/single/site-info' },
  { heading: 'Administration', need: 'activity.view' },
  { label: 'Users and Roles', need: 'super', icon: 'users', href: '#/users' },
  { label: 'Activity Log', need: 'activity.view', icon: 'activity', href: '#/activity' },
];

/* Documents that change the whole website. Matches cps_is_setting() in cms-roles.sql. */
export const SETTING_PAGES = ['navigation', 'homepage', 'announcement', 'site-info', 'seo', 'redirects', 'branding', 'contact'];
