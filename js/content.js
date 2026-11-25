/* Content loader – reads the JSON files in /content (cached per page load). */
const cache = new Map();

export function load(name) {
  if (!cache.has(name)) {
    cache.set(
      name,
      fetch(`/content/${name}.json`, { cache: 'no-cache' })
        .then((res) => {
          if (!res.ok) throw new Error(`Could not load content/${name}.json (HTTP ${res.status}).`);
          return res.json();
        })
        .catch((err) => { cache.delete(name); throw err; })
    );
  }
  return cache.get(name);
}

/** Map of author id -> author profile (content/authors.json). */
export async function authorMap() {
  const data = await load('authors');
  return new Map(data.authors.map((a) => [a.id, a]));
}
