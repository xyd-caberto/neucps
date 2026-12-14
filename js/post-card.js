/* Bulletin post card, shared by the homepage and the Bulletin page. */
(() => {
  'use strict';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const day = (value) => new Date(value).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });

  /* An image that cannot load leaves a quiet frame instead of a broken icon. */
  function image(url, settings, cls) {
    const wrap = el('div', cls);
    const img = el('img');
    img.src = url; img.alt = settings?.alt || ''; img.loading = 'lazy';
    if (settings && Object.keys(settings).length) img.dataset.cmsImage = JSON.stringify(settings);
    img.addEventListener('error', () => { img.remove(); wrap.classList.add('is-missing'); });
    wrap.append(img);
    return wrap;
  }

  function post(record, { lead = false, action = 'Read more' } = {}) {
    const href = record.slug ? `/bulletin/${encodeURIComponent(record.slug)}` : '';
    const card = el('article', `card card--post${lead ? ' card--featured' : ''}`);
    if (record.cover_image) card.append(image(record.cover_image, record.cover_settings, 'card-media'));
    else card.classList.add('card--plain');
    const body = el('div', 'card-body');
    const labels = el('p', 'card-labels');
    if (record.pinned || record.featured) labels.append(el('span', 'tag tag--mark', record.pinned ? 'Pinned' : 'Featured'));
    labels.append(el('span', 'tag', record.category === 'announcement' ? 'Announcement' : 'News'));
    const date = el('time', 'card-date');
    const when = record.published_at || record.publish_at;
    if (when) { date.dateTime = when; date.textContent = day(when); }
    body.append(labels, date, el('h3', '', record.title), el('p', 'card-summary', record.excerpt || ''));
    if (href) {
      const link = el('a', 'card-link', `${action} `);
      const arrow = el('span', 'arrow'); arrow.setAttribute('aria-hidden', 'true'); arrow.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'; link.append(arrow);
      link.href = href;
      link.setAttribute('aria-label', `${action}: ${record.title}`);
      body.append(link);
    }
    card.append(body);
    return card;
  }

  window.cpsCards = { post, image };
})();
