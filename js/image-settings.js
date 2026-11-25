(() => {
  'use strict';
  const db = window.cpsSupabase;
  if (!db) return;
  const apply = fit => {
    document.body.dataset.siteImageFit = fit === 'contain' ? 'contain' : 'cover';
    document.documentElement.style.setProperty('--cps-site-image-fit', fit === 'contain' ? 'contain' : 'cover');
  };
  apply('cover');
  db.from('site_content').select('content').eq('content_key','site-image-settings').maybeSingle()
    .then(({data,error}) => {
      if (error) throw error;
      apply(data?.content?.fit);
    })
    .catch(error => console.warn('Could not load website image display settings:', error));
})();
