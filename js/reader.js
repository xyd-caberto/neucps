/* PDF reader: a scrolling PDF viewer and a page-turning flipbook over the same PDF.js document.
   Pages are drawn only when near the screen and released when far away. */
const PDFJS = '/vendor/pdfjs/pdf.min.mjs';
const FLIP = '/vendor/page-flip/page-flip.browser.js';
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k.startsWith('on')) n.addEventListener(k.slice(2).toLowerCase(), v); else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, v); }
  n.append(...kids.flat().filter((x) => x != null)); return n;
};
let pdfLib; let flipLib;
const loadPdfjs = () => (pdfLib ||= import(PDFJS).then((m) => { m.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs'; return m; }));
const loadFlip = () => (flipLib ||= new Promise((res, rej) => {
  if (window.St?.PageFlip) return res(window.St.PageFlip);
  const s = document.createElement('script'); s.src = FLIP;
  s.onload = () => res(window.St.PageFlip); s.onerror = () => rej(new Error('The flipbook could not be loaded.')); document.head.append(s);
}));
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* optional */ } } };

export const friendlyError = (e) => {
  const n = e?.name || '';
  if (n === 'PasswordException') return 'This PDF is password protected and cannot be opened here.';
  if (n === 'InvalidPDFException' || n === 'FormatError') return 'This PDF appears to be damaged or is not a supported PDF file.';
  if (n === 'MissingPDFException' || n === 'UnexpectedResponseException' || n === 'ResponseException') return 'The PDF file is not available. It may have been moved, or your access link has expired. Reload the page and try again.';
  return e?.message || 'The PDF could not be opened.';
};

/** Opens the reader inside `host`. Returns { close }. */
export async function openReader(host, { getUrl, getDownloadUrl = null, title = 'Publication', onClose = null }) {
  const status = el('p', { class: 'reader-status', role: 'status' }, 'Opening the publication…');
  const root = el('div', { class: 'reader', role: 'region', 'aria-label': `Reading: ${title}` });
  root.append(status); host.replaceChildren(root);
  let doc; let loadingTask; let mode = store.get('cps-reader-mode') === 'flip' ? 'flip' : 'scroll';
  let page = 1; let zoom = 1; let closed = false; let cleanup = () => {};
  try {
    const pdfjs = await loadPdfjs();
    loadingTask = pdfjs.getDocument({ url: await getUrl() }); doc = await loadingTask.promise;
  } catch (e) { status.textContent = friendlyError(e); status.setAttribute('role', 'alert'); status.classList.add('is-error'); return { close() {} }; }
  const N = doc.numPages;
  const first = await doc.getPage(1);
  const ratio = (() => { const v = first.getViewport({ scale: 1 }); return v.height / v.width; })();

  /* ---- controls ---- */
  const pageInput = el('input', { type: 'number', min: 1, max: N, value: 1, 'aria-label': 'Page number', class: 'reader-page', onChange: () => go(Number(pageInput.value)) });
  const btn = (label, text, fn, extra = {}) => el('button', { type: 'button', class: 'reader-btn', 'aria-label': label, title: label, onClick: fn, ...extra }, text);
  const modeBtn = (value, label) => el('button', { type: 'button', class: 'reader-btn reader-mode', 'data-mode': value, 'aria-pressed': String(mode === value), onClick: () => setMode(value) }, label);
  const searchInput = el('input', { type: 'search', class: 'reader-search', placeholder: 'Search in PDF', 'aria-label': 'Search in the PDF', onKeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); runSearch(searchInput.value, e.shiftKey ? -1 : 1); } } });
  const searchWrap = el('span', { class: 'reader-searchwrap' }, searchInput, btn('Previous match', '‹', () => runSearch(searchInput.value, -1), { class: 'reader-btn reader-btn--sm' }), btn('Next match', '›', () => runSearch(searchInput.value, 1), { class: 'reader-btn reader-btn--sm' }));
  const fsBtn = btn('Full screen', '⛶', () => toggleFull());
  const bar = el('div', { class: 'reader-bar' },
    el('div', { class: 'reader-group', role: 'group', 'aria-label': 'Reading mode' }, modeBtn('scroll', 'PDF viewer'), modeBtn('flip', 'Flipbook')),
    el('div', { class: 'reader-group' }, btn('Previous page', '←', () => go(page - (mode === 'flip' && spread() ? 2 : 1))), pageInput, el('span', { class: 'reader-count' }, `/ ${N}`), btn('Next page', '→', () => go(page + (mode === 'flip' && spread() ? 2 : 1)))),
    el('div', { class: 'reader-group' }, btn('Zoom out', '−', () => setZoom(zoom - 0.25)), el('span', { class: 'reader-zoom', 'aria-live': 'polite' }, '100%'), btn('Zoom in', '+', () => setZoom(zoom + 0.25))),
    searchWrap,
    el('div', { class: 'reader-group reader-group--end' }, getDownloadUrl ? btn('Download PDF', 'Download', async (e) => { e.target.disabled = true; try { location.href = await getDownloadUrl(); } catch (err) { note(friendlyError(err)); } e.target.disabled = false; }, { class: 'reader-btn reader-btn--text' }) : null, fsBtn, onClose ? btn('Close reader', 'Close', () => { close(); onClose(); }, { class: 'reader-btn reader-btn--text' }) : null));
  const stage = el('div', { class: 'reader-stage', tabindex: 0 });
  const note = (t) => { status.textContent = t; };
  status.textContent = ''; root.replaceChildren(bar, stage, status);
  const zoomLabel = bar.querySelector('.reader-zoom');
  const spread = () => mode === 'flip' && stage.clientWidth >= 760;

  /* ---- drawing one page ---- */
  const tasks = new WeakMap();
  async function draw(num, canvas, cssWidth) {
    tasks.get(canvas)?.cancel();
    try {
      const p = await doc.getPage(num);
      const base = p.getViewport({ scale: 1 });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = p.getViewport({ scale: (cssWidth / base.width) * dpr });
      canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
      canvas.style.width = '100%'; canvas.style.height = '100%';
      const task = p.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp });
      tasks.set(canvas, task); await task.promise; canvas.closest('.rp, .fp')?.classList.remove('is-loading');
    } catch (e) { if (e?.name !== 'RenderingCancelledException') note(`Page ${num} could not be drawn.`); }
  }
  const release = (canvas) => { tasks.get(canvas)?.cancel(); canvas.width = 0; canvas.height = 0; canvas.closest('.rp, .fp')?.classList.add('is-loading'); };

  /* ---- scrolling viewer ---- */
  function buildScroll() {
    const list = el('div', { class: 'rs-pages' });
    const width = () => Math.max(240, Math.min(stage.clientWidth - 24, 900)) * zoom;
    const items = Array.from({ length: N }, (_, i) => {
      const canvas = el('canvas', { 'aria-label': `Page ${i + 1} of ${N}`, role: 'img' });
      const box = el('div', { class: 'rp is-loading', 'data-page': i + 1 }, canvas, el('span', { class: 'rp-wait' }, 'Loading page…'));
      list.append(box); return { box, canvas };
    });
    const size = () => { const w = width(); items.forEach((it) => { it.box.style.width = `${w}px`; it.box.style.height = `${w * ratio}px`; }); };
    size(); stage.replaceChildren(list);
    const visible = new Set();
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        const i = Number(en.target.dataset.page) - 1;
        if (en.isIntersecting) { visible.add(i); draw(i + 1, items[i].canvas, width()); } else { visible.delete(i); release(items[i].canvas); }
      }
    }, { root: stage, rootMargin: '700px 0px' });
    items.forEach((it) => io.observe(it.box));
    let tick = 0;
    const onScroll = () => { if (tick) return; tick = requestAnimationFrame(() => { tick = 0; const mid = stage.scrollTop + stage.clientHeight / 3; let cur = 1; for (const it of items) { if (it.box.offsetTop <= mid) cur = Number(it.box.dataset.page); else break; } if (stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 2) cur = N; page = cur; pageInput.value = cur; }); };
    stage.addEventListener('scroll', onScroll, { passive: true });
    api = {
      go: (n, near) => { stage.scrollTo({ top: items[n - 1].box.offsetTop - 8, behavior: near && !reduced() ? 'smooth' : 'auto' }); },
      zoom: () => { size(); visible.forEach((i) => draw(i + 1, items[i].canvas, width())); },
      destroy: () => { io.disconnect(); stage.removeEventListener('scroll', onScroll); items.forEach((it) => tasks.get(it.canvas)?.cancel()); },
    };
    page = Math.min(page, N); setTimeout(() => api.go(page), 0);
  }

  /* ---- flipbook ---- */
  async function buildFlip() {
    note('Loading the flipbook…');
    const PageFlip = await loadFlip();
    if (closed) return;
    const host2 = el('div', { class: 'rf-host' });
    const holder = el('div', { class: 'rf-holder' }, host2); stage.replaceChildren(holder);
    const avail = Math.max(260, stage.clientWidth - 16);
    const two = avail >= 760;
    const pageW = Math.min(two ? avail / 2 : avail, ((stage.clientHeight || 640) - 24) / ratio * 1) * zoom;
    holder.style.width = `${Math.round(pageW * (two ? 2 : 1))}px`; holder.style.margin = '0 auto';
    const pages = Array.from({ length: N }, (_, i) => el('div', { class: 'fp is-loading', 'data-density': i === 0 || i === N - 1 ? 'hard' : 'soft' }, el('canvas', { 'aria-label': `Page ${i + 1} of ${N}`, role: 'img' }), el('span', { class: 'rp-wait' }, 'Loading page…')));
    pages.forEach((p) => host2.append(p));
    const flip = new PageFlip(host2, { width: Math.round(pageW), height: Math.round(pageW * ratio), size: 'stretch', minWidth: 200, maxWidth: 2400, minHeight: 280, maxHeight: 3400, showCover: true,
      usePortrait: true, mobileScrollSupport: false, maxShadowOpacity: 0.35, flippingTime: reduced() ? 1 : 750, startPage: Math.min(page - 1, N - 1) });
    flip.loadFromHTML(pages);
    const live = new Set();
    const ensure = (idx) => {
      const want = new Set(); for (let d = -2; d <= 3; d += 1) { const k = idx + d; if (k >= 0 && k < N) want.add(k); }
      live.forEach((k) => { if (!want.has(k)) { release(pages[k].querySelector('canvas')); live.delete(k); } });
      want.forEach((k) => { if (!live.has(k)) { live.add(k); draw(k + 1, pages[k].querySelector('canvas'), Math.max(500, pageW * 1.4)); } });
    };
    flip.on('flip', (e) => { page = e.data + 1; pageInput.value = page; ensure(e.data); });
    ensure(Math.min(page - 1, N - 1)); note('');
    api = {
      go: (n) => { flip.turnToPage(Math.max(0, Math.min(N - 1, n - 1))); },
      next: () => flip.flipNext(), prev: () => flip.flipPrev(),
      zoom: () => build(),
      destroy: () => { live.forEach((k) => tasks.get(pages[k].querySelector('canvas'))?.cancel()); try { flip.destroy(); } catch { /* already gone */ } },
    };
  }

  /* ---- shared actions ---- */
  let api = null; let building = Promise.resolve();
  function build() {
    building = building.then(async () => {
      if (closed) return;
      api?.destroy(); api = null;
      zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
      searchWrap.hidden = mode === 'flip';
      bar.querySelectorAll('.reader-mode').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
      try { if (mode === 'flip') await buildFlip(); else buildScroll(); } catch (e) { note(friendlyError(e)); }
    });
    return building;
  }
  function go(n) { if (!Number.isFinite(n)) return; n = Math.max(1, Math.min(N, Math.round(n))); const near = Math.abs(n - page) <= 1; page = n; pageInput.value = n; api?.go(n, near); }
  function setMode(m) { if (m === mode) return; mode = m; store.set('cps-reader-mode', m); build(); }
  function setZoom(z) { zoom = Math.max(0.5, Math.min(3, Math.round(z * 4) / 4)); zoomLabel.textContent = `${Math.round(zoom * 100)}%`; api?.zoom(); }
  function toggleFull() { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen?.().catch(() => note('Full screen is not available in this browser.')); }
  const onFull = () => { const on = document.fullscreenElement === root; root.classList.toggle('is-full', on); fsBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen'); if (mode === 'flip') setTimeout(build, 150); else setTimeout(() => api?.zoom(), 150); };
  document.addEventListener('fullscreenchange', onFull);
  const onKey = (e) => {
    if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || (mode === 'flip' && e.key === ' ')) { e.preventDefault(); mode === 'flip' ? api?.next() : go(page + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); mode === 'flip' ? api?.prev() : go(page - 1); }
    else if (e.key === 'Home') { e.preventDefault(); go(1); } else if (e.key === 'End') { e.preventDefault(); go(N); }
    else if (e.key === '+' || e.key === '=') setZoom(zoom + 0.25); else if (e.key === '-') setZoom(zoom - 0.25);
    else if (e.key.toLowerCase() === 'f') toggleFull();
  };
  root.addEventListener('keydown', onKey);
  let rt = 0; const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { if (!closed) (mode === 'flip' ? build() : api?.zoom()); }, 250); };
  window.addEventListener('resize', onResize);

  /* ---- search (scrolling viewer): finds the pages that contain the words ---- */
  const texts = new Map(); let hits = []; let hitAt = -1; let lastTerm = ''; let searching = 0;
  async function pageText(n) { if (!texts.has(n)) { const c = await (await doc.getPage(n)).getTextContent(); texts.set(n, c.items.map((i) => i.str).join(' ').toLowerCase()); } return texts.get(n); }
  async function runSearch(term, dir) {
    term = term.trim().toLowerCase(); if (!term) return;
    if (term === lastTerm && hits.length) { hitAt = (hitAt + dir + hits.length) % hits.length; go(hits[hitAt]); note(`Match ${hitAt + 1} of ${hits.length} pages · page ${hits[hitAt]}`); return; }
    lastTerm = term; hits = []; const mine = ++searching; let anyText = false;
    for (let n = 1; n <= N; n += 1) {
      if (mine !== searching || closed) return;
      note(`Searching… page ${n} of ${N}`);
      const t = await pageText(n); if (t.trim()) anyText = true;
      if (t.includes(term)) { hits.push(n); if (hits.length === 1) { hitAt = 0; go(n); } }
      if (n % 5 === 0) await new Promise((r) => setTimeout(r));
    }
    if (hits.length) note(`Found on ${hits.length} ${hits.length === 1 ? 'page' : 'pages'}. Press Enter for the next match.`);
    else note(anyText ? `No pages contain “${term}”.` : 'This PDF has no searchable text (it may be scanned images), so search cannot find words in it.');
  }

  function close() {
    if (closed) return; closed = true; searching += 1;
    api?.destroy(); document.removeEventListener('fullscreenchange', onFull); window.removeEventListener('resize', onResize); root.removeEventListener('keydown', onKey);
    if (document.fullscreenElement === root) document.exitFullscreen?.();
    loadingTask.destroy(); host.replaceChildren(); cleanup();
  }
  await build();
  stage.focus({ preventScroll: true });
  return { close, get mode() { return mode; }, get page() { return page; }, get pages() { return N; } };
}
