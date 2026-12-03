/* Content loader – reads saved content from the database, or the JSON files in /content (cached per page load). */
const cache = new Map();

/* `live` skips the cache and never substitutes the file for an unreachable database:
   the file is used only when nothing has been saved in the database yet. */
async function read(name, live) {
  // Admin preview: unsaved content handed over through this tab's sessionStorage.
  if (new URLSearchParams(location.search).has('preview')) {
    try {
      const draft = JSON.parse(sessionStorage.getItem(`cps-preview:${name}`));
      if (draft) return draft;
    } catch { /* fall through to published content */ }
  }
  const db = window.cpsSupabase;
  if (!db && live) throw new Error('The content database is unavailable.');
  if (db) {
    try {
      const { data, error } = await db.from('site_content').select('content').eq('content_key', name).maybeSingle();
      if (error) throw error;
      if (data?.content) return data.content;
    } catch (error) {
      if (live) throw new Error(`Could not load the latest content: ${error.message}`);
      console.warn('Using published file content for', name, error);
    }
  }
  const res = await fetch(`/content/${name}.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load content/${name}.json (HTTP ${res.status}).`);
  return res.json();
}

export function load(name, { live = false } = {}) {
  if (live) return read(name, true);
  if (!cache.has(name)) cache.set(name, read(name, false).catch((err) => { cache.delete(name); throw err; }));
  return cache.get(name);
}

/** Map of author id -> author profile (content/authors.json). */
export async function authorMap() {
  const data = await load('authors');
  return new Map(data.authors.map((a) => [a.id, a]));
}
