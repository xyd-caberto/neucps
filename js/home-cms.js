(() => {
  'use strict';
  const db=window.cpsSupabase;
  const bulletin=document.getElementById('homeBulletinGrid');
  const eventList=document.getElementById('homeEventsList');
  if(!db||!bulletin||!eventList)return;
  const makeImage=(url,alt,settings)=>{const wrap=document.createElement('div');wrap.className='card-media';if(url){const img=document.createElement('img');img.src=url;img.alt=settings?.alt||alt||'';img.loading='lazy';if(settings&&Object.keys(settings).length)img.dataset.cmsImage=JSON.stringify(settings);wrap.append(img);}return wrap;};
  const makeBulletin=post=>{
    const card=document.createElement('article');card.className='card';
    if(post.cover_image)card.append(makeImage(post.cover_image,'',post.cover_settings));
    const body=document.createElement('div');body.className='card-body';
    const date=document.createElement('time');date.className='card-date';if(post.published_at){date.dateTime=post.published_at;date.textContent=new Date(post.published_at).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'});}
    const title=document.createElement('h3');title.textContent=post.title;if(post.pinned||post.featured){date.textContent=(post.pinned?'Pinned':'Featured')+' · '+date.textContent;}
    const desc=document.createElement('p');desc.textContent=post.excerpt||'';
    const link=document.createElement('a');link.className='card-link';link.href=post.slug?'/bulletin/'+encodeURIComponent(post.slug):'bulletin.html';link.textContent='Read More →';link.setAttribute('aria-label','Read more: '+post.title);
    body.append(date,title,desc,link);card.append(body);return card;
  };
  const makeEvent=event=>{
    const card=document.createElement('article');card.className='card event-card';
    const media=makeImage(event.cover_image,'',event.cover_settings);const badge=document.createElement('div');badge.className='date-badge';badge.setAttribute('aria-hidden','true');
    const d=new Date(event.event_date+'T12:00:00');const m=document.createElement('span');m.className='date-badge-month';m.textContent=d.toLocaleDateString(undefined,{month:'short'});const day=document.createElement('span');day.className='date-badge-day';day.textContent=d.getDate();badge.append(m,day);media.append(badge);card.append(media);
    const body=document.createElement('div');body.className='card-body';const title=document.createElement('h3');title.textContent=event.title;
    const meta=document.createElement('ul');meta.className='meta';
    const when=document.createElement('li');const time=document.createElement('time');time.dateTime=event.event_date+(event.start_time?'T'+event.start_time:'');time.textContent=d.toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'})+(event.start_time?' · '+new Date('2000-01-01T'+event.start_time).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'');when.append(time);
    const where=document.createElement('li');where.textContent=event.location||'Venue to be announced';meta.append(when,where);
    const desc=document.createElement('p');desc.textContent=event.description||'';body.append(title,meta,desc);card.append(body);return card;
  };
  async function loadHero(){
    try{
      let preview=null;
      if(new URLSearchParams(location.search).has('preview')){try{preview=JSON.parse(sessionStorage.getItem('cps-preview:homepage-hero'));}catch{}}
      const {data,error}=preview?{data:{content:preview},error:null}:await db.from('site_content').select('content').eq('content_key','homepage-hero').maybeSingle();
      if(error||!data?.content?.slides)return;
      const slides=document.querySelectorAll('#carouselTrack .slide');
      data.content.slides.forEach((item,index)=>{const img=slides[index]?.querySelector('img');if(img&&item.src){img.src=item.src;if(item.alt)img.alt=item.alt;img.style.objectFit=item.fit==='contain'?'contain':'cover';img.removeAttribute('data-placeholder');delete img.dataset.desktopSrc;window.cpsApplyImage?.(img,item.imageSettings);}});
    }catch(error){console.warn('Could not load homepage hero settings:',error);}
  }
  async function load(){
    loadHero();
    const [postsResult,eventsResult]=await Promise.all([
      db.from('posts').select('*').in('status',['published','scheduled']).order('published_at',{ascending:false}).limit(500),
      db.from('events').select('*').in('status',['published','scheduled']).gte('event_date',new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)).order('event_date',{ascending:true}).order('start_time',{ascending:true}).limit(200)
    ]);
    bulletin.replaceChildren();eventList.replaceChildren();
    const onHome=r=>window.cpsVisibility.isLive(r)&&r.show_on_home!==false;
    if(!postsResult.error)postsResult.data=postsResult.data.filter(onHome).sort(window.cpsVisibility.rank).slice(0,3);
    if(!eventsResult.error)eventsResult.data=eventsResult.data.filter(onHome).slice(0,3);
    if(postsResult.error){bulletin.textContent='Unable to load bulletins right now.';}else if(!postsResult.data.length){bulletin.textContent='No bulletins have been published yet.';}else postsResult.data.forEach(p=>bulletin.append(makeBulletin(p)));
    if(eventsResult.error){eventList.textContent='Unable to load upcoming events right now.';}else if(!eventsResult.data.length){eventList.textContent='No upcoming events have been scheduled.';}else eventsResult.data.forEach(e=>eventList.append(makeEvent(e)));
    document.dispatchEvent(new CustomEvent('cps:homepage-content-loaded'));
  }
  load();
})();