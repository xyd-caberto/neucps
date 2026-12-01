/* Visual editor: rich text and the modular block builder with templates. */
import { db, state, h, button, modal, confirmDialog, toast, busy, run, labelled, select, empty, can } from './ui.js';
import { renderFields, validate } from './forms.js';
import { clone } from './model.js';

const F = (name, label, type = 'text', extra = {}) => ({ name, label, type, ...extra });
export const BLOCKS = {
  richtext: { label: 'Rich text', fields: [F('html', 'Text', 'richtext')] },
  banner: { label: 'Banner', fields: [F('heading', 'Heading'), F('text', 'Text', 'richtext'), F('image', 'Image', 'image'), F('buttonLabel', 'Button text'), F('buttonUrl', 'Button link', 'url')] },
  cards: { label: 'Cards', fields: [F('items', 'Cards', 'repeater', { noun: 'card', fields: [F('title', 'Title', 'text', { required: true }), F('text', 'Text', 'richtext'), F('image', 'Image', 'image'), F('url', 'Link', 'url'), F('linkLabel', 'Link text')] })] },
  callout: { label: 'Callout', fields: [F('tone', 'Style', 'select', { options: [['info', 'Information'], ['important', 'Important']] }), F('heading', 'Heading'), F('html', 'Text', 'richtext')] },
  gallery: { label: 'Gallery', fields: [F('items', 'Pictures', 'repeater', { noun: 'picture', fields: [F('image', 'Image', 'image'), F('caption', 'Caption')] })] },
  imagetext: { label: 'Image and text', fields: [F('heading', 'Heading'), F('image', 'Image', 'image'), F('side', 'Image position', 'select', { options: [['left', 'Left'], ['right', 'Right']] }), F('html', 'Text', 'richtext')] },
  video: { label: 'Video', fields: [F('url', 'YouTube or Vimeo link', 'url', { httpsOnly: true, note: 'The ordinary address of the video, starting with https://' }), F('video', 'Or an uploaded video', 'file', { accept: 'video' }), F('caption', 'Caption')] },
  fields: { label: 'Custom fields', fields: [F('heading', 'Heading'), F('items', 'Fields', 'repeater', { noun: 'field', fields: [F('label', 'Field name', 'text', { required: true }), F('value', 'Value')] })] },
};
const SETTINGS = [
  ['spacing', 'Spacing', [['normal', 'Normal'], ['none', 'None'], ['large', 'Large']]],
  ['align', 'Alignment', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']]],
  ['visibility', 'Show on', [['all', 'All screens'], ['desktop', 'Desktop and tablet only'], ['mobile', 'Mobile only'], ['hidden', 'Hidden']]],
];
const newId = () => `block-${crypto.randomUUID().slice(0, 8)}`;
const fresh = (blocks) => clone(blocks).map((b) => ({ ...b, id: newId() }));

export function validateBlocks(blocks, prefix = '') {
  return (blocks || []).flatMap((b, i) => (BLOCKS[b.type] ? validate(BLOCKS[b.type].fields, b, `${prefix}Block ${i + 1} (${BLOCKS[b.type].label}): `) : []));
}

/* ---------- Rich text ---------- */
export function richTextField(label, value, onChange) {
  const surface = h('div', { class: 'rte-surface cms-rich', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label });
  if (Array.isArray(value)) {
    value.forEach((paragraph) => {
      const p = document.createElement('p');
      p.textContent = String(paragraph ?? '');
      surface.append(p);
    });
  } else {
    surface.append(window.cpsBlocks.sanitize(value));
  }
  const emit = () => onChange(window.cpsBlocks.sanitizeToString(surface.innerHTML));
  const selectionNode = () => {
    const sel = window.getSelection();
    return sel.rangeCount && surface.contains(sel.anchorNode) ? sel.anchorNode : null;
  };
  const closest = (selector) => {
    let node = selectionNode();
    if (node && node.nodeType !== 1) node = node.parentElement;
    const found = node?.closest(selector);
    return found && surface.contains(found) ? found : null;
  };
  const command = (name, arg) => {
    if (!selectionNode()) {
      surface.focus();
      const range = document.createRange(); range.selectNodeContents(surface); range.collapse(false);
      window.getSelection().removeAllRanges(); window.getSelection().addRange(range);
    }
    document.execCommand('defaultParagraphSeparator', false, 'p');
    document.execCommand(name, false, arg);
    emit();
  };
  const tool = (text, title, action, commandName = '') => {
    const btn = h('button', { type: 'button', class: 'rte-btn', title, 'aria-label': title,
      'aria-pressed': 'false', onMousedown: (e) => e.preventDefault(), onClick: action });
    btn.textContent = text;
    if (commandName) btn.dataset.command = commandName;
    return btn;
  };
  const refreshToolbar = () => {
    for (const btn of surface.parentElement?.querySelectorAll('.rte-btn[data-command]') || []) {
      const active = Boolean(selectionNode()) && document.queryCommandState(btn.dataset.command);
      btn.setAttribute('aria-pressed', String(active));
    }
  };

  function addLink() {
    const sel = window.getSelection();
    if (!selectionNode()) { toast('Place the cursor in the text, or select the words to link.', 'error'); return; }
    const range = sel.getRangeAt(0).cloneRange();
    const existing = closest('a');
    const input = h('input', { value: existing?.getAttribute('href') || '', placeholder: 'https://… or /readings' });
    const m = modal({ title: 'Link', body: labelled('Web address', input), actions: [button('Cancel', () => m.close()), button('Apply link', () => {
      const href = window.cpsBlocks.safeHref(input.value);
      if (!href) { toast('Enter a web address, email link or a path on this website.', 'error'); return; }
      m.close(); surface.focus();
      if (existing) { existing.setAttribute('href', href); emit(); return; }
      sel.removeAllRanges(); sel.addRange(range);
      if (range.collapsed) { const a = h('a', { href }, input.value.trim()); range.insertNode(a); emit(); } else command('createLink', href);
    }, 'primary')] });
  }

  function insertTable() {
    const cell = (tag, text) => h(tag, {}, text);
    const table = h('table', {}, h('tbody', {}, h('tr', {}, cell('th', 'Heading 1'), cell('th', 'Heading 2')), h('tr', {}, cell('td', 'Cell'), cell('td', 'Cell'))));
    let block = closest('p,h2,h3,h4,ul,ol,blockquote,table');
    while (block && block.parentElement !== surface) block = block.parentElement;
    const after = h('p', {}, h('br'));
    if (block) block.after(table, after); else surface.append(table, after);
    emit();
  }
  function editTable(action) {
    const cell = closest('td,th');
    if (!cell) { toast('Click inside a table cell first.', 'error'); return; }
    const row = cell.parentElement; const table = cell.closest('table'); const index = cell.cellIndex;
    if (action === 'row') { const next = h('tr', {}, [...row.cells].map(() => h('td', {}, h('br')))); row.after(next); }
    if (action === 'column') [...table.rows].forEach((r) => r.cells[Math.min(index, r.cells.length - 1)].after(h(r.cells[0].localName, {}, h('br'))));
    if (action === 'delete-row') { row.remove(); if (!table.rows.length) table.remove(); }
    if (action === 'delete-column') { [...table.rows].forEach((r) => r.cells[index]?.remove()); if (![...table.rows].some((r) => r.cells.length)) table.remove(); }
    if (action === 'delete') table.remove();
    emit();
  }

  const style = select([['', 'Text style…'], ['p', 'Paragraph'], ['h2', 'Heading'], ['h3', 'Subheading'], ['h4', 'Small heading'], ['blockquote', 'Quotation']], '', (v) => { if (v) command('formatBlock', v); style.value = ''; }, { 'aria-label': 'Text style' });
  const tableTools = select([['', 'Table…'], ['insert', 'Insert table'], ['row', 'Add row below'], ['column', 'Add column right'], ['delete-row', 'Delete row'], ['delete-column', 'Delete column'], ['delete', 'Delete table']], '', (v) => { if (v === 'insert') insertTable(); else if (v) editTable(v); tableTools.value = ''; }, { 'aria-label': 'Table tools' });

  surface.addEventListener('input', () => { emit(); refreshToolbar(); });
  surface.addEventListener('keyup', refreshToolbar);
  surface.addEventListener('mouseup', refreshToolbar);
  surface.addEventListener('focus', refreshToolbar);
  surface.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key !== 'b' && key !== 'i') return;
    e.preventDefault();
    command(key === 'b' ? 'bold' : 'italic');
    refreshToolbar();
  });
  surface.addEventListener('paste', (e) => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    if (html) command('insertHTML', window.cpsBlocks.sanitizeToString(html)); else command('insertText', e.clipboardData.getData('text/plain'));
  });
  surface.addEventListener('drop', (e) => e.preventDefault()); // dropped HTML would bypass the paste filter

  return h('div', { class: 'field' }, h('span', { class: 'rte-label' }, label), h('div', { class: 'rte' },
    h('div', { class: 'rte-toolbar', role: 'toolbar', 'aria-label': `${label} formatting` }, style,
      tool('B', 'Bold (Ctrl/Cmd+B)', () => { command('bold'); refreshToolbar(); }, 'bold'),
      tool('I', 'Italic (Ctrl/Cmd+I)', () => { command('italic'); refreshToolbar(); }, 'italic'),
      tool('• List', 'Bulleted list', () => command('insertUnorderedList')), tool('1. List', 'Numbered list', () => command('insertOrderedList')),
      tool('Link', 'Add or edit link', addLink), tool('Unlink', 'Remove link', () => command('unlink')), tableTools,
      tool('Undo', 'Undo', () => command('undo')), tool('Redo', 'Redo', () => command('redo'))),
    surface));
}

/* ---------- Templates (stored privately in content_drafts) ---------- */
const TEMPLATE_KEY = 'block-templates';
async function readTemplates() {
  const row = await run(db.from('content_drafts').select('content').eq('content_key', TEMPLATE_KEY).maybeSingle());
  return row?.content?.templates || [];
}
const writeTemplates = (templates) => run(db.from('content_drafts').upsert({ content_key: TEMPLATE_KEY, content: { templates }, updated_by: state.user.id, updated_at: new Date().toISOString() }, { onConflict: 'content_key' }));

/* ---------- Block builder ---------- */
export function blocksField(label, data, name, changed, ctx) {
  const blocks = (data[name] ||= []);
  const list = h('div', { class: 'block-list' });
  const open = new WeakSet();
  const DRAG = 'text/x-cms-block';
  let dragging = null;
  const touched = () => changed();
  const moveTo = (from, to) => {
    if (to < 0 || to >= blocks.length || from === to) return;
    blocks.splice(to, 0, blocks.splice(from, 1)[0]); touched(); draw();
  };

  function card(block, i) {
    const def = BLOCKS[block.type] || { label: 'Unknown block', fields: [] };
    const title = `${i + 1}. ${def.label}`;
    const handle = h('span', { class: 'drag-handle', draggable: 'true', title: 'Drag to rearrange', 'aria-hidden': 'true' }, '⠿');
    const node = h('div', { class: 'block-card' });
    const body = h('details', { open: open.has(block), onToggle: (e) => { if (e.target.open) open.add(block); else open.delete(block); } },
      h('summary', {}, title, block.visibility === 'hidden' ? ' (hidden)' : ''),
      h('div', { class: 'block-body' }, renderFields(def.fields, block, touched, ctx),
        h('div', { class: 'toolbar' }, SETTINGS.map(([key, text, options]) => labelled(text, select(options, block[key] || options[0][0], (v) => { block[key] = v; touched(); }))))));
    node.append(h('div', { class: 'block-head' }, handle, body),
      h('div', { class: 'row' },
        button('Move up', () => moveTo(i, i - 1), 'secondary', { disabled: i === 0, 'aria-label': `Move ${title} up` }),
        button('Move down', () => moveTo(i, i + 1), 'secondary', { disabled: i === blocks.length - 1, 'aria-label': `Move ${title} down` }),
        button('Duplicate', () => { const copy = fresh([block])[0]; blocks.splice(i + 1, 0, copy); open.add(copy); touched(); draw(); }),
        button('Remove', async () => { if (await confirmDialog('Remove block?', `${def.label} will be removed from this page.`, 'Remove')) { blocks.splice(blocks.indexOf(block), 1); touched(); draw(); } }, 'danger')));
    handle.addEventListener('dragstart', (e) => { dragging = block; e.dataTransfer.setData(DRAG, String(i)); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setDragImage(node, 20, 20); });
    handle.addEventListener('dragend', () => { dragging = null; });
    // Only react to our own block drags, so text fields keep normal behaviour.
    const ours = (e) => dragging && e.dataTransfer.types.includes(DRAG);
    node.addEventListener('dragover', (e) => { if (ours(e)) { e.preventDefault(); node.classList.add('is-over'); } });
    node.addEventListener('dragleave', () => node.classList.remove('is-over'));
    node.addEventListener('drop', (e) => { if (ours(e)) { e.preventDefault(); node.classList.remove('is-over'); moveTo(blocks.indexOf(dragging), i); } }, true);
    return node;
  }
  function draw() {
    list.replaceChildren(...blocks.map(card));
    if (!blocks.length) list.append(h('p', { class: 'muted' }, 'No blocks yet. Add one below.'));
  }

  const add = select([['', 'Add a block…'], ...Object.entries(BLOCKS).map(([k, v]) => [k, v.label])], '', (type) => {
    if (!type) return;
    const block = { id: newId(), type }; blocks.push(block); open.add(block); add.value = ''; touched(); draw();
  }, { 'aria-label': `Add a block to ${label}`, class: 'block-add' });

  const saveTemplate = (e) => {
    if (!blocks.length) { toast('Add at least one block first.', 'error'); return; }
    const input = h('input', { maxlength: 80 });
    const m = modal({ title: 'Save as template', body: labelled('Template name', input, 'Saves a copy of all the blocks here.'), actions: [button('Cancel', () => m.close()), button('Save template', (ev) => busy(ev.target, async () => {
      const templateName = input.value.trim();
      if (!templateName) throw new Error('Enter a template name.');
      const templates = await readTemplates();
      if (templates.some((t) => t.name.toLowerCase() === templateName.toLowerCase())) throw new Error('A template with that name already exists.');
      await writeTemplates([...templates, { id: newId(), name: templateName, blocks: clone(blocks) }]);
      m.close(); toast('Template saved.');
    }), 'primary')] });
  };
  const useTemplate = (e) => busy(e.target, async () => {
    let templates = await readTemplates();
    const body = h('div');
    const m = modal({ title: 'Templates', body });
    const show = () => body.replaceChildren(...(templates.length ? templates.map((t) => h('div', { class: 'template-row' }, h('div', {}, h('strong', {}, t.name), h('small', {}, t.blocks.map((b) => BLOCKS[b.type]?.label).join(', '))),
      h('div', { class: 'row' }, button('Insert', () => { blocks.push(...fresh(t.blocks)); m.close(); touched(); draw(); toast('Template added below your existing blocks.'); }, 'primary'),
        !can('content.delete') ? null : button('Delete', async (ev) => { const b = ev.target; if (await confirmDialog('Delete template?', `"${t.name}" will be deleted. Pages that already use it are not changed.`)) busy(b, async () => { const next = (await readTemplates()).filter((x) => x.id !== t.id); await writeTemplates(next); templates = next; show(); }); }, 'danger'))))
      : [empty('No templates yet', 'Build some blocks, then choose “Save as template”.')]));
    show();
  });

  draw();
  return h('fieldset', { class: 'blocks' }, h('legend', {}, label), h('small', {}, 'Blocks appear below the standard content. Drag the handle or use Move up and Move down.'), list,
    h('div', { class: 'row' }, add, state.setup.drafts ? [button('Use a template', useTemplate), button('Save as template', saveTemplate)] : null));
}
