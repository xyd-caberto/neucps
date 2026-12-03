/* Photograph carousel on the program pages. The pictures, their order and their
   visibility come only from the program's saved "photos" list. */
import { esc, safeUrl, emptyState } from './components.js';

/** Slides the public may see: shown, with a usable address, each picture once, in saved order. */
export function visiblePhotos(photos) {
  const seen = new Set();
  return (Array.isArray(photos) ? photos : []).filter((photo) => {
    const url = photo && !photo.hidden ? safeUrl(photo.src) : '';
    if (!url || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}

const arrow = (side, id, label, path) => `<button class="carousel-arrow carousel-arrow--${side}" id="${id}" type="button" aria-label="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg></button>`;
const noPhotos = (title, text) => `<section class="section program-photos-empty"><div class="container">${emptyState(title, text)}</div></section>`;

export function photoCarousel(program, photos) {
  if (!photos.length) return noPhotos('No photographs yet', 'Program photographs will be added here.');
  return `
    <section class="carousel program-hero" aria-roledescription="carousel" aria-label="${esc(program.title)} photographs" tabindex="0">
      <div class="carousel-track" id="programCarouselTrack">
        ${photos.map((photo, index) => {
    const settings = photo.srcSettings && Object.keys(photo.srcSettings).length ? ` data-cms-image="${esc(JSON.stringify(photo.srcSettings))}"` : '';
    return `<article class="slide${index === 0 ? ' is-active' : ''}" role="group" aria-roledescription="slide">
          <img class="slide-img" src="${esc(safeUrl(photo.src))}" alt="${esc(photo.srcSettings?.alt || photo.caption || program.title)}"${settings} ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>
        </article>`;
  }).join('')}
      </div>
      ${arrow('prev', 'programCarouselPrev', 'Previous photograph', 'm15 18-6-6 6-6')}
      ${arrow('next', 'programCarouselNext', 'Next photograph', 'm9 18 6-6-6-6')}
      <div class="carousel-controls">
        <button type="button" class="carousel-pause" id="programCarouselPause" aria-label="Pause automatic slide show"><svg class="icon-pause" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM15 5h4v14h-4z"/></svg><svg class="icon-play" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m7 4 13 8-13 8z"/></svg></button>
        <div class="carousel-dots" id="programCarouselDots" role="group" aria-label="Choose photograph"></div>
      </div>
      <div class="carousel-fade" aria-hidden="true"></div>
    </section>`;
}

/** Starts the carousel in `root`. Returns a function that stops it. */
export function mountPhotoCarousel(root) {
  const carousel = root.querySelector('.program-hero');
  if (!carousel) return undefined;
  const controls = window.cpsInitCarousel?.(carousel, 'programCarousel');

  /* A picture that cannot load leaves the rotation instead of showing as a blank slide. */
  function drop(slide) {
    if (!slide.isConnected) return;
    const slides = Array.from(carousel.querySelectorAll('.slide'));
    const gone = slides.indexOf(slide);
    const current = controls?.index() ?? 0;
    slide.remove();
    if (slides.length > 1) { controls?.refresh(gone < current ? current - 1 : current); return; }
    controls?.destroy();
    carousel.outerHTML = noPhotos('Photographs could not be loaded', 'Please check your connection and reload the page.');
  }
  carousel.querySelectorAll('.slide').forEach((slide) => {
    const img = slide.querySelector('img');
    const ready = () => slide.classList.add('is-loaded');
    if (img.complete && img.naturalWidth) ready();
    img.addEventListener('load', ready);
    img.addEventListener('error', () => { console.warn('Carousel image could not be loaded:', img.src); drop(slide); });
  });
  return () => controls?.destroy();
}
