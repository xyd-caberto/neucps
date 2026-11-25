(() => {
  'use strict';
  const db = window.cpsSupabase;
  const $ = id => document.getElementById(id);
  if (!db || !$('eventForm')) return;
  let events = [];
  let month = new Date(); month.setDate(1);
  let imageUrl = null;
  let ready = false;
  const say = (text, ok=false) => { $('eventMessage').textContent=text; $('eventMessage').classList.toggle('success',ok); };
  const pad = n => String(n).padStart(2,'0');
  const localDate = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const formatTime = value => value ? new Date('2000-01-01T'+value).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}) : '';
  const prettyDate = value => new Date(value+'T12:00:00').toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'});
  async function loadEvents() {
    $('eventsAdminList').textContent='Loading events…';
    const {data,error}=await db.from('events').select('*').order('event_date',{ascending:true}).order('start_time',{ascending:true});
    if(error){$('eventsAdminList').textContent='Unable to load events: '+error.message;return;}
    events=data||[]; renderCalendar(); renderList();
  }
  function renderCalendar(){
    const host=$('eventCalendar');host.replaceChildren();
    $('calendarMonthLabel').textContent=month.toLocaleDateString(undefined,{month:'long',year:'numeric'});
    ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(day=>{const el=document.createElement('div');el.className='admin-calendar-dayname';el.textContent=day;host.append(el);});
    const first=new Date(month.getFullYear(),month.getMonth(),1);
    const offset=first.getDay();
    const count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
    const cells=Math.ceil((offset+count)/7)*7;
    const today=localDate(new Date());
    for(let i=0;i<cells;i++){
      const date=new Date(month.getFullYear(),month.getMonth(),i-offset+1);
      const key=localDate(date);const cell=document.createElement('div');cell.className='admin-calendar-cell';
      if(date.getMonth()!==month.getMonth())cell.classList.add('is-outside');
      if(key===today)cell.classList.add('is-today');
      const number=document.createElement('span');number.className='admin-calendar-number';number.textContent=date.getDate();cell.append(number);
      events.filter(e=>e.event_date===key).forEach(event=>{
        const btn=document.createElement('button');btn.type='button';btn.className='admin-calendar-event'+(event.status==='cancelled'?' is-cancelled':'');btn.textContent=event.title;btn.title=event.title+' · '+event.status;btn.addEventListener('click',()=>editEvent(event));cell.append(btn);
      });
      host.append(cell);
    }
  }
  function renderList(){
    const host=$('eventsAdminList');host.replaceChildren();
    if(!events.length){host.textContent='No events yet. Add an event using the form above.';return;}
    events.forEach(event=>{
      const row=document.createElement('article');row.className='admin-post';
      const info=document.createElement('div');info.className='admin-post-info';
      const title=document.createElement('h3');title.textContent=event.title;
      const meta=document.createElement('p');meta.textContent=prettyDate(event.event_date)+(event.start_time?' · '+formatTime(event.start_time):'')+' · '+(event.location||'No venue');
      const status=document.createElement('span');status.className='status-pill status-'+(event.status==='cancelled'?'archived':event.status);status.textContent=event.status;
      info.append(title,meta,status);
      const actions=document.createElement('div');actions.className='admin-post-actions';
      const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.addEventListener('click',()=>editEvent(event));
      const remove=document.createElement('button');remove.type='button';remove.className='danger';remove.textContent='Delete';remove.addEventListener('click',()=>deleteEvent(event));
      actions.append(edit,remove);row.append(info,actions);host.append(row);
    });
  }
  function editEvent(event){
    $('eventId').value=event.id;$('eventTitle').value=event.title;$('eventStatus').value=event.status;
    $('eventDate').value=event.event_date;$('eventStart').value=(event.start_time||'').slice(0,5);$('eventEnd').value=(event.end_time||'').slice(0,5);
    $('eventLocation').value=event.location||'';$('eventDescription').value=event.description||'';imageUrl=event.cover_image||null;
    $('eventsManager').scrollIntoView({behavior:'smooth',block:'start'});
    const preview=$('eventImagePreview');preview.replaceChildren();preview.hidden=!imageUrl;
    if(imageUrl){const img=document.createElement('img');img.src=imageUrl;img.alt='Current event cover';preview.append(img);}
    say('Editing event: '+event.title);
  }
  function resetEventForm(){
    $('eventForm').reset();$('eventId').value='';imageUrl=null;$('eventImagePreview').replaceChildren();$('eventImagePreview').hidden=true;say('');
  }
  $('eventResetBtn').addEventListener('click',resetEventForm);
  $('refreshEventsBtn').addEventListener('click',loadEvents);
  $('calendarPrev').addEventListener('click',()=>{month.setMonth(month.getMonth()-1);renderCalendar();});
  $('calendarNext').addEventListener('click',()=>{month.setMonth(month.getMonth()+1);renderCalendar();});
  $('calendarToday').addEventListener('click',()=>{month=new Date();month.setDate(1);renderCalendar();});
  $('eventImage').addEventListener('change',()=>{
    const file=$('eventImage').files[0];const host=$('eventImagePreview');host.replaceChildren();host.hidden=!file;
    if(file){const img=document.createElement('img');img.src=URL.createObjectURL(file);img.alt='Selected event cover preview';host.append(img);}
  });
  $('eventForm').addEventListener('submit',async e=>{
    e.preventDefault();const {data:{user}}=await db.auth.getUser();if(!user){say('Please sign in again.');return;}
    const title=$('eventTitle').value.trim();const date=$('eventDate').value;const file=$('eventImage').files[0];
    if(!title||!date){say('Please enter an event title and date.');return;}
    if($('eventEnd').value&&$('eventStart').value&&$('eventEnd').value<=$('eventStart').value){say('The end time must be later than the start time.');return;}
    if(file&&(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>5*1024*1024)){say('Choose a JPG, PNG, or WebP image up to 5 MB.');return;}
    say('Saving event…');let cover=imageUrl;
    if(file){const ext=file.name.split('.').pop().toLowerCase();const path=user.id+'/event-'+crypto.randomUUID()+'.'+ext;const {error}=await db.storage.from('cps-post-images').upload(path,file,{upsert:false,contentType:file.type});if(error){say('Image upload failed: '+error.message);return;}cover=db.storage.from('cps-post-images').getPublicUrl(path).data.publicUrl;}
    const record={title,event_date:date,start_time:$('eventStart').value||null,end_time:$('eventEnd').value||null,location:$('eventLocation').value.trim(),description:$('eventDescription').value.trim(),cover_image:cover,status:$('eventStatus').value,updated_at:new Date().toISOString()};
    const id=$('eventId').value;const result=id?await db.from('events').update(record).eq('id',id):await db.from('events').insert({...record,author_id:user.id});
    if(result.error){say(result.error.message);return;}
    say('Event saved successfully.',true);resetEventForm();await loadEvents();
  });
  async function deleteEvent(event){
    if(!confirm('Permanently delete "'+event.title+'"?'))return;
    const {error}=await db.from('events').delete().eq('id',event.id);if(error){say(error.message);return;}await loadEvents();
  }
  async function init(){
    const {data:{user}}=await db.auth.getUser();if(!user)return;
    const {data:admin}=await db.from('admin_users').select('user_id').eq('user_id',user.id).maybeSingle();
    if(admin){ready=true;await loadEvents();}
  }
  db.auth.onAuthStateChange(()=>{setTimeout(init,0);});
  init();
})();