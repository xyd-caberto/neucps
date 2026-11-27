/* Reads and writes JSON documents. site_content = public, content_drafts = private. */
import { db, state, run } from './ui.js';
import { clone, same } from './model.js';

async function row(table, key) {
  return run(db.from(table).select('content').eq('content_key', key).maybeSingle());
}
const save = (table, key, content) => run(db.from(table).upsert({ content_key: key, content, updated_by: state.user.id, updated_at: new Date().toISOString() }, { onConflict: 'content_key' }));

async function seed(key) {
  const res = await fetch(`/content/${key}.json`, { cache: 'no-cache' });
  if (res.status === 404) return {};
  if (!res.ok) throw new Error(`Could not load content/${key}.json (HTTP ${res.status}).`);
  return res.json();
}

/** Always reads fresh, so edits made in another tab or by another admin are kept. */
export async function loadDoc(key) {
  const [live, draft] = await Promise.all([row('site_content', key), state.setup.drafts ? row('content_drafts', key) : null]);
  const published = live?.content ?? await seed(key);
  return { published, working: draft?.content ?? clone(published), isLive: Boolean(live) };
}

/** Apply `change` to the latest documents and persist whichever side it altered.
    The draft is written first, so a failed publish never loses work. */
export async function update(key, change) {
  const before = await loadDoc(key);
  const after = change({ published: clone(before.published), working: clone(before.working) });
  const publish = !same(after.published, before.published);
  if (state.setup.drafts) await save('content_drafts', key, after.working);
  if (publish) await save('site_content', key, after.published);
  return after;
}
