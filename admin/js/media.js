/* Media library, asset picker, and the image editor used by every image field. */
import { db, state, h, button, modal, confirmDialog, toast, busy, run, loading, empty, failure, pageHead, select, labelled, can } from './ui.js';
import { findUsage, clone } from './model.js';

export const BUCKET = 'cps-post-images';
const MB = 1024 * 1024;
export const TYPES = {
  'image/jpeg': ['image', 'jpg', 8], 'image/png': ['image', 'png', 8], 'image/webp': ['image', 'webp', 8], 'image/gif': ['image', 'gif', 8],
  'application/pdf': ['document', 'pdf', 25], 'video/mp4': ['video', 'mp4', 50], 'video/webm': ['video', 'webm', 50],
};
export const kindOf = (mime) => TYPES[mime]?.[0] || 'document';
const ACCEPT = (kind) => Object.keys(TYPES).filter((t) => !kind || kindOf(t) === kind).join(',');
export const formatSize = (n) => (!n ? '—' : n >= MB ? `${(n / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function dimensions(blob) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { resolve([img.naturalWidth, img.naturalHeight]); URL.revokeObjectURL(url); };
    img.onerror = () => { resolve([null, null]); URL.revokeObjectURL(url); };
    img.src = url;
  });
}

/* Photos wider or taller than this are saved smaller, so visitors do not download more than any screen shows. */
export const MAX_SIDE = 2560;
const SHRINKABLE = ['image/jpeg', 'image/png', 'image/webp'];
export const fitWithin = (width, height, max = MAX_SIDE) => {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};
/* Redrawing would keep only the first frame of a moving image. */
async function isAnimated(file) {
  if (file.type === 'image/jpeg') return false;
  const head = new TextDecoder('latin1').decode(await file.slice(0, 65536).arrayBuffer());
  return head.includes(file.type === 'image/png' ? 'acTL' : 'ANIM');
}
async function shrink(file, width, height) {
  if (!SHRINKABLE.includes(file.type) || Math.max(width, height) <= MAX_SIDE || await isAnimated(file)) return null;
  const size = fitWithin(width, height);
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const canvas = h('canvas', size);
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();
    const blob = await new Promise((done) => canvas.toBlob(done, file.type, 0.86));
    // Keep the original if the browser cannot write this format or the copy is no smaller.
    if (!blob || blob.type !== file.type || blob.size >= file.size) return null;
    return { file: new File([blob], file.name, { type: blob.type }), ...size };
  } catch { return null; }
}

export async function upload(file, folder = 'general') {
  const type = TYPES[file.type];
  if (!type) throw new Error(`${file.name}: use JPG, PNG, WebP, GIF, PDF, MP4 or WebM.`);
  if (file.size > type[2] * MB) throw new Error(`${file.name}: the limit for this file type is ${type[2]} MB.`);
  const [width, height] = type[0] === 'image' ? await dimensions(file) : [null, null];
  if (type[0] === 'image' && !width) throw new Error(`${file.name} is not a readable image.`);
  const smaller = type[0] === 'image' ? await shrink(file, width, height) : null;
  const body = smaller?.file || file;
  const path = `${state.user.id}/${crypto.randomUUID()}.${type[1]}`;
  await run(db.storage.from(BUCKET).upload(path, body, { upsert: false, contentType: file.type }));
  const url = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const record = { path, url, name: file.name, mime_type: file.type, size_bytes: body.size, width: smaller?.width ?? width, height: smaller?.height ?? height, folder: folder.trim() || 'general', created_by: state.user.id };
  if (state.setup.media) {
    const { error } = await db.from('media_assets').insert(record);
    if (error) { await db.storage.from(BUCKET).remove([path]); throw error; }
  }
  if (smaller) toast(`${file.name} was resized to ${smaller.width} × ${smaller.height} px so pages load faster.`);
  return record;
}

/** Register files that were uploaded before the library existed. */
async function importExisting() {
  const known = new Set((await run(db.from('media_assets').select('path'))).map((r) => r.path));
  const found = [];
  async function walk(prefix, depth) {
    for (let offset = 0; ; offset += 100) {
      const rows = await run(db.storage.from(BUCKET).list(prefix, { limit: 100, offset }));
      for (const row of rows) {
        const path = prefix ? `${prefix}/${row.name}` : row.name;
        if (!row.id) { if (depth < 4) await walk(path, depth + 1); } else if (!known.has(path) && !row.name.startsWith('.')) found.push({ path, row });
      }
      if (rows.length < 100) break;
    }
  }
  await walk('', 0);
  for (const { path, row } of found) {
    const url = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    await run(db.from('media_assets').insert({ path, url, name: row.name, mime_type: row.metadata?.mimetype || '', size_bytes: row.metadata?.size || 0, folder: 'imported', created_by: state.user.id }));
  }
  return found.length;
}

/* Everything that can reference a file. Any read error aborts, so a file is
   never reported unused just because a lookup failed. */
export async function usageSources() {
  const sources = [];
  for (const [table, label] of [['site_content', 'Published'], ['content_drafts', 'Draft']]) {
    if (table === 'content_drafts' && !state.setup.drafts) continue;
    for (const r of await run(db.from(table).select('content_key,content'))) sources.push({ label: `${label}: ${r.content_key}`, value: r.content });
  }
  for (const [table, label] of [['posts', 'Bulletin'], ['events', 'Event']]) {
    const rows = await run(db.from(table).select('*').limit(1000));
    // Supabase caps a response at 1000 rows; never delete on a partial check.
    if (rows.length >= 1000) throw new Error('There is too much content to check safely, so nothing was deleted.');
    for (const r of rows) sources.push({ label: `${label}: ${r.title}`, value: r });
  }
  return sources;
}

async function removeAsset(asset) {
  const sources = await usageSources();
  // Also look for the stored path: it is what gets deleted, whatever the record's URL says.
  const used = [...new Set([asset.url, `/${BUCKET}/${asset.path}`, `/${BUCKET}/${encodeURI(asset.path)}`].flatMap((ref) => findUsage(ref, sources)))];
  if (used.length) {
    modal({ title: 'This file is in use', body: [h('p', {}, 'Replace or remove it in these places before deleting it:'), h('ul', {}, used.map((u) => h('li', {}, u)))] });
    return false;
  }
  if (!await confirmDialog('Delete file?', `"${asset.name}" is not used by current content or drafts. It will be permanently deleted. Older versions in revision history may still point to it. Links to it from outside this CMS will stop working.`)) return false;
  const removed = await run(db.storage.from(BUCKET).remove([asset.path]));
  if (!removed?.length) throw new Error('Storage did not delete the file. Check the bucket delete policy.');
  await run(db.from('media_assets').delete().eq('id', asset.id));
  toast('File deleted.');
  return true;
}

const preview = (a) => (kindOf(a.mime_type) === 'image' ? h('img', { src: a.url, alt: a.alt || '', loading: 'lazy' })
  : kindOf(a.mime_type) === 'video' ? h('video', { src: a.url, preload: 'metadata', muted: true }) : h('span', { class: 'file-badge' }, 'PDF'));

/** Library grid used by both the page and the picker. */
function library({ kind = '', onPick }) {
  let assets = [];
  const filters = { q: '', kind, folder: '' };
  const grid = h('div', { class: 'asset-grid' });
  const folderHost = h('div');
  const folderInput = h('input', { value: 'general', maxlength: 60 });

  const draw = () => {
    const shown = assets.filter((a) => (!filters.kind || kindOf(a.mime_type) === filters.kind) && (!filters.folder || a.folder === filters.folder)
      && `${a.name} ${a.alt} ${a.folder}`.toLowerCase().includes(filters.q.toLowerCase()));
    grid.replaceChildren(...shown.map((a) => h('button', { type: 'button', class: 'asset', onClick: () => (onPick ? onPick(a) : details(a)) },
      h('span', { class: 'asset-thumb' }, preview(a)), h('span', { class: 'asset-name' }, a.name),
      h('small', {}, [a.width ? `${a.width}×${a.height}` : null, formatSize(a.size_bytes), a.folder].filter(Boolean).join(' · ')))));
    if (!shown.length) grid.replaceChildren(empty(assets.length ? 'No matching files' : 'No files yet', assets.length ? 'Try a different search or filter.' : 'Upload a file to start your library.'));
  };

  const reload = async () => {
    grid.replaceChildren(loading());
    try {
      assets = await run(db.from('media_assets').select('*').order('created_at', { ascending: false }));
      const folders = [...new Set(assets.map((a) => a.folder))].sort();
      if (!folders.includes(filters.folder)) filters.folder = '';
      folderHost.replaceChildren(labelled('Category', select([['', 'All categories'], ...folders.map((f) => [f, f])], filters.folder, (v) => { filters.folder = v; draw(); })));
      draw();
    } catch (e) { grid.replaceChildren(failure(e, reload)); }
  };

  function details(asset) {
    const name = h('input', { value: asset.name }); const alt = h('input', { value: asset.alt }); const folder = h('input', { value: asset.folder });
    const m = modal({
      title: 'File details', wide: true,
      body: h('div', { class: 'asset-detail' }, h('div', { class: 'asset-detail-preview' }, preview(asset)), h('div', {},
        labelled('File name', name), labelled('Default alt text', alt, 'Filled in when this image is chosen.'), labelled('Category', folder),
        h('p', {}, `Dimensions: ${asset.width ? `${asset.width} × ${asset.height} px` : 'not recorded'} · Size: ${formatSize(asset.size_bytes)}`),
        h('p', {}, h('a', { href: asset.url, target: '_blank', rel: 'noopener' }, 'Open original file')))),
      actions: [
        kindOf(asset.mime_type) === 'image' ? button('Crop / resize', (e) => busy(e.target, async () => {
          const created = await cropDialog(asset.url, asset.name);
          if (created) { toast('Edited image saved as a new file. The original is unchanged.'); m.close(); await reload(); }
        })) : null,
        !can('media.delete') ? null : button('Delete', (e) => busy(e.target, async () => { if (await removeAsset(asset)) { m.close(); await reload(); } }), 'danger'),
        button('Save details', (e) => busy(e.target, async () => {
          await run(db.from('media_assets').update({ name: name.value.trim() || asset.name, alt: alt.value.trim(), folder: folder.value.trim() || 'general' }).eq('id', asset.id));
          toast('File details saved.'); m.close(); await reload();
        }), 'primary')],
    });
  }

  const picker = h('input', { type: 'file', multiple: true, accept: ACCEPT(kind), hidden: true });
  const uploadBtn = button('Upload files', () => picker.click(), 'primary');
  const sizeNote = h('p', { class: 'muted' }, `JPG, PNG and WebP images larger than ${MAX_SIDE} px are saved at ${MAX_SIDE} px. Keep your own copy of the original.`);
  picker.addEventListener('change', () => busy(uploadBtn, async () => {
    let done = 0;
    try { for (const file of picker.files) { await upload(file, folderInput.value); done += 1; } }
    finally { picker.value = ''; if (done) toast(`${done} file${done > 1 ? 's' : ''} uploaded.`); await reload(); }
  }));

  const el = h('div', {},
    h('div', { class: 'toolbar' },
      labelled('Search', h('input', { type: 'search', placeholder: 'Name, alt text or category', onInput: (e) => { filters.q = e.target.value; draw(); } })),
      kind ? null : labelled('Type', select([['', 'All types'], ['image', 'Images'], ['video', 'Videos'], ['document', 'Documents']], '', (v) => { filters.kind = v; draw(); })),
      folderHost),
    h('div', { class: 'toolbar toolbar--upload' }, labelled('Upload into category', folderInput), uploadBtn, picker,
      onPick ? null : button('Import earlier uploads', (e) => busy(e.target, async () => { const n = await importExisting(); toast(n ? `Imported ${n} files.` : 'Nothing new to import.'); await reload(); }))),
    sizeNote, grid);
  reload();
  return el;
}

export const needsSetup = () => empty('One-time database setup needed', 'Run supabase/cms-upgrade.sql in the Supabase SQL Editor, then reload this page.');

export function mediaPage(root) {
  root.replaceChildren(pageHead('Media Library', 'Upload, organise and reuse images, videos and documents.'), state.setup.media ? library({}) : needsSetup());
}

export function pickAsset(kind) {
  return new Promise((resolve) => {
    let chosen = null;
    const m = modal({ title: 'Choose from media library', wide: true, onClose: () => resolve(chosen), body: library({ kind, onPick: (a) => { chosen = a; m.close(); } }) });
  });
}

/* ---------- Crop and resize (exports a NEW file; the original is untouched) ---------- */
export function cropSize(img, crop, outWidth) {
  const sw = Math.max(1, Math.round(crop.w * img.naturalWidth)); const sh = Math.max(1, Math.round(crop.h * img.naturalHeight));
  const width = Math.max(1, Math.min(sw, Math.round(outWidth || sw)));
  return { sx: Math.round(crop.x * img.naturalWidth), sy: Math.round(crop.y * img.naturalHeight), sw, sh, width, height: Math.max(1, Math.round(width * sh / sw)) };
}

function cropDialog(src, name) {
  return new Promise((resolve) => {
    let result = null;
    let crop = { x: 0, y: 0, w: 1, h: 1 };
    let ratio = 0;
    const img = h('img', { alt: 'Image being cropped', draggable: 'false' });
    img.crossOrigin = 'anonymous';
    const box = h('div', { class: 'crop-box', tabindex: 0, 'aria-label': 'Crop area. Drag to move, or use arrow keys.' }, h('span', { class: 'crop-handle' }));
    const stage = h('div', { class: 'crop-stage' }, img, box);
    const width = h('input', { type: 'number', min: 1, placeholder: 'Width' }); const height = h('input', { type: 'number', min: 1, placeholder: 'Height' });
    const info = h('p', { role: 'status' }, 'Loading image…');

    const paint = (keepInputs) => {
      Object.assign(box.style, { left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` });
      const s = cropSize(img, crop, keepInputs ? Number(width.value) : 0);
      if (!keepInputs) { width.value = s.width; height.value = s.height; }
      info.textContent = `Selection ${s.sw} × ${s.sh} px → saved at ${s.width} × ${s.height} px`;
    };
    const centre = () => {
      if (!ratio) crop = { x: 0, y: 0, w: 1, h: 1 };
      else {
        const rel = ratio / (img.naturalWidth / img.naturalHeight);
        const w = Math.min(1, rel); const hh = Math.min(1, 1 / rel);
        crop = { x: (1 - w) / 2, y: (1 - hh) / 2, w, h: hh };
      }
      paint();
    };
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    let drag = null;
    box.addEventListener('pointerdown', (e) => { e.preventDefault(); box.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, start: { ...crop }, resize: e.target !== box }; });
    box.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const r = stage.getBoundingClientRect(); const dx = (e.clientX - drag.x) / r.width; const dy = (e.clientY - drag.y) / r.height; const s = drag.start;
      if (drag.resize) {
        let w = clamp(s.w + dx, 0.05, 1 - s.x); let hh = clamp(s.h + dy, 0.05, 1 - s.y);
        if (ratio) {
          const rel = ratio / (img.naturalWidth / img.naturalHeight);
          hh = w / rel;
          if (hh > 1 - s.y) { hh = 1 - s.y; w = hh * rel; }
        }
        crop = { ...s, w, h: hh };
      } else crop = { ...s, x: clamp(s.x + dx, 0, 1 - s.w), y: clamp(s.y + dy, 0, 1 - s.h) };
      paint();
    });
    box.addEventListener('pointerup', () => { drag = null; });
    box.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key];
      if (!d) return;
      e.preventDefault(); crop = { ...crop, x: clamp(crop.x + d[0], 0, 1 - crop.w), y: clamp(crop.y + d[1], 0, 1 - crop.h) }; paint();
    });
    // Width and height stay locked to the crop shape, so output is never stretched.
    width.addEventListener('input', () => { const s = cropSize(img, crop, Number(width.value)); height.value = s.height; paint(true); });
    height.addEventListener('input', () => { const s = cropSize(img, crop, 0); width.value = Math.max(1, Math.round(Number(height.value) * s.sw / s.sh)); paint(true); });

    const save = button('Save as new image', (e) => busy(e.target, async () => {
      const s = cropSize(img, crop, Number(width.value));
      const canvas = h('canvas', { width: s.width, height: s.height });
      canvas.getContext('2d').drawImage(img, s.sx, s.sy, s.sw, s.sh, 0, 0, s.width, s.height);
      const mime = /\.jpe?g($|\?)/i.test(src) ? 'image/jpeg' : 'image/webp';
      const blob = await new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('The browser could not export this image.'))), mime, 0.9));
      const ext = TYPES[blob.type]?.[1] || 'png';
      result = await upload(new File([blob], `${name.replace(/\.\w+$/, '')}-${s.width}x${s.height}.${ext}`, { type: blob.type }), 'edited');
      m.close();
    }), 'primary', { disabled: true });

    img.onload = () => { save.disabled = false; centre(); };
    img.onerror = () => { info.textContent = 'This image could not be loaded for cropping. Upload it to the media library first.'; };
    img.src = src;
    const m = modal({
      title: 'Crop and resize', wide: true, onClose: () => resolve(result),
      body: [h('div', { class: 'toolbar' },
        labelled('Crop shape', select([['0', 'Free'], ['1', 'Square 1:1'], ['1.3333', '4:3'], ['1.6', '16:10'], ['1.7778', '16:9'], ['0.75', 'Portrait 3:4']], '0', (v) => { ratio = Number(v); centre(); })),
        labelled('Output width (px)', width), labelled('Output height (px)', height), button('Reset', centre)), stage, info],
      actions: [button('Cancel', () => m.close()), save],
    });
  });
}

/* ---------- Display settings: fit, focal point, ratio, size, mobile image ---------- */
export const DEFAULT_SETTINGS = { fit: '', x: 50, y: 50, ratio: '', width: '', height: '', mobileSrc: '', mobileX: 50, mobileY: 50 };

function adjustDialog(src, settings) {
  return new Promise((resolve) => {
    let result = null;
    const s = { ...DEFAULT_SETTINGS, ...clone(settings) };
    const previews = h('div', { class: 'preview-pair' });
    const focal = (title, source, kx, ky) => {
      const dot = h('span', { class: 'focal-dot' }); const img = h('img', { src: source, alt: '' });
      const pad = h('div', { class: 'focal-pad' }, img, dot);
      const sx = h('input', { type: 'range', min: 0, max: 100 }); const sy = h('input', { type: 'range', min: 0, max: 100 });
      const set = (x, y) => { s[kx] = Math.round(Math.min(100, Math.max(0, x))); s[ky] = Math.round(Math.min(100, Math.max(0, y))); sx.value = s[kx]; sy.value = s[ky]; dot.style.left = `${s[kx]}%`; dot.style.top = `${s[ky]}%`; draw(); };
      pad.addEventListener('click', (e) => { const r = img.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); });
      sx.addEventListener('input', () => set(Number(sx.value), s[ky])); sy.addEventListener('input', () => set(s[kx], Number(sy.value)));
      queueMicrotask(() => set(s[kx], s[ky]));
      return h('fieldset', {}, h('legend', {}, title), pad, labelled('Horizontal position', sx), labelled('Vertical position', sy));
    };
    function draw() {
      previews.replaceChildren(...[['Desktop preview', false], ['Mobile preview', true]].map(([label, mobile]) => {
        const useMobile = mobile && s.mobileSrc;
        const img = h('img', { src: useMobile ? s.mobileSrc : src, alt: '' });
        img.style.objectFit = s.fit || 'cover';
        img.style.objectPosition = useMobile ? `${s.mobileX}% ${s.mobileY}%` : `${s.x}% ${s.y}%`;
        const frame = h('div', { class: 'preview-frame' }, img);
        frame.style.aspectRatio = s.ratio || '16 / 10';
        if (!mobile && s.width) frame.style.maxWidth = `${s.width}px`;
        if (!mobile && s.height) { frame.style.height = `${s.height}px`; frame.style.aspectRatio = 'auto'; }
        return h('figure', { class: mobile ? 'is-mobile' : '' }, h('figcaption', {}, label), frame);
      }));
    }
    const num = (key, max) => h('input', { type: 'number', min: 40, max, value: s[key], placeholder: 'Automatic', onInput: (e) => { const n = Number(e.target.value); s[key] = n >= 40 ? Math.min(n, max) : ''; draw(); } });
    const mobileHost = h('div');
    const drawMobile = () => mobileHost.replaceChildren(h('div', { class: 'row' },
      button(s.mobileSrc ? 'Replace mobile image' : 'Use a different image on mobile', async () => { const a = await pickAsset('image'); if (a) { s.mobileSrc = a.url; drawMobile(); draw(); } }),
      s.mobileSrc ? button('Remove mobile image', () => { s.mobileSrc = ''; drawMobile(); draw(); }) : null),
      s.mobileSrc ? focal('Mobile focal point', s.mobileSrc, 'mobileX', 'mobileY') : '');
    const body = [
      h('div', { class: 'toolbar' },
        labelled('Image fit', select([['', 'Website default'], ['cover', 'Fill the frame (crops edges)'], ['contain', 'Contain (show whole image)'], ['scale-down', 'Fit without enlarging']], s.fit, (v) => { s.fit = v; draw(); })),
        labelled('Aspect ratio', select([['', 'Layout default'], ['1 / 1', '1:1'], ['4 / 3', '4:3'], ['16 / 10', '16:10'], ['16 / 9', '16:9'], ['3 / 4', '3:4']], s.ratio, (v) => { s.ratio = v; draw(); })),
        labelled('Max width (px)', num('width', 2400)), labelled('Frame height (px)', num('height', 1200))),
      focal('Focal point (click the image)', src, 'x', 'y'), mobileHost, previews];
    drawMobile(); draw();
    const m = modal({
      title: 'Adjust image display', wide: true, body, onClose: () => resolve(result),
      actions: [button('Reset', () => { result = { ...DEFAULT_SETTINGS, alt: s.alt }; m.close(); }), button('Cancel', () => m.close()), button('Apply', () => { result = s; m.close(); }, 'primary')],
    });
  });
}

/* ---------- Recommended image shapes, shown beside every image field ---------- */
export const SHAPES = {
  portrait: { w: 800, h: 1000, label: 'Portrait photo', text: 'head and shoulders, face near the top' },
  cover: { w: 900, h: 1200, label: 'Cover', text: 'tall cover (3:4)' },
  thumb: { w: 1200, h: 750, label: 'Landscape photo', text: 'wide (16:10), shown on cards and above the article' },
  wide: { w: 1920, h: 1080, label: 'Wide banner', text: 'wide (16:9), keep the subject near the middle' },
  share: { w: 1200, h: 630, label: 'Sharing image', text: 'shown when the page is shared on Facebook or Messenger' },
  square: { w: 800, h: 800, label: 'Square image', text: 'square (1:1)' },
};
const SHAPE_BY_NAME = { photo: 'portrait', cover: 'cover', cover_image: 'thumb', thumbnail: 'thumb', shareImage: 'share', src: 'wide' };
export const shapeFor = (name, shape) => SHAPES[shape] ? shape : SHAPE_BY_NAME[name] || null;

/* Reads the real size of the chosen image and says whether it will look right in the recommended shape. */
function sizeCheck(shape, url, out) {
  const want = SHAPES[shape]; out.className = 'image-hint'; out.textContent = '';
  const tip = h('span', {}, `Recommended: ${want.label}, about ${want.w}×${want.h} px, ${want.text}.`);
  if (!url) { out.replaceChildren(tip); return; }
  const probe = new Image();
  probe.onload = () => {
    const { naturalWidth: w, naturalHeight: ht } = probe; if (!w || !ht) return;
    const ratio = (w / ht) / (want.w / want.h);
    const issues = [];
    if (w < want.w * 0.6) issues.push('The image is small and may look blurry.');
    if (ratio > 1.2) issues.push('It is wider than the recommended shape, so the sides will be cropped. Use Adjust to move the focus, or Crop / resize.');
    else if (ratio < 0.8) issues.push('It is taller than the recommended shape, so the top and bottom will be cropped. Use Adjust to keep the face or subject in view.');
    out.classList.toggle('is-warn', issues.length > 0);
    out.replaceChildren(tip, h('span', {}, ` Your image is ${w}×${ht} px. ${issues.length ? issues.join(' ') : 'This fits well.'}`));
  };
  out.replaceChildren(tip); probe.src = url;
}

/* ---------- The image field used by all content forms ---------- */
export function imageField(label, value, settings, onChange, note, { adjust = true, shape = null } = {}) {
  let src = value || '';
  let cfg = { ...(settings || {}) };
  const host = h('fieldset', { class: 'image-field' });
  const emit = () => { onChange(src, cfg); draw(); };
  const setSrc = (url, alt) => { src = url; if (alt && !cfg.alt) cfg.alt = alt; emit(); };
  const file = h('input', { type: 'file', accept: ACCEPT('image'), hidden: true });
  file.addEventListener('change', () => busy(null, async () => {
    try {
      if (file.files[0]) {
        const a = await upload(file.files[0]);
        toast('Image uploaded. Save to apply it.');
        setSrc(a.url, a.alt);
      }
    } finally { file.value = ''; }
  }));
  function draw() {
    const shownSrc = src && !/^(https?:)?\//.test(src) ? `/${src}` : src;
    const img = src ? h('img', { src: shownSrc, alt: cfg.alt || 'Selected image' }) : null;
    if (img) { img.style.objectFit = cfg.fit || 'contain'; img.style.objectPosition = `${cfg.x ?? 50}% ${cfg.y ?? 50}%`; }
    host.replaceChildren(...[h('legend', {}, label), h('div', { class: 'image-field-preview' }, img || h('span', {}, 'No image selected')),
      h('div', { class: 'row' },
        button(src ? 'Upload replacement' : 'Upload image', () => file.click()),
        state.setup.media ? button('Media library', async () => { const a = await pickAsset('image'); if (a) setSrc(a.url, a.alt); }) : null,
        src && adjust ? button('Adjust', async () => { const next = await adjustDialog(shownSrc, cfg); if (next) { cfg = next; emit(); } }) : null,
        src && state.setup.media ? button('Crop / resize', async () => { const a = await cropDialog(shownSrc, 'image'); if (a) { src = a.url; cfg = { ...cfg, x: 50, y: 50 }; emit(); } }) : null,
        src ? button('Remove', () => { src = ''; cfg = {}; emit(); }, 'danger') : null), file,
      src ? labelled('Alt text (describes the image)', h('input', { value: cfg.alt || '', maxlength: 300, onInput: (e) => { cfg.alt = e.target.value; onChange(src, cfg); } }), 'Leave empty only if the image is purely decorative or the title already describes it.') : null,
      shape && SHAPES[shape] ? (() => { const out = h('small', { class: 'image-hint' }); sizeCheck(shape, shownSrc, out); return out; })() : null,
      note ? h('small', {}, note) : null].filter(Boolean));
  }
  draw();
  return host;
}
