# Center for Philippine Studies

**New Era University · Website and content management system**

The official website of the Center for Philippine Studies (CPS), with a private admin dashboard for staff to publish and manage content without writing code.

**Live site:** https://neucps.roddneycaberto.workers.dev  
**Admin dashboard:** `/admin/` (sign-in required)

---

## What the website offers

| Section | Description |
|---|---|
| **Home** | Banner carousel, latest bulletins and upcoming events |
| **Bulletin** | News and announcements, with search and filters |
| **Research and Publication** | Research, the Kaningningan Journal, books, insights and features |
| **Digital Publications** | A searchable archive of PDF publications with an in-browser reader (page-flip and scroll views). Items can be public or limited to approved readers |
| **Videos** | Lecture series and video collections |
| **Programs** | Center programs |
| **About** | Mission, advisors and timeline |
| **Search** | Site-wide search across bulletins, events and pages |

## What staff can do in the admin

- Create, edit, schedule and publish bulletins, events and page content
- Review a summary of changes before anything goes live
- Save drafts automatically and restore earlier versions
- Upload and manage images, PDFs and other media
- Edit menus, the homepage banner, footer, contact details and SEO settings
- Manage Digital Publications and approved readers
- Assign roles (Super Admin, Editor, Author) and view an activity log

Keyboard shortcuts: `Ctrl/Cmd + S` saves, `Ctrl/Cmd + Enter` publishes.

## Built with

- HTML, CSS and vanilla JavaScript. No framework and no build step
- [Supabase](https://supabase.com) for the database, file storage and sign-in
- [Cloudflare Workers](https://workers.cloudflare.com) for hosting
- [PDF.js](https://mozilla.github.io/pdf.js/) and [page-flip](https://github.com/Nodlik/StPageFlip) for the publication reader (included in `vendor/`)

## Run it locally

Requires [Node.js](https://nodejs.org).

```bash
node server.js              # http://localhost:3000
PORT=8080 node server.js    # use another port
```

Use the local server rather than opening files directly, because pages use clean URLs and load content over HTTP.

## Project layout

```
index.html, about.html, bulletin.html   Main pages
app.html                                Shell for all other pages
js/                                     Router, views, components, search, reader
admin/                                  Admin dashboard (admin/js holds its code)
content/                                Default content (JSON), used until edited in the admin
assets/                                 Images and media
vendor/                                 PDF.js and page-flip
supabase/                               Database scripts and Edge Functions
docs/                                   Guides and technical reference
style.css, modern.css, library.css      Styles
_redirects                              Page routing for the host
```

## Setup and deployment

The site is deployed to Cloudflare Workers from the `main` branch. Database changes are applied by hand in the Supabase SQL Editor, in this order:

1. `supabase/schema.sql`, `events.sql`, `site-content.sql`
2. `supabase/cms-upgrade.sql`
3. `supabase/cms-blocks.sql`
4. `supabase/cms-publishing.sql`
5. `supabase/cms-roles.sql`
6. `supabase/publications.sql` (Digital Publications)

Back up the database before running any script. Admin and reader invitations use Supabase Edge Functions, deployed from GitHub Actions. See [`supabase/ADMIN-INVITATIONS-SETUP.md`](supabase/ADMIN-INVITATIONS-SETUP.md) and [`docs/DIGITAL-PUBLICATIONS.md`](docs/DIGITAL-PUBLICATIONS.md).

## Security

- Only the Supabase publishable key is used in website code. Never place a service-role key or access token in the front end.
- Database rules enforce who can read and edit each item. The admin only hides what a role cannot use.
- Public sign-ups are off. Admins and readers are invited.
- Accounts and passwords are managed in Supabase Authentication.

## Documentation

| Guide | Contents |
|---|---|
| [`docs/REFERENCE.md`](docs/REFERENCE.md) | Routes, content, admin CMS, roles, SEO, hosting and known limits |
| [`docs/DIGITAL-PUBLICATIONS.md`](docs/DIGITAL-PUBLICATIONS.md) | Digital Publications setup, deployment and checklist |
| [`supabase/ADMIN-INVITATIONS-SETUP.md`](supabase/ADMIN-INVITATIONS-SETUP.md) | Inviting administrators |
| [`docs/ADMIN-DASHBOARD-DEVLOG.md`](docs/ADMIN-DASHBOARD-DEVLOG.md) | Admin dashboard development log |

## Contributing

Make each change on its own branch and open a pull request. Changes reach the live site only when the pull request is merged into `main`.
