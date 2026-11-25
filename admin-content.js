(() => {
  'use strict';
  const db = window.cpsSupabase;
  const $ = id => document.getElementById(id);
  let user = null;
  let currentContent = null;
  const longFields = new Set(['about','abstract','bio','body','description','intro','tagline','content','objectives','activities']);
  const humanize = value => String(value).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  const clone = value => JSON.parse(JSON.stringify(value));
  const say = (value, ok=false) => { $('contentStatus').textContent=value; $('contentStatus').classList.toggle('success',ok); };
  const showLogin = () => { $('loginPanel').hidden=false; $('contentDashboard').hidden=true; };
  const showDashboard = () => { $('loginPanel').hidden=true; $('contentDashboard').hidden=false; $('signedInAs').textContent='Signed in as '+user.email; };

  async function authorize() {
    if(!db) throw new Error('Supabase did not load. Refresh and try again.');
    const {data:{user:current},error}=await db.auth.getUser();
    if(error) throw error;
    if(!current){showLogin();return false;}
    const {data:admin,error:adminError}=await db.from('admin_users').select('user_id').eq('user_id',current.id).maybeSingle();
    if(adminError) throw adminError;
    if(!admin){await db.auth.signOut();showLogin();$('loginMessage').textContent='This account is not authorized.';return false;}
    user=current;showDashboard();
    try{await loadContent();}catch(contentError){console.error('Could not load website content:',contentError);say(contentError.message||'Could not load website content.');}
    return true;
  }

  function makeField(labelText, value, onChange, fieldName) {
    const wrap=document.createElement('div');wrap.className='content-field';
    const label=document.createElement('label');label.textContent=humanize(labelText);wrap.append(label);
    let control;
    if(typeof value==='boolean'){
      const line=document.createElement('label');line.className='content-toggle';
      control=document.createElement('input');control.type='checkbox';control.checked=value;control.addEventListener('change',()=>onChange(control.checked));
      line.append(control,document.createTextNode(' '+humanize(labelText)));wrap.replaceChildren(line);return wrap;
    }
    const isLong=longFields.has(String(fieldName||labelText).toLowerCase()) || (typeof value==='string'&&value.length>140);
    control=document.createElement(isLong?'textarea':'input');
    if(!isLong){control.type='text';control.placeholder='Enter '+humanize(labelText).toLowerCase();}
    else {control.rows= Math.max(3,Math.min(7,String(value??'').split('\n').length+1));control.placeholder='Write '+humanize(labelText).toLowerCase()+' here…';}
    control.value=value??'';
    control.addEventListener('input',()=>onChange(control.value));
    wrap.append(control);return wrap;
  }

  function renderNode(value, key, onChange, depth=0) {
    const fragment=document.createDocumentFragment();
    if(Array.isArray(value)){
      const section=document.createElement('section');section.className='content-array';
      const head=document.createElement('div');head.className='content-array-head';
      const title=document.createElement('h3');title.textContent=humanize(key);head.append(title);
      const add=document.createElement('button');add.type='button';add.className='admin-action admin-action-add';add.textContent='+ Add '+humanize(key).replace(/s$/,'');
      head.append(add);section.append(head);
      const list=document.createElement('div');list.className='content-array-list';section.append(list);
      const redraw=()=>{list.replaceChildren();value.forEach((item,index)=>{
        const card=document.createElement('div');card.className='content-item-card';
        const itemHead=document.createElement('div');itemHead.className='content-item-head';
        const itemTitle=document.createElement('strong');itemTitle.textContent=(typeof item==='object'&&item!==null?(item.title||item.name||item.label||item.number||item.id||humanize(key).replace(/s$/,'')):(humanize(key).replace(/s$/,'')+' '+(index+1)));
        itemHead.append(itemTitle);
        const remove=document.createElement('button');remove.type='button';remove.className='admin-action admin-action-remove';remove.textContent='Remove';remove.addEventListener('click',()=>{value.splice(index,1);onChange(value);redraw();});
        itemHead.append(remove);card.append(itemHead);
        const child=renderNode(item,'Item '+(index+1),updated=>{value[index]=updated;onChange(value);},depth+1);
        card.append(child);list.append(card);
      });};
      add.addEventListener('click',()=>{
        let fresh=value.length?clone(value[0]):'';
        if(typeof fresh==='object'&&fresh!==null){
          const next=value.length+1;
          for(const idKey of ['id','slug']) if(idKey in fresh){const base=String(fresh[idKey]||humanize(key).toLowerCase().replace(/\s+/g,'-')).replace(/-\d+$/,'');fresh[idKey]=base+'-'+next;}
          if('title' in fresh) fresh.title='';
          if('name' in fresh) fresh.name='';
          if('label' in fresh) fresh.label='';
          if('placeholder' in fresh) fresh.placeholder=false;
        } else fresh='';
        value.push(fresh);onChange(value);redraw();
      });
      redraw();fragment.append(section);return fragment;
    }
    if(value&&typeof value==='object'){
      const group=document.createElement('div');group.className=depth===0?'content-object content-object-root':'content-object';
      Object.entries(value).forEach(([childKey,childValue])=>{
        if(childKey==='_help')return;
        const child=renderNode(childValue,childKey,updated=>{value[childKey]=updated;onChange(value);},depth+1);
        group.append(child);
      });
      fragment.append(group);return fragment;
    }
    fragment.append(makeField(key,value,updated=>onChange(updated),key));return fragment;
  }

  function renderEditor(){
    const host=$('contentEditor');host.replaceChildren();
    if(!currentContent){host.textContent='Choose a section to begin editing.';return;}
    host.append(renderNode(currentContent,'Content',updated=>{currentContent=updated;},0));
  }

  async function loadContent(){
    const key=$('contentKey').value;
    $('collectionEditor').hidden=key==='homepage-hero'||key==='site-image-settings';
    $('heroManager').hidden=key!=='homepage-hero';
    $('imageSettingsManager').hidden=key!=='site-image-settings';
    if(key==='site-image-settings'){
      const {data,error}=await db.from('site_content').select('content').eq('content_key','site-image-settings').maybeSingle();
      if(error)throw error;
      $('siteImageFit').value=data?.content?.fit==='contain'?'contain':'cover';
      $('imageSettingsStatus').textContent='Current website-wide setting loaded.';
      return;
    }
    if(key==='homepage-hero'){
      const {data,error}=await db.from('site_content').select('content').eq('content_key',key).maybeSingle();if(error)throw error;
      const slides=data?.content?.slides||[];
      [1,2,3].forEach(n=>{const slide=slides[n-1]||{};$('heroAlt'+n).value=slide.alt||'';$('heroFit'+n).value=slide.fit==='contain'?'contain':'cover';$('heroStatus'+n).textContent=slide.src?'Current image saved':'Using the default homepage image';const preview=$('heroPreview'+n);if(slide.src){preview.src=slide.src;preview.hidden=false;}else preview.hidden=true;});
      say('Manage the three homepage hero slides here.',true);return;
    }
    say('Loading '+humanize(key)+'…');
    const {data,error}=await db.from('site_content').select('content').eq('content_key',key).maybeSingle();
    if(error)throw error;
    if(data?.content)currentContent=clone(data.content);
    else{
      const response=await fetch('/content/'+key+'.json',{cache:'no-cache'});
      if(!response.ok)throw new Error('Could not load '+key+'.json ('+response.status+').');
      currentContent=await response.json();
    }
    renderEditor();say('Ready to edit '+humanize(key)+'. Your changes are not public until you save.',true);
  }

  $('loginForm').addEventListener('submit',async event=>{
    event.preventDefault();const button=event.currentTarget.querySelector('button[type=submit]');
    button.disabled=true;button.textContent='Signing in…';$('loginMessage').textContent='';
    try{const result=await Promise.race([db.auth.signInWithPassword({email:$('loginEmail').value.trim(),password:$('loginPassword').value}),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Sign-in timed out. Check your connection and try again.')),15000))]);if(result.error)throw result.error;await authorize();}
    catch(error){showLogin();$('loginMessage').textContent=error.message||'Sign-in failed.';}
    finally{button.disabled=false;button.textContent='Sign in';}
  });
  const signOut=async()=>{await db.auth.signOut();user=null;showLogin();$('loginPassword').value='';};
  $('adminHeaderSignOut')?.addEventListener('click',signOut);

  [1,2,3].forEach(n=>$('heroFile'+n).addEventListener('change',()=>{const file=$('heroFile'+n).files[0];if(file){const preview=$('heroPreview'+n);preview.src=URL.createObjectURL(file);preview.hidden=false;$('heroStatus'+n).textContent=file.name;}}));
  $('saveHero').addEventListener('click',async()=>{
    const button=$('saveHero');button.disabled=true;say('Uploading homepage images…');
    try{const {data:old}=await db.from('site_content').select('content').eq('content_key','homepage-hero').maybeSingle();const slides=old?.content?.slides||[];
      for(let n=1;n<=3;n++){const file=$('heroFile'+n).files[0];let src=slides[n-1]?.src||'';if(file){if(!file.type.startsWith('image/'))throw new Error('Please choose image files only.');if(file.size>8*1024*1024)throw new Error('Each hero image must be 8 MB or smaller.');const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';const path='homepage-hero/'+Date.now()+'-'+n+'.'+ext;const {error:uploadError}=await db.storage.from('cps-post-images').upload(path,file,{upsert:false,contentType:file.type});if(uploadError)throw uploadError;src=db.storage.from('cps-post-images').getPublicUrl(path).data.publicUrl;}slides[n-1]={src,alt:$('heroAlt'+n).value.trim(),fit:$('heroFit'+n).value==='contain'?'contain':'cover'};}
      const {error}=await db.from('site_content').upsert({content_key:'homepage-hero',content:{slides},updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:'content_key'});if(error)throw error;
      for(let n=1;n<=3;n++)$('heroStatus'+n).textContent='Saved';say('Homepage hero images saved. Refresh the homepage to see the changes.',true);
    }catch(error){say(error.message||'Could not save hero images.');}finally{button.disabled=false;}
  });

  $('saveImageSettings').addEventListener('click',async()=>{
    const button=$('saveImageSettings');button.disabled=true;
    $('imageSettingsStatus').textContent='Saving website-wide image setting…';
    try{
      const fit=$('siteImageFit').value==='contain'?'contain':'cover';
      const {error}=await db.from('site_content').upsert({content_key:'site-image-settings',content:{fit},updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:'content_key'});
      if(error)throw error;
      $('imageSettingsStatus').textContent='Website-wide image setting saved. Refresh the public pages to see the change.';
      $('imageSettingsStatus').classList.add('success');
    }catch(error){
      $('imageSettingsStatus').textContent=error.message||'Could not save image settings.';
      $('imageSettingsStatus').classList.remove('success');
    }finally{button.disabled=false;}
  });

  $('contentKey').addEventListener('change',()=>loadContent().catch(e=>say(e.message)));
  $('reloadContent').addEventListener('click',()=>loadContent().catch(e=>say(e.message)));
  $('saveContent').addEventListener('click',async()=>{
    const key=$('contentKey').value;if(key==='homepage-hero')return;
    const button=$('saveContent');button.disabled=true;say('Saving your changes…');
    try{const {error}=await db.from('site_content').upsert({content_key:key,content:currentContent,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:'content_key'});if(error)throw error;say(humanize(key)+' saved successfully. Refresh the public page to see the updates.',true);}
    catch(error){say(error.message||'Could not save changes.');}finally{button.disabled=false;}
  });
  authorize().catch(error=>{showLogin();$('loginMessage').textContent=error.message||'Could not verify administrator access.';});
})();