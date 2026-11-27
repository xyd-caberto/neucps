/* Previews. Pages render with the real public templates: the unsaved document is
   handed to the preview frame through this tab's sessionStorage. */
import * as pub from '/js/components.js';
import { h, button, modal } from './ui.js';

function show(configure) {
  const frame = h('iframe', { title: 'Content preview', class: 'preview-iframe' });
  configure(frame);
  const size = (w) => { frame.style.width = w; };
  modal({ title: 'Preview (not published)', wide: true, onClose: clearPreview,
    body: [h('div', { class: 'row' }, button('Desktop', () => size('100%')), button('Mobile', () => size('390px'))), h('div', { class: 'preview-stage' }, frame)] });
}
function clearPreview() {
  Object.keys(sessionStorage).filter((k) => k.startsWith('cps-preview:')).forEach((k) => sessionStorage.removeItem(k));
}

export function previewPage(route, docs) {
  try { for (const [key, doc] of Object.entries(docs)) sessionStorage.setItem(`cps-preview:${key}`, JSON.stringify(doc)); }
  catch { modal({ title: 'Preview unavailable', body: h('p', {}, 'Your browser is blocking temporary storage, which the preview needs.') }); return; }
  const [path, hash] = route.split('#');
  show((frame) => { frame.src = `${path}?preview=1${hash ? `#${hash}` : ''}`; });
}

export function previewCard({ title, kicker, text, body = [], blocks = [], image, imageSettings = {} }) {
  const card = pub.grid([pub.card({ media: image ? { src: image, alt: imageSettings.alt || '', kind: 'thumb', settings: imageSettings } : null, kicker, title: title || 'Untitled', text })]);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${location.origin}/"><link rel="stylesheet" href="/style.css"><style>.reveal{opacity:1!important;transform:none!important}</style></head><body><section class="section"><div class="container">${card}<div class="article"><div class="prose">${pub.paragraphs(body)}</div>${window.cpsBlocks.html(blocks)}</div></div></section><script src="/js/cms-site.js"><\/script></body></html>`;
  show((frame) => { frame.srcdoc = html; });
}
