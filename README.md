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

## Deployment
- Netlify / Cloudflare Pages: `_redirects` included.
- Apache: `.htaccess` included.
- nginx: `location ~ ^/(publication|readings|videos|programs)(/|$) { try_files /app.html =404; }` and `error_page 404 /404.html;`
- GitHub Pages: no rewrites; copy `app.html` to `404.html` as a workaround (routes work, but with a 404 status).
- On static hosts, unknown IDs inside valid sections show the in-app 404 with HTTP 200 (marked `noindex`).
