/* Renders schema fields into a form that edits `data` in place. */
import { h, button, labelled, select, confirmDialog, busy, state, toast } from './ui.js';
import { shapeFor, imageField, pickAsset, upload, TYPES, kindOf } from './media.js';
import { uniqueId, validUrl } from './model.js';
import { openPdf } from '../../js/pdf-viewer.js';
import { normalizeDoi } from '../../js/doi.js';
import { richTextField, blocksField, validateBlocks } from './blocks-editor.js';

export function renderFields(fields, data, changed, ctx = {}) {
  return fields.map((f) => field(f, data, changed, ctx));
}

function field(f, data, changed, ctx) {
  const set = (v) => { data[f.name] = v; changed(); };
  const label = f.label + (f.required ? ' *' : '');
  if (f.type === 'image') {
    return imageField(label, data[f.name], data[`${f.name}Settings`], (src, cfg) => {
      data[f.name] = src;
      if (Object.keys(cfg).length) data[`${f.name}Settings`] = cfg; else delete data[`${f.name}Settings`];
      changed();
    }, f.note, { shape: shapeFor(f.name, f.shape) });
  }
  if (f.type === 'checkbox') {
    return h('div', { class: 'field' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: data[f.name] === true, onChange: (e) => { if (e.target.checked) data[f.name] = true; else delete data[f.name]; changed(); } }), ' ', f.label), f.note ? h('small', {}, f.note) : null);
  }
  if (f.type === 'richtext') return richTextField(label, data[f.name] || '', set);
  if (f.type === 'blocks') return blocksField(label, data, f.name, changed, ctx);
  if (f.type === 'select') return labelled(label, select(f.options, data[f.name] || f.options[0][0], set));
  if (f.type === 'doi') {
    const hint = h('small', { class: 'field-error', role: 'status' });
    const input = h('input', { value: data[f.name] || '', placeholder: '10.1234/example or https://doi.org/10.1234/example', inputmode: 'url', autocomplete: 'off', spellcheck: 'false',
      onInput: (e) => { const v = normalizeDoi(e.target.value); hint.textContent = v === null ? 'This does not look like a DOI. It should start with 10. and contain a slash.' : ''; set(v === null ? e.target.value.trim() : v); },
      onChange: (e) => { const v = normalizeDoi(e.target.value); if (v !== null) e.target.value = v; } });
    const box = labelled(label, input, 'Leave empty if there is none. Both 10.1234/abc and https://doi.org/10.1234/abc are accepted; it is saved as 10.1234/abc. Never invent a DOI.'); box.append(hint); return box;
  }
  if (f.type === 'file') {
    const kind = f.accept || 'document';
    const input = h('input', { value: data[f.name] || '', placeholder: 'No file selected', onInput: (e) => set(e.target.value.trim()) });
    const picker = h('input', { type: 'file', hidden: true, accept: Object.keys(TYPES).filter((t) => kindOf(t) === kind).join(',') });
    const isPdfValue = () => /\.pdf$/i.test(String(input.value).split(/[?#]/)[0]);
    const preview = button('Preview PDF', () => openPdf({ url: input.value, title: f.label, trigger: preview }), 'secondary', { hidden: !isPdfValue() });
    const sync = () => { preview.hidden = !isPdfValue(); };
    input.addEventListener('input', sync);
    const put = (url) => { input.value = url; set(url); sync(); };
    picker.addEventListener('change', () => busy(null, async () => { if (picker.files[0]) { put((await upload(picker.files[0], kind)).url); toast('File uploaded. Save to apply it.'); } picker.value = ''; }));
    return h('div', { class: 'field-group' }, labelled(label, input), h('div', { class: 'row' }, button('Upload', () => picker.click()),
      state.setup.media ? button('Media library', async () => { const a = await pickAsset(kind); if (a) put(a.url); }) : null, button('Clear', () => put('')), preview), picker);
  }
  if (f.type === 'authors') {
    const chosen = new Set(data[f.name] || []);
    return h('fieldset', {}, h('legend', {}, label), ctx.authors?.length
      ? h('div', { class: 'checks' }, ctx.authors.map((a) => h('label', {}, h('input', { type: 'checkbox', checked: chosen.has(a.id), onChange: (e) => { if (e.target.checked) chosen.add(a.id); else chosen.delete(a.id); set([...chosen]); } }), ' ', a.name || a.id)))
      : h('small', {}, 'Add authors under Publication → Authors first.'));
  }
  if (f.type === 'repeater') return repeater(f, data, changed, ctx);
  if (f.type === 'paragraphs' || f.type === 'lines') {
    const sep = f.type === 'lines' ? '\n' : '\n\n';
    return labelled(label, h('textarea', { rows: f.type === 'lines' ? 5 : 8, value: (data[f.name] || []).join(sep),
      onInput: (e) => set(e.target.value.split(f.type === 'lines' ? /\n/ : /\n\s*\n/).map((s) => s.trim()).filter(Boolean)) }),
    f.type === 'lines' ? 'One item per line.' : 'Leave a blank line between paragraphs.');
  }
  const control = f.type === 'textarea' ? h('textarea', { rows: 4 }) : h('input', { type: f.type === 'date' ? 'date' : 'text' });
  control.value = data[f.name] ?? '';
  control.required = Boolean(f.required);
  control.addEventListener('input', () => set(control.value));
  return labelled(label, control, f.note || (f.type === 'url' ? (f.httpsOnly ? 'Must start with https://' : 'A web address or a path on this website.') : ''));
}

function repeater(f, data, changed, ctx) {
  const rows = (data[f.name] ||= []);
  const list = h('div', { class: 'repeater-list' });
  const open = new WeakSet();
  const nameOf = (row, i) => row.title || row.name || row.label || row.caption || row.from || row.path || `${f.noun.charAt(0).toUpperCase()}${f.noun.slice(1)} ${i + 1}`;
  const draw = () => {
    list.replaceChildren(...rows.map((row, i) => {
      const heading = h('span', {}, nameOf(row, i));
      const swap = (j) => { [rows[i], rows[j]] = [rows[j], rows[i]]; changed(); draw(); };
      const details = h('details', { class: 'repeater-item', open: open.has(row), onToggle: (e) => (e.target.open ? open.add(row) : open.delete(row)) },
        h('summary', {}, heading),
        h('div', { class: 'row' }, button('Move up', () => swap(i - 1), 'secondary', { disabled: i === 0 }), button('Move down', () => swap(i + 1), 'secondary', { disabled: i === rows.length - 1 }),
          button('Remove', async () => { if (await confirmDialog(`Remove ${f.noun}?`, `"${nameOf(row, i)}" will be removed when you save.`, 'Remove')) { rows.splice(i, 1); changed(); draw(); } }, 'danger')),
        renderFields(f.fields, row, () => { heading.textContent = nameOf(row, i); changed(); }, ctx));
      return details;
    }));
    add.disabled = Boolean(f.max && rows.length >= f.max);
  };
  const add = button(`Add ${f.noun}`, () => {
    const row = f.idKey ? { [f.idKey]: uniqueId(`${f.noun}-${rows.length + 1}`, rows.map((r) => r[f.idKey])) } : {};
    rows.push(row); open.add(row); changed(); draw();
  });
  draw();
  return h('fieldset', {}, h('legend', {}, f.label), f.note ? h('small', {}, f.note) : null, list, add);
}

/** Returns a list of human-readable problems. */
export function validate(fields, data, prefix = '') {
  const problems = [];
  for (const f of fields) {
    const v = data[f.name];
    if (f.required && !String(v ?? '').trim()) problems.push(`${prefix}${f.label} is required.`);
    if ((f.type === 'url' || f.type === 'file') && v && !validUrl(v, f)) problems.push(`${prefix}${f.label} is not a valid link.`);
    if (f.type === 'doi' && v && normalizeDoi(v) === null) problems.push(`${prefix}${f.label} is not a valid DOI. Use the form 10.1234/example, or leave it empty.`);
    if (f.type === 'blocks') problems.push(...validateBlocks(v, prefix));
    if (f.type === 'repeater') (v || []).forEach((row, i) => problems.push(...validate(f.fields, row, `${prefix}${f.label} ${i + 1}: `)));
  }
  return problems;
}
