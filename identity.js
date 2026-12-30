import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './supabase-config.js';
const db=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const form=document.getElementById('identityForm');
const message=document.getElementById('identityMessage');
const field=document.getElementById('identity');
const {data:{user},error:authError}=await db.auth.getUser();
if(authError||!user){location.replace('account.html');}else{
 const {data:profile,error:profileError}=await db.from('ts_profiles').select('role').eq('id',user.id).single();
 if(profileError||profile?.role!=='nurse'){form.hidden=true;message.textContent='This page is available to dental nurses only.';}
 else{
  const {data,error}=await db.from('ts_nurse_identity_private').select('self_description').eq('nurse_id',user.id).maybeSingle();
  if(error){message.textContent='Unable to load your preference: '+error.message;}
  else if(data?.self_description)field.value=data.self_description;
  form.addEventListener('submit',async e=>{
   e.preventDefault();const button=form.querySelector('button');button.disabled=true;message.textContent='Saving…';
   try{
    const value=field.value||null;
    const {error}=await db.from('ts_nurse_identity_private').upsert({nurse_id:user.id,self_description:value,updated_at:new Date().toISOString()},{onConflict:'nurse_id'});
    if(error)throw error;message.textContent='Preference saved securely ✓';
   }catch(error){message.textContent='Not saved: '+error.message;}finally{button.disabled=false;}
  });
 }
}
