# Center for Philippine Studies – New Era University

Static site: HTML5, CSS3, vanilla JavaScript. No frameworks, no build step.

## Run
```
node server.js          # http://localhost:3000  (PORT=8080 node server.js)
```
Routed pages (`/publication`, `/readings`, `/videos`, `/programs`) need an HTTP server because they use clean URLs and `fetch` JSON. Opening `index.html` via `file://` works for the static pages; routed links show a notice.

## Structure
- `index.html`, `about.html`, `bulletin.html` – static pages.
- `app.html` – shell for all routed pages; `js/router.js` (History API router), `js/views.js` (page views), `js/components.js` (reusable cards, buttons, players, filters), `js/content.js` (JSON loader).
- `js/nav-config.js` – single source for the header menu and footer; `js/layout.js` injects them.
- `content/*.json` – ALL content (authors, journal, editorial board/policy, volumes, books, readings, videos, programs). Each file has a `_help` key describing its fields. Entries are placeholders (`"placeholder": true`); replace them and set it to `false`.
- `assets/{covers,thumbnails,authors,programs,videos}` and `documents/{volumes,books,articles,programs}` – drop files here and reference them by path in the JSON.
- `404.html` – custom 404.

## Routes
| Route | View |
|---|---|
| `/publication` | About the Journal |
| `/publication/editorial-board`, `/publication/editorial-policy` | Board, policy |
| `/publication/volumes`, `/:volumeId`, `/:volumeId/:articleId` | Volumes, volume, article |
| `/publication/books`, `/:bookId` | Books, book |
| `/readings` and `/readings/{history-and-culture,economy-and-governance,literature,sports-and-leisure,feature-articles}`, `/readings/:category/:articleId` | Readings |
| `/videos`, `/videos/{rizal-lecture-series,kasaysayan-at-kulturang-pilipino}`, `/videos/:category/:videoId` | Videos |
| `/programs`, `/programs/hamm`, `/programs/level-up` | Programs |

## Adding content
Add an object to the relevant JSON array with a unique `id`; its page and card appear automatically. Fill `cover`/`thumbnail`/`pdf` with paths, `video.embed` (https URL) or `video.file`. Empty fields render as clearly labelled "not yet uploaded" placeholders.

## Admin CMS (`/admin/`)
One dashboard with a collapsible sidebar (`admin/index.html`, code in `admin/js/`). The old `news.html`, `events.html` and `content.html` addresses redirect to it.

**One-time setup:** run `supabase/cms-upgrade.sql` in the Supabase SQL Editor (after `schema.sql`, `events.sql`, `site-content.sql`). It only adds things: `content_drafts` (admin-only), `media_assets` (admin-only) and a `cover_settings` column on `posts` and `events`. Until it has run, the dashboard shows a notice, section content can only be published directly, and the media library is off.

- **Sections:** published content lives in `site_content`; unpublished work lives in `content_drafts`. Publishing one entry leaves other drafts private. Delete, unpublish and reordering take effect on the live site immediately.
- **Forms:** fields are defined in `admin/js/schemas.js`.
- **Images:** display settings (alt text, fit, focal point, ratio, size, mobile image) are saved beside each image and applied by `js/cms-site.js`. Crop and resize save a new file and keep the original.
- **Media library:** use *Import earlier uploads* once to list files uploaded before the upgrade. Files referenced by content or drafts cannot be deleted.
- **Content blocks:** run `supabase/cms-blocks.sql` once (after `cms-upgrade.sql`) to enable blocks on bulletin posts. Section pages need no extra SQL. All blocks are drawn by `js/blocks.js`, which rebuilds rich text from an allow-list. A *Hidden* block is not shown, but its text is still in the published data, so don't use it for private material.
- **Publishing (run `supabase/cms-publishing.sql` once, after `cms-blocks.sql`):** bulletins and events get In review, Scheduled and Expired states, publish and removal times, homepage visibility and revision history; bulletins can be pinned or featured. Database rules apply the times when pages are read, so no cron job is needed (an already open page needs a reload). Section entries support In review and Archived but not timed publishing. Section history covers published versions only. History is kept indefinitely, including for deleted items (there is no screen to recover deleted items yet). *In review* is a label: until roles exist, any admin can publish.
- **Autosave:** saves drafts after a pause and never publishes. For published bulletins and events it keeps a private recovery copy. New items are autosaved only after the first manual save.
- Once a section has been published from the CMS, `site_content` takes priority over the matching `content/*.json` file.

## Website settings (admin: Website Appearance and SEO and Settings)
Navigation menus and footer links, homepage sections, the announcement bar, site information, SEO and redirects are stored in `site_content`, so they need no extra SQL. Until one is published, the pages keep what is built into the HTML (defaults are in `content/*.json`).

- Changes apply after the page loads, so on a first visit the built-in wording can show briefly. Menus are cached in the browser to reduce this.
- **SEO limits:** titles, descriptions, Open Graph tags and `noindex` are added by JavaScript. Google usually reads them; Facebook, Messenger and most chat apps do not. Link previews there need tags written into the HTML or added by a server. `robots.txt` and sitemaps are not managed.
- **Redirects** run in the browser, and only for addresses that would otherwise show "Page not found". They are not HTTP 301 redirects. For those, use the host's redirect rules (`_redirects`, `.htaccess`). The host must serve `404.html` for unknown addresses.
- Readings and Videos categories can be added, renamed, reordered and (when empty) deleted. Changing a URL slug adds a redirect. Update menu links and per-page SEO settings that use the old address. Bulletin types stay News and Announcements.
- Tags are available on books, readings and videos (not bulletins or events).

## Header, search and bulletin pages

- **Menus** come from *Website Content → Navigation* in the admin once saved there; until then, from `content/navigation.json`. A menu saved earlier keeps its old entries until you edit it. Under Publication the intended items are *Kaningningan Journal* (`/publication`) and *Books* (`/publication/books`); the journal pages link to one another in a second row.
- **Search** (header button, results at `/search?q=…`) looks through published bulletins, upcoming and past events that are still published, and the site's content documents. It runs in the browser and needs no database changes. It reads up to 1,000 bulletins and 1,000 events. Results for events lead to the homepage events panel.
- **Bulletins** have their own pages at `/bulletin/<slug>`. `/bulletin` is the list.
- `_redirects` (live host) and `server.js` (local) must both send `/search` and `/bulletin/*` to the application page.

## Deployment
- Netlify / Cloudflare Pages: `_redirects` included.
- Apache: `.htaccess` included.
- nginx: `location ~ ^/(publication|readings|videos|programs)(/|$) { try_files /app.html =404; }` and `error_page 404 /404.html;`
- GitHub Pages: no rewrites; copy `app.html` to `404.html` as a workaround (routes work, but with a 404 status).
- On static hosts, unknown IDs inside valid sections show the in-app 404 with HTTP 200 (marked `noindex`).
