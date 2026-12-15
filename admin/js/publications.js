/* Digital Publications: list, editor and PDF upload. Table and bucket come from supabase/publications.sql. */
import { db, state, h, button, confirmDialog, toast, busy, run, loading, empty, failure, pageHead, pill, select, labelled, formatDate, modal, replaceUrl, can } from './ui.js';
import { imageField, formatSize } from './media.js';
import { slugify } from './model.js';
import { confirmPublish } from './history.js';

export const BUCKET = 'cps-publications';
/* The project plan sets the real ceiling; this only stops obvious mistakes. */
export const MAX_PDF = 500 * 1024 * 1024;
const TYPES = [['journal', 'Journal'], ['journal_issue', 'Journal issue'], ['research_paper', 'Research paper'], ['article', 'Article'], ['other', 'Other']];
const typeLabel = (v) => TYPES.find((t) => t[0] === v)?.[1] || v;
const STATUSES = [['draft', 'Draft'], ['published', 'Published'], ['archived', 'Archived']];
const ACCESS = [['public', 'Public'], ['restricted', 'Restricted (approved readers only)']];
const list = (text) => String(text || '').split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
const joined = (arr) => (arr || []).join(', ');

export const blank = () => ({
  id: crypto.randomUUID(), title: '', slug: '', subtitle: '', authors: [], editors: [], abstract: '', pub_type: 'article', pub_year: new Date().getFullYear(),
  volume: '', issue: '', doi: '', keywords: [], category: '', cover_path: null, pdf_path: null, pdf_size: null, pdf_sha256: null,
  status: 'draft', access: 'public', allow_download: false, published_at: null,
});

/** Problems that stop a save. A draft only needs a title; publishing also needs a PDF. */
export function validatePublication(p) {
  const out = [];
  if (!p.title.trim()) out.push('Title is required.');
  if (!slugify(p.slug)) out.push('URL slug is required.');
  if (p.pub_year !== null && p.pub_year !== '' && !(Number.isInteger(Number(p.pub_year)) && p.pub_year >= 1800 && p.pub_year <= 2200)) out.push('Year must be between 1800 and 2200.');
  if (p.doi && /\s/.test(p.doi)) out.push('The DOI must not contain spaces.');
  if (p.status === 'published' && !p.pdf_path) out.push('Upload the PDF before publishing.');
  return out;
}

/** Checks a chosen file before anything is sent. Returns an error message, or '' if fine. */
export async function checkPdf(file) {
  if (!file) return 'Choose a PDF file.';
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return 'Only PDF files can be uploaded here.';
  if (file.size === 0) return 'That file is empty.';
  if (file.size > MAX_PDF) return `That file is ${formatSize(file.size)}. The limit here is ${formatSize(MAX_PDF)}.`;
  const head = new TextDecoder().decode(await file.slice(0, 1024).arrayBuffer());
  return head.includes('%PDF-') ? '' : 'That file does not look like a real PDF.';
}

export async function sha256(file) {
  const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Upload with real progress, cancel and retry. The standard supabase-js call reports no progress. */
export function uploadPdf(file, path, { onProgress } = {}) {
  const xhr = new XMLHttpRequest();
  const done = (async () => {
    const { data } = await db.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) throw new Error('Your session has expired. Sign in again.');
    await new Promise((resolve, reject) => {
      const encoded = path.split('/').map(encodeURIComponent).join('/');
      xhr.open('POST', `${db.supabaseUrl}/storage/v1/object/${BUCKET}/${encoded}`);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('apikey', db.supabaseKey);
      xhr.setRequestHeader('Content-Type', 'application/pdf');
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let msg = ''; try { msg = JSON.parse(xhr.responseText).message; } catch { /* plain text */ }
        reject(new Error(xhr.status === 403 || /row-level security/i.test(msg) ? 'Your role does not allow uploading PDFs.' : msg || `Upload failed (${xhr.status}).`));
      };
      xhr.onerror = () => reject(new Error('The connection dropped. Check your internet and retry.'));
      xhr.onabort = () => reject(Object.assign(new Error('Upload cancelled.'), { cancelled: true }));
      xhr.send(file);
    });
  })();
  return { done, cancel: () => xhr.abort() };
}

async function signedUrl(path, seconds = 300) {
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, seconds);
  if (error) throw error;
  return data.signedUrl;
}

/* ---------------- list ---------------- */
export async function publicationsPage(root, action, id) {
  root.replaceChildren(loading());
  const fetchRows = () => run(db.from('publications').select('*').order('updated_at', { ascending: false }).limit(2000));
  let rows = await fetchRows();
  if (action) return editor(root, action === 'new' ? null : rows.find((r) => r.id === id), rows);

  const f = { q: '', type: '', year: '', access: '', status: '', sort: 'updated' };
  const host = h('div');
  const reload = async () => { rows = await fetchRows(); draw(); };
  const setStatus = (btn, r, status, msg) => busy(btn, async () => {
    if (status === 'published' && !r.pdf_path) throw new Error('Upload the PDF before publishing.');
    const hit = await run(db.from('publications').update({ status }).eq('id', r.id).select('id'));
    if (!hit?.length) throw new Error('Nothing changed. Your role may not allow this.');
    toast(msg); await reload();
  });
  const remove = (btn, r) => busy(btn, async () => {
    if (!await confirmDialog('Delete permanently?', `"${r.title}" and its PDF will be deleted. This cannot be undone.`)) return;
    const hit = await run(db.from('publications').delete().eq('id', r.id).select('id'));
    if (!hit?.length) throw new Error('Nothing was deleted. Check your permissions.');
    if (r.pdf_path) await db.storage.from(BUCKET).remove([r.pdf_path]);
    toast('Deleted.'); await reload();
  });
  const actions = (r) => h('div', { class: 'row-actions' },
    h('a', { class: 'btn-a btn-a--secondary', href: `#/publications/edit/${r.id}`, 'aria-label': `Edit ${r.title}` }, 'Edit'),
    h('details', { class: 'menu' }, h('summary', { class: 'btn-a btn-a--secondary', 'aria-label': `More actions for ${r.title}` }, 'More'), h('div', {},
      !can('content.publish') ? null : r.status === 'published' ? button('Unpublish (move to draft)', (e) => setStatus(e.target, r, 'draft', 'Moved to draft.')) : button('Publish', (e) => setStatus(e.target, r, 'published', 'Published.')),
      can('content.publish') && r.status !== 'archived' ? button('Archive', (e) => setStatus(e.target, r, 'archived', 'Archived.')) : null,
      can('content.delete') ? button('Delete', (e) => remove(e.target, r), 'danger') : null)));

  const sorters = { updated: (a, b) => String(b.updated_at).localeCompare(String(a.updated_at)), newest: (a, b) => (b.pub_year || 0) - (a.pub_year || 0), oldest: (a, b) => (a.pub_year || 9999) - (b.pub_year || 9999), title: (a, b) => a.title.localeCompare(b.title) };
  const shown = () => rows.filter((r) => (!f.type || r.pub_type === f.type) && (!f.year || String(r.pub_year) === f.year) && (!f.access || r.access === f.access) && (!f.status || r.status === f.status)
    && (!f.q || (r.search_text || r.title.toLowerCase()).includes(f.q.toLowerCase()))).sort(sorters[f.sort]);
  function draw() {
    const items = shown();
    host.replaceChildren(items.length ? h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['Cover', 'Title', 'Type', 'Author / editor', 'Year', 'Access', 'Status', 'Updated'].map((t) => h('th', {}, t)), h('th', {}, h('span', { class: 'sr-only' }, 'Actions')))),
      h('tbody', {}, items.map((r) => h('tr', {},
        h('td', { 'data-label': 'Cover' }, r.cover_path ? h('img', { class: 'thumb', src: /^(https?:)?\//.test(r.cover_path) ? r.cover_path : `/${r.cover_path}`, alt: '', width: 40, height: 52, loading: 'lazy' }) : h('span', { class: 'muted' }, '—')),
        h('td', { 'data-label': 'Title' }, h('a', { href: `#/publications/edit/${r.id}` }, h('strong', {}, r.title)), r.subtitle ? h('div', { class: 'muted' }, r.subtitle) : null),
        h('td', { 'data-label': 'Type' }, typeLabel(r.pub_type)),
        h('td', { 'data-label': 'Author / editor' }, joined(r.authors) || joined(r.editors) || '—'),
        h('td', { 'data-label': 'Year' }, r.pub_year ?? '—'),
        h('td', { 'data-label': 'Access' }, r.access === 'restricted' ? 'Restricted' : 'Public'),
        h('td', { 'data-label': 'Status' }, pill(r.status), r.status !== 'draft' && !r.pdf_path ? h('div', { class: 'muted' }, 'No PDF') : null),
        h('td', { 'data-label': 'Updated' }, formatDate(r.updated_at)),
        h('td', {}, actions(r))))))
      : empty(rows.length ? 'Nothing matches these filters' : 'No publications yet', rows.length ? 'Try clearing a filter.' : 'Add a journal issue or research paper to get started.',
        rows.length ? null : h('a', { class: 'btn-a btn-a--primary', href: '#/publications/new' }, 'Add publication')));
  }
  const years = [...new Set(rows.map((r) => r.pub_year).filter(Boolean))].sort((a, b) => b - a);
  const bar = h('div', { class: 'toolbar' },
    h('input', { type: 'search', placeholder: 'Search title, author, keyword or DOI', 'aria-label': 'Search publications', onInput: (e) => { f.q = e.target.value; draw(); } }),
    select([['', 'All types'], ...TYPES], '', (v) => { f.type = v; draw(); }, { 'aria-label': 'Filter by type' }),
    select([['', 'All years'], ...years.map((y) => [String(y), String(y)])], '', (v) => { f.year = v; draw(); }, { 'aria-label': 'Filter by year' }),
    select([['', 'Any access'], ['public', 'Public'], ['restricted', 'Restricted']], '', (v) => { f.access = v; draw(); }, { 'aria-label': 'Filter by access' }),
    select([['', 'Any status'], ...STATUSES], '', (v) => { f.status = v; draw(); }, { 'aria-label': 'Filter by status' }),
    select([['updated', 'Recently updated'], ['newest', 'Newest year'], ['oldest', 'Oldest year'], ['title', 'Title A–Z']], 'updated', (v) => { f.sort = v; draw(); }, { 'aria-label': 'Sort' }));
  draw();
  root.replaceChildren(pageHead('Digital Publications', 'Journal issues and research papers that readers can open online.', h('a', { class: 'btn-a btn-a--primary', href: '#/publications/new' }, 'Add publication')), bar, host);
}

/* ---------------- editor ---------------- */
function editor(root, existing, allRows) {
  const isNew = !existing;
  const p = existing ? { ...existing } : blank();
  const live = existing && existing.status === 'published' ? { ...existing } : null;
  let slugTouched = Boolean(existing);
  let pendingOldPdf = null;
  const dirty = () => { state.dirty = true; };
  const text = (key, label, extra = {}, hint) => labelled(label, h('input', { type: 'text', value: p[key] ?? '', maxlength: 300, ...extra, onInput: (e) => { p[key] = e.target.value; dirty(); extra.after?.(); } }), hint);
  const slugInput = h('input', { type: 'text', value: p.slug, maxlength: 200, onInput: (e) => { slugTouched = true; p.slug = e.target.value; dirty(); } });
  const titleInput = h('input', { type: 'text', value: p.title, maxlength: 300, onInput: (e) => { p.title = e.target.value; if (!slugTouched) { p.slug = slugify(p.title); slugInput.value = p.slug; } dirty(); } });
  const listField = (key, label, hint) => labelled(label, h('input', { type: 'text', value: joined(p[key]), onInput: (e) => { p[key] = list(e.target.value); dirty(); } }), hint);

  /* PDF upload area */
  const pdfBox = h('div', { class: 'pdf-upload' });
  let job = null;
  function drawPdf(msg = {}) {
    const input = h('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true, onChange: (e) => start(e.target.files[0]) });
    const zone = h('div', { class: 'dropzone', tabindex: 0, role: 'button', 'aria-label': 'Choose or drop a PDF file',
      onClick: () => input.click(), onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } },
      onDragover: (e) => { e.preventDefault(); zone.classList.add('is-over'); }, onDragleave: () => zone.classList.remove('is-over'),
      onDrop: (e) => { e.preventDefault(); zone.classList.remove('is-over'); start(e.dataTransfer.files[0]); } },
      h('strong', {}, p.pdf_path ? 'Replace the PDF' : 'Drop a PDF here'), h('span', {}, 'or click to choose a file'));
    const current = p.pdf_path ? h('p', { class: 'muted' }, `Current file: ${p.pdf_path.split('/').pop()} · ${formatSize(p.pdf_size)}`) : null;
    const progress = msg.progress != null ? h('div', {}, h('progress', { max: 100, value: Math.round(msg.progress * 100), 'aria-label': 'Upload progress' }), h('span', {}, ` ${Math.round(msg.progress * 100)}%`)) : null;
    pdfBox.replaceChildren(input, zone, current,
      msg.file ? h('p', {}, `${msg.file.name} · ${formatSize(msg.file.size)}`) : null, progress,
      msg.error ? h('p', { class: 'field-error', role: 'alert' }, msg.error) : null,
      msg.ok ? h('p', { role: 'status' }, msg.ok) : null,
      h('div', { class: 'row' },
        job ? button('Cancel upload', () => job.cancel()) : null,
        msg.retry ? button('Retry upload', msg.retry, 'primary') : null,
        p.pdf_path ? button('Preview PDF', previewPdf) : null));
  }
  async function start(file) {
    const bad = await checkPdf(file);
    if (bad) { drawPdf({ error: bad }); return; }
    const hash = await sha256(file);
    const dup = (allRows || []).find((r) => r.pdf_sha256 === hash && r.id !== p.id);
    if (dup && !await confirmDialog('This PDF was already uploaded', `"${dup.title}" uses an identical file. Upload it again anyway?`, 'Upload anyway', 'primary')) { drawPdf({}); return; }
    send(file, hash);
  }
  function send(file, hash) {
    const path = `${p.id}/${Date.now()}.pdf`;
    drawPdf({ file, progress: 0 });
    job = uploadPdf(file, path, { onProgress: (x) => drawPdf({ file, progress: x }) });
    job.done.then(() => {
      job = null;
      if (p.pdf_path && existing?.pdf_path === p.pdf_path) pendingOldPdf = p.pdf_path;
      Object.assign(p, { pdf_path: path, pdf_size: file.size, pdf_sha256: hash }); dirty();
      drawPdf({ file, ok: 'Uploaded. Save to attach it to this publication.' });
    }).catch((e) => { job = null; drawPdf({ file, error: e.message, retry: () => send(file, hash) }); });
  }
  async function previewPdf() {
    try {
      const url = await signedUrl(p.pdf_path);
      modal({ title: 'PDF preview', wide: true, body: h('iframe', { src: url, title: 'PDF preview', class: 'pdf-frame', style: 'width:100%;height:70vh;border:0' }) });
    } catch (e) { toast(e.message, 'error'); }
  }
  drawPdf();

  const statusSel = select(STATUSES.filter(([v]) => can('content.publish') || v === 'draft'), p.status, (v) => { p.status = v; dirty(); });
  const cover = imageField('Cover image', p.cover_path, {}, (src) => { p.cover_path = src || null; dirty(); }, 'Shown in the archive. Portrait, about 3:4.', { adjust: false, shape: 'portrait' });

  const toRow = () => ({ title: p.title.trim(), slug: slugify(p.slug), subtitle: p.subtitle.trim(), authors: p.authors, editors: p.editors, abstract: p.abstract, pub_type: p.pub_type,
    pub_year: p.pub_year === '' || p.pub_year == null ? null : Number(p.pub_year), volume: p.volume.trim(), issue: p.issue.trim(), doi: p.doi.trim(), keywords: p.keywords, category: p.category.trim(),
    cover_path: p.cover_path, pdf_path: p.pdf_path, pdf_size: p.pdf_size, pdf_sha256: p.pdf_sha256, status: p.status, access: p.access, allow_download: p.allow_download, published_at: p.published_at || null });

  async function save(btn) {
    if (job) { toast('Wait for the upload to finish, or cancel it.', 'error'); return undefined; }
    const issues = validatePublication(p);
    if (issues.length) { toast(issues.join(' '), 'error'); return undefined; }
    if (p.status === 'published' && !await confirmPublish({ before: live && liveRow(live), after: toRow(), first: !live })) return undefined;
    return busy(btn, async () => {
      const row = toRow();
      if (isNew) await run(db.from('publications').insert({ id: p.id, ...row }));
      else { const hit = await run(db.from('publications').update(row).eq('id', p.id).select('id')); if (!hit?.length) throw new Error('Nothing was saved. Your role may not allow this.'); }
      if (pendingOldPdf && pendingOldPdf !== p.pdf_path) { await db.storage.from(BUCKET).remove([pendingOldPdf]); pendingOldPdf = null; }
      state.dirty = false; toast('Saved.');
      if (isNew) { location.hash = `#/publications/edit/${p.id}`; } else replaceUrl(`#/publications/edit/${p.id}`);
    });
  }
  const liveRow = (r) => ({ title: r.title, slug: r.slug, subtitle: r.subtitle, authors: r.authors, editors: r.editors, abstract: r.abstract, pub_type: r.pub_type, pub_year: r.pub_year, volume: r.volume, issue: r.issue,
    doi: r.doi, keywords: r.keywords, category: r.category, cover_path: r.cover_path, pdf_path: r.pdf_path, pdf_size: r.pdf_size, pdf_sha256: r.pdf_sha256, status: r.status, access: r.access, allow_download: r.allow_download, published_at: r.published_at });
  const preview = () => modal({ title: 'Preview', body: h('article', { class: 'pub-preview' },
    p.cover_path ? h('img', { src: /^(https?:)?\//.test(p.cover_path) ? p.cover_path : `/${p.cover_path}`, alt: '', style: 'max-width:160px;float:right;margin-left:1rem' }) : null,
    h('h3', {}, p.title || 'Untitled'), p.subtitle ? h('p', {}, p.subtitle) : null,
    h('p', { class: 'muted' }, [typeLabel(p.pub_type), p.pub_year, p.volume && `Vol. ${p.volume}`, p.issue && `No. ${p.issue}`].filter(Boolean).join(' · ')),
    h('p', {}, joined(p.authors)), h('p', {}, p.abstract || 'No abstract yet.'),
    h('p', { class: 'muted' }, `${p.access === 'restricted' ? 'Restricted: approved readers only' : 'Public'} · ${p.allow_download ? 'Download allowed' : 'Read online only'}`),
    p.pdf_path ? button('Open the PDF', previewPdf) : h('p', { class: 'muted' }, 'No PDF uploaded yet.')) });

  const toggle = h('input', { type: 'checkbox', checked: p.allow_download, onChange: (e) => { p.allow_download = e.target.checked; dirty(); } });
  const form = h('form', { class: 'editor card', onSubmit: (e) => e.preventDefault() },
    labelled('Title *', titleInput), labelled('URL slug *', slugInput, 'Used in the web address.'), text('subtitle', 'Subtitle'),
    listField('authors', 'Author(s)', 'Separate names with commas.'), listField('editors', 'Editor(s)', 'Optional.'),
    labelled('Abstract or description', h('textarea', { rows: 6, onInput: (e) => { p.abstract = e.target.value; dirty(); } }, p.abstract)),
    h('div', { class: 'toolbar' },
      labelled('Type', select(TYPES, p.pub_type, (v) => { p.pub_type = v; dirty(); })),
      labelled('Year', h('input', { type: 'number', min: 1800, max: 2200, value: p.pub_year ?? '', onInput: (e) => { p.pub_year = e.target.value; dirty(); } })),
      text('volume', 'Volume', { maxlength: 40 }), text('issue', 'Issue number', { maxlength: 40 })),
    text('doi', 'DOI or permanent identifier', {}, 'Optional.'), listField('keywords', 'Keywords', 'Separate with commas.'), text('category', 'Category'),
    labelled('Publication date', h('input', { type: 'date', value: p.published_at || '', onInput: (e) => { p.published_at = e.target.value || null; dirty(); } }), 'Leave empty to use the day it is published.'),
    cover,
    h('fieldset', {}, h('legend', {}, 'PDF file'), pdfBox),
    h('fieldset', {}, h('legend', {}, 'Who can read it'),
      labelled('Access', select(ACCESS, p.access, (v) => { p.access = v; dirty(); }), 'Restricted items need a signed-in, approved reader and are never listed publicly.'),
      h('label', { class: 'check' }, toggle, ' Allow readers to download the PDF'),
      labelled('Status', statusSel, can('content.publish') ? null : 'Your role can save drafts. An editor publishes.')));
  root.replaceChildren(pageHead(isNew ? 'Add publication' : 'Edit publication', null, h('a', { class: 'btn-a btn-a--secondary', href: '#/publications' }, 'Back to list')), form,
    h('div', { class: 'action-bar' }, h('div', {}, existing ? `Last updated ${formatDate(existing.updated_at)}` : 'New publication'),
      h('div', { class: 'row' }, button('Preview', preview), button('Save', (e) => save(e.target), 'primary', { 'data-shortcut': 'save', title: 'Save (Ctrl+S)' }))));
}
