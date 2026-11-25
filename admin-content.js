(() => {
  'use strict';
  const db = window.cpsSupabase;
  const $ = id => document.getElementById(id);
  const keys = ['homepage-hero','journal','editorial-board','editorial-policy','volumes','books','readings','videos','programs','authors'];
  let user = null;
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
    user=current;showDashboard();try{await loadContent();}catch(contentError){console.error('Could not load website content:',contentError);say(contentError.message||'Could not load website content.');}return true;
  }
  async function loadContent(){
    const key=$('contentKey').value;
    if(key==='homepage-hero'){const {data,error}=await db.from('site_content').select('content').eq('content_key',key).maybeSingle();if(error)throw error;const slides=data?.content?.slides||[];[1,2,3].forEach((n)=>{const slide=slides[n-1]||{};$('heroAlt'+n).value=slide.alt||'';$('heroStatus'+n).textContent=slide.src?'Current image saved':'Using the default homepage image';const preview=$('heroPreview'+n);if(slide.src){preview.src=slide.src;preview.hidden=false;}else preview.hidden=true;});say('Manage the three homepage hero slides here.',true);return;}
    say('Loading '+key+'…');
    const {data,error}=await db.from('site_content').select('content').eq('content_key',key).maybeSingle();
    if(error) throw error;
    if(data?.content){$('contentJson').value=JSON.stringify(data.content,null,2);say('Loaded saved Supabase content.',true);return;}
    const response=await fetch('/content/'+key+'.json',{cache:'no-cache'});
    if(!response.ok) throw new Error('Could not load the original content file ('+response.status+').');
    $('contentJson').value=JSON.stringify(await response.json(),null,2);
    say('Loaded the current website file. Save to move this collection into Supabase.',true);
  }
  $('loginForm').addEventListener('submit',async event=>{
    event.preventDefault();const button=event.currentTarget.querySelector('button[type=submit]');
    button.disabled=true;button.textContent='Signing in…';$('loginMessage').textContent='';
    try{
      const result=await Promise.race([db.auth.signInWithPassword({email:$('loginEmail').value.trim(),password:$('loginPassword').value}),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Sign-in timed out. Check your connection and try again.')),15000))]);
      if(result.error) throw result.error;await authorize();
    }catch(error){showLogin();$('loginMessage').textContent=error.message||'Sign-in failed.';}
    finally{button.disabled=false;button.textContent='Sign in';}
  });
  const signOut=async()=>{await db.auth.signOut();user=null;showLogin();$('loginPassword').value='';};
  $('adminHeaderSignOut')?.addEventListener('click',signOut);
  [1,2,3].forEach(n=>$('heroFile'+n).addEventListener('change',()=>{const file=$('heroFile'+n).files[0];if(file){const preview=$('heroPreview'+n);preview.src=URL.createObjectURL(file);preview.hidden=false;$('heroStatus'+n).textContent=file.name;}}));
  $('saveHero').addEventListener('click',async()=>{const button=$('saveHero');button.disabled=true;say('Uploading homepage images…');try{const {data:old}=await db.from('site_content').select('content').eq('content_key','homepage-hero').maybeSingle();const slides=old?.content?.slides||[];for(let n=1;n<=3;n++){const file=$('heroFile'+n).files[0];let src=slides[n-1]?.src||'';if(file){if(!file.type.startsWith('image/'))throw new Error('Please choose image files only.');if(file.size>8*1024*1024)throw new Error('Each hero image must be 8 MB or smaller.');const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';const path='homepage-hero/'+Date.now()+'-'+n+'.'+ext;const {error:uploadError}=await db.storage.from('cps-post-images').upload(path,file,{upsert:false,contentType:file.type});if(uploadError)throw uploadError;const {data}=db.storage.from('cps-post-images').getPublicUrl(path);src=data.publicUrl;}slides[n-1]={src,alt:$('heroAlt'+n).value.trim()};}const {error}=await db.from('site_content').upsert({content_key:'homepage-hero',content:{slides},updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:'content_key'});if(error)throw error;for(let n=1;n<=3;n++)$('heroStatus'+n).textContent='Saved';say('Homepage hero images saved. Refresh the homepage to see the changes.',true);}catch(error){say(error.message||'Could not save hero images.');}finally{button.disabled=false;}});
  $('contentKey').addEventListener('change',()=>loadContent().catch(e=>say(e.message)));
  $('reloadContent').addEventListener('click',()=>loadContent().catch(e=>say(e.message)));
  $('saveContent').addEventListener('click',async()=>{
    if($('contentKey').value==='homepage-hero'){say('Use the Upload and save hero images button above.');return;}
    let parsed;try{parsed=JSON.parse($('contentJson').value);}catch(error){say('Invalid JSON: '+error.message);return;}
    const key=$('contentKey').value;const button=$('saveContent');button.disabled=true;say('Saving…');
    try{
      const {error}=await db.from('site_content').upsert({content_key:key,content:parsed,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:'content_key'});
      if(error) throw error;say('Saved '+key+'. Refresh the public page to see the changes.',true);
    }catch(error){say(error.message||'Could not save content.');}
    finally{button.disabled=false;}
  });
  authorize().catch(error=>{showLogin();$('loginMessage').textContent=error.message||'Could not verify administrator access.';});
})();