(() => {
  'use strict';
  const db = window.cpsSupabase;
  const $ = id => document.getElementById(id);
  const keys = ['journal','editorial-board','editorial-policy','volumes','books','readings','videos','programs','authors'];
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
    user=current;showDashboard();await loadContent();return true;
  }
  async function loadContent(){
    const key=$('contentKey').value;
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
  $('contentKey').addEventListener('change',()=>loadContent().catch(e=>say(e.message)));
  $('reloadContent').addEventListener('click',()=>loadContent().catch(e=>say(e.message)));
  $('saveContent').addEventListener('click',async()=>{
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