/* Homepage: carousel slides, latest bulletins and upcoming events from the CMS. */
(() => {
  'use strict';
  const bulletin = document.getElementById('homeBulletinGrid');
  const eventList = document.getElementById('homeEventsList');
  if (!bulletin || !eventList) return;
  const db = window.cpsSupabase;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const safe = (v) => window.cpsBlocks.safeHref(v);
  const day = (value) => new Date(value).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });
  const clock = (value) => new Date(`2000-01-01T${value}`).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
  const FIRST_EVENTS = 3;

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

  /* ---------- Carousel slides ---------- */
  function slideNode(slide) {
    const node = el('article', 'slide');
    node.setAttribute('role', 'group');
    node.setAttribute('aria-roledescription', 'slide');
    if (slide.duration) node.dataset.duration = slide.duration;
    const banner = /^\/?assets\/banner\.png$/.test(slide.src);
    if (banner) node.classList.add('slide--banner');
    const img = el('img', `slide-img${banner ? ' slide-img--banner' : ''}`);
    img.src = safe(slide.src);
    img.alt = slide.imageSettings?.alt || slide.alt || '';
    if (slide.fit === 'contain') img.style.objectFit = 'contain';
    img.addEventListener('error', () => { img.remove(); node.classList.add('is-missing'); });
    node.append(img);
    window.cpsApplyImage?.(img, slide.imageSettings);
    if (slide.title) {
      const box = el('div', 'slide-text');
      const inner = el('div', 'hero-content');
      inner.append(el('h2', 'hero-title', slide.title));
      if (slide.text) inner.append(el('p', 'hero-tagline', slide.text));
      const href = safe(slide.buttonLink);
      if (slide.buttonLabel && href) { const a = el('a', 'btn-hero', slide.buttonLabel); a.href = href; inner.append(a); }
      box.append(inner);
      node.append(box);
    }
    return node;
  }

  function applyHero(doc) {
    const carousel = document.querySelector('.carousel');
    const track = document.getElementById('carouselTrack');
    if (!carousel || !track || !Array.isArray(doc?.slides)) return;
    if (doc.version === 2) {
      const slides = doc.slides.filter((s) => s && !s.hidden && safe(s.src));
      if (!slides.length) return; // keep the built-in slides
      carousel.dataset.interval = doc.interval || '';
      carousel.dataset.autoplay = doc.autoplayOff ? 'off' : '';
      track.replaceChildren(...slides.map(slideNode));
    } else {
      // Banners saved before slides could be added or removed: three fixed positions.
      const nodes = track.querySelectorAll('.slide');
      doc.slides.forEach((item, index) => {
        const img = nodes[index]?.querySelector('img');
        if (!img || !item.src) return;
        img.src = item.src; if (item.alt) img.alt = item.alt;
        img.style.objectFit = item.fit === 'contain' ? 'contain' : 'cover';
        img.removeAttribute('data-placeholder'); delete img.dataset.desktopSrc;
        window.cpsApplyImage?.(img, item.imageSettings);
      });
    }
    document.dispatchEvent(new CustomEvent('cps:slides-changed'));
  }

  async function loadHero() {
    try {
      let preview = null;
      if (new URLSearchParams(location.search).has('preview')) { try { preview = JSON.parse(sessionStorage.getItem('cps-preview:homepage-hero')); } catch { /* published banner */ } }
      if (preview) { applyHero(preview); return; }
      const { data, error } = await db.from('site_content').select('content').eq('content_key', 'homepage-hero').maybeSingle();
      if (!error) applyHero(data?.content);
    } catch (error) { console.warn('Could not load homepage banner settings:', error); }
  }

  /* ---------- Bulletin ---------- */
  function postCard(post, lead) {
    const href = post.slug ? `/bulletin/${encodeURIComponent(post.slug)}` : '/bulletin.html';
    const card = el('article', `card card--link card--post${lead ? ' card--featured' : ''}`);
    if (post.cover_image) card.append(image(post.cover_image, post.cover_settings, 'card-media'));
    else if (lead) card.classList.add('card--plain');
    const body = el('div', 'card-body');
    const labels = el('p', 'card-labels');
    if (post.pinned || post.featured) labels.append(el('span', 'tag tag--mark', post.pinned ? 'Pinned' : 'Featured'));
    labels.append(el('span', 'tag', post.category === 'announcement' ? 'Announcement' : 'News'));
    const date = el('time', 'card-date');
    const when = post.published_at || post.publish_at;
    if (when) { date.dateTime = when; date.textContent = day(when); }
    const link = el('a', 'card-link', 'Read more ');
    const arrow = el('span', '', '→'); arrow.setAttribute('aria-hidden', 'true'); link.append(arrow);
    link.href = href;
    link.setAttribute('aria-label', `Read more: ${post.title}`);
    body.append(labels, date, el('h3', '', post.title), el('p', 'card-summary', post.excerpt || ''), link);
    card.append(body);
    return card;
  }

  /* ---------- Events ---------- */
  function eventCard(event) {
    const card = el('article', 'event');
    card.id = `event-${event.id}`;
    const date = new Date(`${event.event_date}T12:00:00`);
    const badge = el('div', 'event-date'); badge.setAttribute('aria-hidden', 'true');
    badge.append(el('span', 'event-date__month', date.toLocaleDateString('en-PH', { month: 'short' })), el('span', 'event-date__day', String(date.getDate())));
    const body = el('div', 'event-body');
    body.append(el('h3', '', event.title));
    const meta = el('ul', 'event-meta');
    const when = el('li'); const time = el('time');
    time.dateTime = event.event_date + (event.start_time ? `T${event.start_time}` : '');
    time.textContent = day(date) + (event.start_time ? ` · ${clock(event.start_time)}${event.end_time ? `–${clock(event.end_time)}` : ''}` : '');
    when.append(time);
    meta.append(when, el('li', '', event.location || 'Venue to be announced'));
    body.append(meta);
    if (event.description || event.cover_image) {
      const details = el('details', 'event-details');
      const summary = el('summary', '', 'Details');
      summary.setAttribute('aria-label', `Details: ${event.title}`);
      details.append(summary);
      if (event.cover_image) details.append(image(event.cover_image, event.cover_settings, 'event-image'));
      if (event.description) details.append(el('p', '', event.description));
      body.append(details);
    }
    card.append(badge, body);
    return card;
  }

  /* ---------- Loading, empty and error states ---------- */
  function message(host, text, retry) {
    const note = el('div', 'empty-note');
    note.append(el('p', '', text));
    if (retry) { const b = el('button', 'chip', 'Try again'); b.type = 'button'; b.addEventListener('click', retry); note.append(b); }
    host.replaceChildren(note);
  }
  function placeholders(host, count, cls) {
    const items = Array.from({ length: count }, () => { const n = el('div', cls); n.setAttribute('aria-hidden', 'true'); return n; });
    const status = el('p', 'visually-hidden', 'Loading…'); status.setAttribute('role', 'status');
    host.replaceChildren(status, ...items);
  }

  const onHome = (r) => window.cpsVisibility.isLive(r) && r.show_on_home !== false;
  const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  async function loadBulletin() {
    placeholders(bulletin, 3, 'skeleton skeleton--card');
    try {
      if (!db) throw new Error('unavailable');
      const { data, error } = await db.from('posts').select('*').in('status', ['published', 'scheduled']).order('published_at', { ascending: false }).limit(500);
      if (error) throw error;
      const posts = data.filter(onHome).sort(window.cpsVisibility.rank).slice(0, 3);
      if (!posts.length) message(bulletin, 'No bulletins have been published yet.');
      else bulletin.replaceChildren(...posts.map((p, i) => postCard(p, i === 0)));
    } catch { message(bulletin, 'Unable to load bulletins right now.', loadBulletin); }
  }

  async function loadEvents() {
    placeholders(eventList, 3, 'skeleton skeleton--event');
    document.getElementById('eventsMore')?.remove();
    try {
      if (!db) throw new Error('unavailable');
      const { data, error } = await db.from('events').select('*').in('status', ['published', 'scheduled']).gte('event_date', today()).order('event_date', { ascending: true }).order('start_time', { ascending: true }).limit(200);
      if (error) throw error;
      const events = data.filter(onHome);
      if (!events.length) { message(eventList, 'No upcoming events have been scheduled.'); return; }
      const cards = events.map(eventCard);
      cards.slice(FIRST_EVENTS).forEach((c) => { c.hidden = true; });
      eventList.replaceChildren(...cards);
      if (cards.length > FIRST_EVENTS) {
        const more = el('button', 'events-more'); more.type = 'button'; more.id = 'eventsMore';
        const show = (all) => {
          cards.slice(FIRST_EVENTS).forEach((c) => { c.hidden = !all; });
          more.setAttribute('aria-expanded', String(all));
          more.textContent = all ? 'Show fewer events' : `Show all ${cards.length} upcoming events`;
        };
        more.addEventListener('click', () => show(more.getAttribute('aria-expanded') !== 'true'));
        eventList.after(more);
        show(false);
        cards.showAll = () => show(true);
      }
      openLinked(cards);
      onHashChange = () => openLinked(cards);
    } catch { message(eventList, 'Unable to load upcoming events right now.', loadEvents); }
  }

  /* A link such as /#event-123 (from search) opens that event. */
  let onHashChange = null;
  function openLinked(cards) {
    const card = cards.find((c) => `#${c.id}` === location.hash);
    if (!card) return;
    if (card.hidden) cards.showAll?.();
    const details = card.querySelector('details');
    if (details) details.open = true;
    card.classList.add('is-linked');
    card.scrollIntoView({ block: 'center' });
  }
  window.addEventListener('hashchange', () => onHashChange?.());

  if (db) loadHero();
  loadBulletin();
  loadEvents();
})();
