/* One PDF reading window for the whole website. Any <button data-read-pdf data-src data-title>
   opens the shared reader (js/reader.js) over the current page; nothing is downloaded first. */
import { openReader } from './reader.js';

const isSupabasePublic = (u) => /\/storage\/v1\/object\/public\//.test(u);
const slug = (s) => String(s || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'document';

/** Address that makes the browser save the file instead of showing it. */
export function downloadUrl(url, title) {
  if (!isSupabasePublic(url)) return url;
  const u = new URL(url, location.href); u.searchParams.set('download', `${slug(title)}.pdf`); return u.href;
}

let installed = false; let open = null;
export function openPdf({ url, title = 'Document', trigger = null }) {
  if (open) return;
  const dlg = document.createElement('dialog');
  dlg.className = 'pdf-modal'; dlg.setAttribute('aria-label', `Reading: ${title}`);
  const head = document.createElement('div'); head.className = 'pdf-modal__head';
  const h = document.createElement('p'); h.className = 'pdf-modal__title'; h.textContent = title;
  const x = document.createElement('button'); x.type = 'button'; x.className = 'pdf-modal__close'; x.textContent = 'Close'; x.setAttribute('aria-label', 'Close the reader');
  head.append(h, x);
  const body = document.createElement('div'); body.className = 'pdf-modal__body';
  dlg.append(head, body); document.body.append(dlg);
  let reader = null; let done = false;
  const finish = () => {
    if (done) return; done = true; open = null;
    try { reader?.close(); } catch { /* already closed */ }
    document.body.classList.remove('pdf-open'); dlg.remove(); trigger?.focus?.();
  };
  x.addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', finish);
  dlg.showModal(); document.body.classList.add('pdf-open'); open = { dlg };
  openReader(body, { title, getUrl: async () => url, getDownloadUrl: async () => downloadUrl(url, title) })
    .then((r) => { if (done) r.close(); else reader = r; });
}

/** Call once. Works for buttons added later (page changes), so views need no wiring. */
export function installPdfReader() {
  if (installed) return; installed = true;
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-read-pdf]'); if (!b) return;
    e.preventDefault(); openPdf({ url: b.dataset.src, title: b.dataset.title || 'Document', trigger: b });
  });
}
installPdfReader();
