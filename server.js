#!/usr/bin/env node
/* =========================================================
   Zero-dependency static server with clean-URL routing.
     node server.js            -> http://localhost:3000
     PORT=8080 node server.js
   - /publication, /research, /insights, /features, /events, /videos, /programs, /search and single
     bulletins (/bulletin/...) are answered with app.html; js/router.js renders them.
   - Direct links and browser refresh work on every route.
   - Unknown URLs get 404.html with a real 404 status.
   ========================================================= */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const SPA_ROUTE = /^\/(?:(?:publication|research|insights|features|events|readings|videos|programs|search)(?:\/.*)?|bulletin\/.+)$/;
// The live host also serves about.html and bulletin.html without the extension.
const CLEAN_PAGES = { '/about': '/about.html', '/bulletin': '/bulletin.html' };
// Readings became Insights. A single article (/readings/category/id) is mapped by js/router.js,
// because the same id can exist in two categories.
const REDIRECTS = { '/app': '/publication', '/publications.html': '/publication', '/programs.html': '/programs/hamm', '/readings': '/insights' };
const READINGS_CATEGORY = /^\/readings\/[^/]+\/?$/;
const PRIVATE = new Set(['server.js', '.htaccess', '_redirects', 'README.md', 'docs', 'supabase']); // also see .assetsignore

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.md': 'text/markdown; charset=utf-8',
};

function sendFile(req, res, file, status = 200) {
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(500); res.end('Server error'); return; }
    res.writeHead(status, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}
const notFound = (req, res) => sendFile(req, res, path.join(ROOT, '404.html'), 404);

http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return; }

  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400); res.end('Bad request'); return; }

  if (READINGS_CATEGORY.test(pathname)) { res.writeHead(301, { Location: '/insights' }); res.end(); return; }
  if (REDIRECTS[pathname]) { res.writeHead(301, { Location: REDIRECTS[pathname] }); res.end(); return; }
  if (SPA_ROUTE.test(pathname)) {
    if (pathname.length > 1 && pathname.endsWith('/')) { res.writeHead(301, { Location: pathname.replace(/\/+$/, '') }); res.end(); return; }
    sendFile(req, res, path.join(ROOT, 'app.html'));
    return;
  }

  if (pathname === '/') pathname = '/index.html';
  pathname = CLEAN_PAGES[pathname] || pathname;
  const file = path.normalize(path.join(ROOT, pathname));
  const parts = path.relative(ROOT, file).split(path.sep);
  const blocked = !file.startsWith(ROOT + path.sep) || parts.some((p) => p.startsWith('.') || PRIVATE.has(p) || p === 'node_modules');
  if (blocked) { notFound(req, res); return; }

  fs.stat(file, (err, stat) => {
    if (err) { notFound(req, res); return; }
    if (stat.isDirectory()) {
      const index = path.join(file, 'index.html');
      fs.existsSync(index) ? sendFile(req, res, index) : notFound(req, res);
      return;
    }
    sendFile(req, res, file);
  });
}).listen(PORT, () => console.log(`Center for Philippine Studies site running at http://localhost:${PORT}`));
