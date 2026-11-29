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

## Header, search and bulletin pages

- **Menus** come from *Website Content → Navigation* in the admin once saved there; until then, from `content/navigation.json`. A menu saved earlier keeps its old entries until you edit it. Under Publication the intended items are *Kaningningan Journal* (`/publication`) and *Books* (`/publication/books`); the journal pages link to one another in a second row.
- **Search** (header button, results at `/search?q=…`) looks through published bulletins, upcoming events shown on the homepage, and the site's content documents. It runs in the browser and needs no database changes. It reads up to 1,000 bulletins and 1,000 events. An event result opens that event on the homepage.
- **Bulletins** have their own pages at `/bulletin/<slug>`. `/bulletin` is the list.
- `_redirects` (live host) and `server.js` (local) must both send `/search` and `/bulletin/*` to the application page.

## Homepage and footer
- **Carousel** (admin: Appearance → Homepage banner): up to 8 slides that can be added, hidden, removed and reordered. Each has an image (alt text, cropping, focus point, optional phone image), an optional heading, text and button, and an optional time on screen. Without its own heading, a slide shows the shared heading, tagline and button from Homepage sections. Rotation can be switched off; visitors can pause it, and it starts paused when their device asks for reduced motion. A banner saved before this change still displays; publishing it again saves the new format.
- **Bulletin** shows three posts, pinned and featured first. **Upcoming Events** shows the next three, with a button for the rest. Search lists the events the homepage shows and links to each one.
- **Footer**: address, email, telephone (left out when empty) and social links come from Contact Information (social links must start with `https://`); the short description comes from Site information; footer links come from Navigation, or the main menu sections when none are set.

## Bulletin and About pages
- **Bulletin** (`bulletin.html`): news and announcements with search (title, summary, text and content blocks) and a category filter. The choice stays in the address (`?q=`, `?category=news|announcement`, `?page=`) so it can be shared. With both categories shown, each lists its first six posts (seven when the first is pinned or featured); one category shows nine per page. `js/post-card.js` draws the cards here and on the homepage.
- **About** (`about.html`): the timeline follows the order set in the admin. An advisor without a usable photo shows initials. A link to a section (such as `/about.html#timeline`) is re-aligned after saved content loads.

## Publication, Readings, Videos and Programs
- Readings categories, video collections and Books have search, a year filter (once items are dated) and 12 items per page. The choice stays in the address (`?q=`, `?year=`, `?page=`).
- Reading, video and book pages list up to three related items from the same list, those sharing the most tags first. These pages and journal articles have a "Copy link" button.
- Videos: an ordinary `https://` YouTube or Vimeo link works as the embed link. The **Video** content block places a video inside any page that has content blocks; only YouTube and Vimeo play in the page, an uploaded file plays in the browser's player, and other addresses appear as a link.

## Adding content
Add an object to the relevant JSON array with a unique `id`; its page and card appear automatically. Fill `cover`/`thumbnail`/`pdf` with paths, `video.embed` (https URL) or `video.file`. Empty fields render as clearly labelled "not yet uploaded" placeholders.

## Admin CMS (`/admin/`)
One dashboard with a collapsible sidebar (`admin/index.html`, code in `admin/js/`). The old `news.html`, `events.html` and `content.html` addresses redirect to it.

**One-time setup:** run `supabase/cms-upgrade.sql` in the Supabase SQL Editor (after `schema.sql`, `events.sql`, `site-content.sql`). It only adds things: `content_drafts` (admin-only), `media_assets` (admin-only) and a `cover_settings` column on `posts` and `events`. Until it has run, the dashboard shows a notice, section content can only be published directly, and the media library is off.

- **Sections:** published content lives in `site_content`; unpublished work lives in `content_drafts`. Publishing one entry leaves other drafts private. Delete, unpublish and reordering take effect on the live site immediately.
- **Forms:** fields are defined in `admin/js/schemas.js`.
- **Images:** display settings (alt text, fit, focal point, ratio, size, mobile image) are saved beside each image and applied by `js/cms-site.js`. Crop and resize save a new file and keep the original. JPG, PNG and WebP uploads longer than 2560 px on a side are saved at 2560 px (moving images, and any whose smaller copy would not be a smaller file, are kept as they are); files already uploaded are unchanged. If a phone image cannot load, the main image is shown. Missing pictures in article covers and content blocks are removed or, in galleries, replaced by a quiet frame.
- **Built-in banner:** browsers pick one of `assets/banner-960.webp`, `-1600`, `-2400` or `-3300`; `assets/banner.png` is the fallback. After changing the artwork, remake the four copies.
- **Media library:** use *Import earlier uploads* once to list files uploaded before the upgrade. Files referenced by content or drafts cannot be deleted.
- **Content blocks:** run `supabase/cms-blocks.sql` once (after `cms-upgrade.sql`) to enable blocks on bulletin posts. Section pages need no extra SQL. All blocks are drawn by `js/blocks.js`, which rebuilds rich text from an allow-list. A *Hidden* block is not shown, but its text is still in the published data, so don't use it for private material.
- **Publishing (run `supabase/cms-publishing.sql` once, after `cms-blocks.sql`):** bulletins and events get In review, Scheduled and Expired states, publish and removal times, homepage visibility and revision history; bulletins can be pinned or featured. Database rules apply the times when pages are read, so no cron job is needed (an already open page needs a reload). Section entries support In review and Archived but not timed publishing. Section history covers published versions only. History is kept indefinitely, including for deleted items (there is no screen to recover deleted items yet). Who may publish depends on roles (see below); until `supabase/cms-roles.sql` has run, any admin can publish.
- **Autosave:** saves drafts after a pause and never publishes. For published bulletins and events it keeps a private recovery copy. New items are autosaved only after the first manual save.
- Once a section has been published from the CMS, `site_content` takes priority over the matching `content/*.json` file.

## Website settings (admin: Website Appearance and SEO and Settings)
Navigation menus and footer links, homepage sections, the announcement bar, site information, SEO and redirects are stored in `site_content`, so they need no extra SQL. Until one is published, the pages keep what is built into the HTML (defaults are in `content/*.json`).

- Changes apply after the page loads, so on a first visit the built-in wording can show briefly. Menus are cached in the browser to reduce this.
- **Search engine details:** every public page gets a description, a canonical address and social sharing tags. Articles, books, videos and bulletin posts use their own summary and picture. Rules saved in the admin SEO page take priority. Search results and unknown addresses are marked `noindex`.
- **SEO limits:** per-page details are added by JavaScript. Google usually reads them; Facebook, Messenger and most chat apps do not, so they see only the tags written into the pages: their own summary for the homepage, About and Bulletin, a general one for routed pages, and the banner picture (`assets/share.jpg`) for all of them. Showing each article in link previews needs a server step. `robots.txt` keeps the admin area out of search. The website address, https://neucps.roddneycaberto.workers.dev, is written into `robots.txt`, `sitemap.xml` and the head tags of `index.html`, `about.html`, `bulletin.html` and `app.html`; change it in all of them if the address changes. The sitemap is a fixed list of the main section pages; it does not list individual articles, books, videos or posts.
- **Redirects** run in the browser, and only for addresses that would otherwise show "Page not found". They are not HTTP 301 redirects. For those, use the host's redirect rules (`_redirects`, `.htaccess`). The host must serve `404.html` for unknown addresses.
- Readings and Videos categories can be added, renamed, reordered and (when empty) deleted. Changing a URL slug adds a redirect. Update menu links and per-page SEO settings that use the old address. Bulletin types stay News and Announcements.
- Tags are available on books, readings and videos (not bulletins or events).

## Roles and activity log (admin: Administration)

**Setup:** back up the database, then run `supabase/cms-roles.sql` once in the **website** project's SQL Editor, after `cms-publishing.sql`. It runs in one transaction and stops without changes if the earlier tables are missing. Until it has run, every admin keeps full access.

- Everyone who is already in `admin_users` becomes a **super admin**. Rows added later default to **author**. On a fresh install, add your first admin before running the script, or set that row's `role` to `super_admin`.
- **Super admin:** everything, including accounts and permissions. **Editor** (default): create, edit, publish and delete content and media. **Author** (default): create and edit drafts, upload media and send work for review. Super admins can change what Editor and Author may do under *Users and Roles*.
- The database enforces these rules; the dashboard only hides what a role cannot use. An open session updates its buttons after a reload.
- **Accounts and passwords stay in Supabase Authentication.** Turn off public sign-ups. Invite people from the dashboard (below), or create the account in Supabase and then use *Give access to an existing account* once their email is confirmed.
- If no super admin remains (for example, the account was deleted in Supabase), run in the SQL Editor: `update public.admin_users set role = 'super_admin' where email = 'person@example.com';`

Limits:

- All admins can read unpublished content and version history, including who saved each version.
- Authors can edit other people's drafts and the shared section and page drafts, so review a draft before publishing it. Publishing a single page publishes all of its draft fields. Authors can view, but not edit, published and scheduled bulletins and events.
- Authors' uploads go to the public storage bucket: anyone who has a file's address can open it.
- *Publish content* includes unpublishing, so it can take section entries off the website without *Delete content*.
- Editors do not have *Website settings* (menus, homepage, contact details, SEO and so on) by default.
- If a section has neither a draft nor a published version in the database, the first save cannot be checked for removed entries, and may be logged under the section name only. The live website is not changed by a draft.
- The activity log starts when the script runs and does not record sign-ins. Repeated draft edits by one person within 10 minutes count as one entry. People with SQL Editor access can change it.

## Email invitations (admin: Users and Roles)
A super admin enters an email and picks Editor or Author. The `invite-admin` Edge Function emails a link, the person chooses a password at `/admin/`, and the dashboard opens. *Forgot password?* on the sign-in screen uses the same password screen. The database checks that the caller is a super admin. Supabase supplies the secret key to the function; it is never in this repository or the browser.

**Setup, once, in the website's Supabase project** (after `cms-roles.sql`):
1. **Email service.** Supabase's built-in email only reaches your own project team, with a very low hourly limit ([docs](https://supabase.com/docs/guides/auth/auth-smtp)). Add your own SMTP provider under *Authentication → Emails → SMTP Settings*.
2. **Addresses.** Under *Authentication → URL Configuration*, set *Site URL* to `https://neucps.roddneycaberto.workers.dev` and add `https://neucps.roddneycaberto.workers.dev/admin/` to *Redirect URLs*. Without this, email links open the wrong page.
3. **Sign-ups.** Turn off *Allow new users to sign up* (*Authentication → Sign In / Providers*). Invitations still work.
4. **Database.** Run `supabase/admin-invites.sql` in the SQL Editor.
5. **Function.** *Edge Functions → Deploy a new function → Via Editor*. Name it `invite-admin`, replace the sample with `supabase/functions/invite-admin/index.ts`, and deploy. No secrets are needed. If the website address changes, add a `SITE_URL` secret and update step 2. If every request fails with "Invalid JWT" in the function logs, turn off the function's *Verify JWT* option; the function still checks the caller through the database.
6. **Optional:** edit the *Invite user* and *Reset password* email templates under *Authentication → Emails*. Keep the confirmation link in them.

Invitation links expire. To send a new one before the person has accepted, invite the same address again. If they opened the link but did not finish choosing a password, they use *Forgot password?*.

## Deployment
- Cloudflare Workers (current host) and Netlify: `_redirects` included. `.assetsignore` stops Cloudflare publishing `supabase/`, `docs/`, `server.js` and this README. Other hosts need their own rule for these.
- After deploying, check that `/supabase/schema.sql` returns "not found" and that `/publication` still loads.
- Apache: needs rewrite rules matching `_redirects` (no `.htaccess` file is in this repository).
- nginx: `location ~ ^/(publication|readings|videos|programs)(/|$) { try_files /app.html =404; }` and `error_page 404 /404.html;`
- GitHub Pages: no rewrites; copy `app.html` to `404.html` as a workaround (routes work, but with a 404 status).
- On static hosts, unknown IDs inside valid sections show the in-app 404 with HTTP 200 (marked `noindex`).
