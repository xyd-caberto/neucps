(() => {
  'use strict';
  const client = window.cpsSupabase;
  const containers = { news: document.getElementById('newsPosts'), announcement: document.getElementById('announcementPosts') };
  if (!client) { Object.values(containers).forEach(el => { if (el) el.textContent = 'Content is temporarily unavailable.'; }); return; }

  function makePost(post) {
    const article = document.createElement('article'); article.className = post.featured ? 'cms-post cms-post--featured' : 'cms-post';
    if (post.cover_image) {
      const img = document.createElement('img'); img.className = 'cms-post-image'; img.src = post.cover_image; img.alt = post.cover_settings?.alt || ''; img.loading = 'lazy';
      if (post.cover_settings && Object.keys(post.cover_settings).length) img.dataset.cmsImage = JSON.stringify(post.cover_settings);
      const frame = document.createElement('div'); frame.className = 'cms-post-media'; frame.append(img);
      article.append(frame);
    }
    const body = document.createElement('div'); body.className = 'cms-post-body';
    const date = document.createElement('p'); date.className = 'cms-post-date';
    date.textContent = post.published_at ? new Date(post.published_at).toLocaleDateString(undefined, { year:'numeric', month:'long', day:'numeric' }) : '';
    if (post.pinned || post.featured) date.textContent = `${post.pinned ? 'Pinned' : 'Featured'} · ${date.textContent}`;
    const title = document.createElement('h3'); title.textContent = post.title;
    const excerpt = document.createElement('p'); excerpt.textContent = post.excerpt || '';
    body.append(date, title, excerpt);
    if (post.slug) {
      const href = `/bulletin/${encodeURIComponent(post.slug)}`;
      const heading = document.createElement('a'); heading.href = href; heading.textContent = post.title; title.replaceChildren(heading);
      const more = document.createElement('a'); more.className = 'card-link'; more.href = href; more.textContent = 'Read article →';
      more.setAttribute('aria-label', `Read article: ${post.title}`);
      body.append(more);
    }
    article.append(body); return article;
  }

  async function load() {
    const { data, error } = await client.from('posts').select('*').in('status',['published','scheduled']).order('published_at',{ascending:false});
    if (error) {
      Object.values(containers).forEach(el => { if (el) el.textContent = 'Unable to load updates right now.'; });
      console.error('Bulletin content error:', error.message); return;
    }
    for (const [category, host] of Object.entries(containers)) {
      if (!host) continue;
      host.replaceChildren();
      const matching = (data || []).filter(post => post.category === category && window.cpsVisibility.isLive(post)).sort(window.cpsVisibility.rank);
      if (!matching.length) {
        const empty = document.createElement('div'); empty.className = 'empty-card';
        const copy = document.createElement('div');
        const heading = document.createElement('h3'); heading.textContent = category === 'news' ? 'News' : 'Announcements';
        const desc = document.createElement('p'); desc.textContent = category === 'news' ? 'News articles will be posted here.' : 'Institutional announcements will be posted here.';
        copy.append(heading, desc); empty.append(copy); host.append(empty);
      } else matching.forEach(post => host.append(makePost(post)));
    }
  }
  load();
})();
