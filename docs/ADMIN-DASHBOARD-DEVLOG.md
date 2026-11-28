# NEU CPS Admin Dashboard — Devlog & Feature Guide

**Repository:** `primebank-db/neucps`  
**Dashboard route:** `/admin/`  
**Stack:** HTML, CSS, vanilla JavaScript and Supabase (Auth, PostgreSQL and Storage).

## 1. Overview

The NEU CPS Admin Dashboard is a browser-based CMS for maintaining the Center for Philippine Studies website without editing source code or JSON for routine content updates. Administrators sign in, select a section, use structured forms, preview changes and publish content.

The interface reuses the public website's design tokens and NEU CPS branding, with a navy sidebar, blue headings and gold accents.

## 2. Dashboard interface and access

- **Secure sign-in:** Supabase email/password authentication, followed by an additional check that the account exists in `admin_users`. Authenticated users who are not listed as administrators are signed out.
- **Collapsible sidebar:** Desktop navigation can be minimized or expanded; the preference is remembered in the browser.
- **Mobile navigation:** A slide-out drawer, overlay and close controls adapt the dashboard to smaller screens.
- **Organised navigation:** Website Content, Assets, Website Appearance, and SEO and Settings.
- **Administrator controls:** Shows the signed-in account, opens the public website in a separate tab, and provides sign-out.
- **Usability safeguards:** Active-page highlighting, nested navigation, keyboard focus styles, a skip-to-content link, and warnings before leaving or signing out with unsaved changes.

## 3. Dashboard overview

The dashboard displays:
- Published section entries
- Published bulletin posts
- Upcoming events
- Drafts and pending edits

It also provides quick actions to add a bulletin post, event, reading or video, or open the media library. Overview lists include recently updated bulletins/events, drafts and pending edits, items awaiting review, scheduled items and upcoming events.

## 4. Website content management

Content is edited through labelled, structured forms and repeatable fields rather than a code editor. Collection pages support searching/filtering, adding and editing entries, reordering, previewing, publishing and deleting. Duplication creates a draft when draft support is installed.

### About
Edit the introduction, overview, pillars, mission, vision, Board of Advisors and timeline. Repeatable advisor and milestone entries can include photos and supporting details.

### Bulletin — News and Announcements
Create and manage posts with title, type, URL slug, summary, article text and cover image. Search and filter by status or type. With publishing support installed, posts can be pinned, featured and included or excluded from the homepage.

### Publication
Manage About the Journal content and journal facts; volumes and covers; full-volume PDFs; articles within volumes, including authors, page details, abstracts and article PDFs; Editorial Board members and photos; the Board introduction; Editorial Policy sections and downloadable documents; and author profiles/biographies.

### Books
Manage titles, authors, publication dates, descriptions, cover images, PDF files, purchase links and tags.

### Readings
Manage articles and categories. Article fields include title, authors, date, summary, article text, thumbnail, PDF/document, tags and optional content blocks. Categories can be added, renamed, reordered and deleted when empty. Renaming a category slug creates a browser-side redirect; related menu and SEO links may also need updating.

### Videos
Manage collections and categories, titles, dates, descriptions, thumbnails, tags and video sources. Videos can use YouTube/Vimeo embed URLs, uploaded video files or external links. Categories can be added, renamed, reordered and deleted when empty.

### Programs
Manage program titles, taglines, descriptions, objectives, activities, photographs/captions and related downloadable resources or links.

### Events and Calendar
Create and manage events with title, date, start/end times, venue, description and cover image. Events have list and calendar views plus upcoming/past filters. With publishing support installed, events can be scheduled, expired or cancelled and their homepage visibility can be controlled.

### Contact Information
Update the contact address, email address and telephone number shown on the public website.

## 5. Visual content-block editor

The block builder provides a no-code way to assemble page content. Available block types:

- **Rich text:** Supported headings, paragraphs, lists, links, tables and quotations.
- **Banner:** Heading, text, image and call-to-action link.
- **Cards:** Repeatable cards with image, title, text and link.
- **Callout:** Information or important-notice panel.
- **Gallery:** Images with captions.
- **Image and text:** Image paired with formatted text, positioned left or right.
- **Custom fields:** Label/value information lists.

Blocks can be dragged to reorder, moved up/down, duplicated or removed. Each block can define spacing, alignment and visibility (all screens, desktop/tablet, mobile or hidden). Rich text is rebuilt from an allow-list of safe HTML elements before it is rendered.

**Dependency:** The block editor is implemented in the dashboard. Bulletin post blocks require `supabase/cms-blocks.sql`; section-page blocks do not need that extra migration. A hidden block is hidden from display, not private—never store confidential information in it.

## 6. Image and media management

Image controls are available wherever an image field is used, not only on the homepage banner.

- Upload a new image, choose an existing image from the media library, replace the selected image or remove it.
- Edit descriptive alt text.
- **Adjust display:** Choose cover (fill/crop), contain (show the whole image) or scale-down; set aspect ratio, maximum width and frame height; reposition the focal point; and optionally choose a separate mobile image and mobile focal point.
- **Crop and resize:** Drag and resize the crop selection, set output dimensions and save the result as a new image. The original file remains untouched.
- **Website-wide image default:** Set the default fit for content images; individual image settings take priority.
- **Homepage banner:** Manage the three carousel slides separately.
- **Media library:** Browse, search and filter reusable images, videos and documents by type/folder; import files uploaded before the library index was introduced.

Supported uploads: JPG, PNG, WebP and GIF images (8 MB maximum); PDF documents (25 MB maximum); MP4 and WebM videos (50 MB maximum). Files are stored in the Supabase `cps-post-images` bucket.

Before deleting a media asset, the CMS checks published content, drafts, bulletins and events for references. Files currently in use are protected. Revision history or external links may still refer to older assets, so check those references before deleting.

**Dependency:** The media library index and image display database columns require `supabase/cms-upgrade.sql`. Without it, the dashboard displays a setup notice and library features are unavailable. Image fields still provide direct upload, replacement, removal and supported display settings.

## 7. Drafting, preview and publishing

- **Separate drafts:** With the upgrade migration installed, unpublished section work is stored separately from public `site_content`.
- **Autosave:** Existing forms autosave after a pause; autosave never publishes. For published or scheduled bulletin/event records, it saves a private recovery copy instead of changing the live record. New records begin autosaving after their first manual save.
- **Preview:** Preview content before publishing, with desktop and mobile width options. The preview uses the public website's templates.
- **Publishing:** Publish an individual section entry without exposing other drafts. Publishing, unpublishing, deleting and reordering can affect the live website immediately.
- **Statuses:** Bulletin posts and events support Draft, In review, Scheduled, Published, Expired and Archived when the publishing migration is installed; events also support Cancelled. Section entries support In review and Archived in addition to draft/published handling, but do not support timed publishing.
- **Scheduling and expiry:** Bulletin posts and events can have publish and removal times. Database read policies apply these times, so a scheduled server job is not required. An already-open page may need a reload to reflect a status change.
- **Review limitation:** In review is currently a workflow label, not a role-based approval gate. Any authorised administrator can publish.
- **Revision history:** When enabled, versions of posts, events and published section content can be compared with the current editor content and restored into the editor. A restore does not change the live site until published. History is retained, including for deleted items, but there is no dedicated screen to recover deleted items.

## 8. Website appearance and settings

The Appearance menu includes:

- **Homepage sections:** Change headings/supporting text and show or hide the banner, search, Bulletin and Upcoming Events sections.
- **Homepage banner:** Replace the three carousel images and edit their image settings.
- **Navigation menus:** Edit header menus, dropdown links and footer links; links can be hidden.
- **Announcement bar:** Set a message, optional link, start/end dates and whether visitors can dismiss it.
- **Logos:** Change the header/footer logo and homepage banner logo.
- **Image display:** Set the website-wide default image fit.

SEO and Settings includes:

- **SEO and sharing:** Configure page titles, descriptions, sharing images and noindex settings.
- **URL redirects:** Configure browser-side redirects for old paths.
- **Site information:** Update the center name, university name and copyright wording.

### SEO and redirect limitations

SEO titles, descriptions, Open Graph and noindex values are applied by JavaScript. Search engines may process these, but Facebook, Messenger and many chat apps generally need metadata in the original HTML or server response for reliable link previews. Robots.txt and sitemap management are not included.

CMS redirects run in the browser for addresses that would otherwise show the not-found page. They are not HTTP 301 redirects and do not replace server/host redirect rules. Use the hosting platform's redirect configuration for permanent HTTP redirects.

## 9. Security and data handling

- Supabase Auth handles administrator sign-in.
- An authenticated session alone is not enough: the account must also be listed in `admin_users`.
- Drafts, media metadata and revision history use admin-only Row Level Security policies in their respective migrations.
- Public content is read from published content tables; draft content is stored separately when draft support is enabled.
- Rich text is sanitized using an explicit allow-list before rendering.

Administrator security also depends on correct Supabase Auth configuration, the `admin_users` record, database policies and Storage bucket policies.

## 10. Required database setup

Run the SQL files in the **website project's** Supabase SQL Editor, in this order, after the base schema files:

1. Base setup: `schema.sql`, `events.sql` and `site-content.sql` (as applicable to the project).
2. `supabase/cms-upgrade.sql` — private content drafts, media library index and image settings columns.
3. `supabase/cms-blocks.sql` — content blocks for bulletin posts.
4. `supabase/cms-publishing.sql` — bulletin/event scheduling, expiry, homepage flags and revision history.

The dashboard checks for optional tables/columns at sign-in and displays a setup notice when migrations are missing. Features that depend on a missing migration remain unavailable or fall back to direct publishing as described above.

## 11. Main implementation files

| File | Responsibility |
|---|---|
| `admin/index.html` | Sign-in screen and dashboard shell |
| `admin/admin.css` | Layout, responsive sidebar, forms, tables, dialogs and controls |
| `admin/js/main.js` | Authentication, administrator authorization, navigation and routing |
| `admin/js/schemas.js` | Sidebar navigation and structured form definitions |
| `admin/js/pages.js` | Dashboard overview, homepage banner and image display settings |
| `admin/js/collections.js` | Publication, books, readings, videos, programs and section editors |
| `admin/js/records.js` | Bulletin and events/calendar management |
| `admin/js/media.js` | Uploads, media library, image adjustment, cropping and resizing |
| `admin/js/forms.js` | Reusable no-code forms, repeaters and validation |
| `admin/js/blocks-editor.js` | Visual content-block and rich-text editor |
| `admin/js/autosave.js` | Delayed autosave and recovery-copy handling |
| `admin/js/preview.js` | Desktop/mobile previews using public page templates |
| `admin/js/history.js` | Revision comparison and restore-to-editor |
| `admin/js/store.js` | Published content and draft storage |
| `js/cms-site.js` | Applies CMS-managed settings to public pages |
| `js/blocks.js` | Sanitizes and renders visual content blocks |
| `supabase/cms-upgrade.sql` | Optional CMS foundation migration |
| `supabase/cms-blocks.sql` | Optional bulletin block migration |
| `supabase/cms-publishing.sql` | Optional publishing workflow and revision migration |

---
*Prepared from the repository implementation on 28 November 2026. This guide describes code-level capabilities; it does not verify which optional migrations or production permissions are active in the connected Supabase project.*
