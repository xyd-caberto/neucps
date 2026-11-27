/* Content loader – reads the JSON files in /content (cached per page load). */
const cache = new Map();

export function load(name) {
  if (!cache.has(name)) {
    cache.set(
      name,
      (async () => {
        // Admin preview: unsaved content handed over through this tab's sessionStorage.
        if (new URLSearchParams(location.search).has('preview')) {
          try {
            const draft = JSON.parse(sessionStorage.getItem(`cps-preview:${name}`));
            if (draft) return draft;
          } catch { /* fall through to published content */ }
        }
        const db = window.cpsSupabase;
        if (db) {
          try {
            const { data, error } = await db.from('site_content').select('content').eq('content_key', name).maybeSingle();
            if (!error && data?.content) return data.content;
          } catch (error) { console.warn('Using published file content for', name, error); }
        }
        return fetch(`/content/${name}.json`, { cache: 'no-cache' })
        .then((res) => {
          if (!res.ok) throw new Error(`Could not load content/${name}.json (HTTP ${res.status}).`);
          return res.json();
        });
      })().catch((err) => { cache.delete(name); throw err; })
    );
  }
  return cache.get(name);
}

/** Map of author id -> author profile (content/authors.json). */
export async function authorMap() {
  const data = await load('authors');
  return new Map(data.authors.map((a) => [a.id, a]));
}
