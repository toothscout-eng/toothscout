import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';
const $=id=>document.getElementById(id), hide=(id,on)=>$(id).classList.toggle('ts-hide',!on);
const msg=(text,error=false)=>{const el=$('message');el.textContent=text;el.classList.toggle('ts-error',error)};
const safe=(s)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
if(!SUPABASE_URL.startsWith('https://')||SUPABASE_PUBLISHABLE_KEY.startsWith('REPLACE_')){
 msg('Setup needed: enter your Supabase project URL and publishable key in supabase-config.js.');
 throw Error('Supabase configuration missing');
}
const db=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);let user=null,profile=null,recovering=false;
const rpc=async(name,args)=>{const {data,error}=await db.rpc(name,args);if(error)throw error;return data};
async function ensureProfile(){
 let {data,error}=await db.from('ts_profiles').select('*').eq('id',user.id).maybeSingle();if(error)throw error;
 if(!data){const m=user.user_metadata||{};if(!['nurse','practice'].includes(m.ts_role))throw Error('No profile found. Contact ToothScout support.');
 await rpc('ts_signup_profile',{p_role:m.ts_role,p_name:m.ts_name,p_org:m.ts_org||null,p_phone:m.ts_phone||null,p_postcode:m.ts_postcode||null});
 ({data,error}=await db.from('ts_profiles').select('*').eq('id',user.id).single());if(error)throw error;
 }profile=data;
}
async function refresh(){
 if(recovering)return;
try {
  const { data: { session }, error } = await db.auth.getSession();
  if (error) throw error;
  const u = session?.user ?? null;
  user = u;
 hide('auth-area',!u);hide('dashboard',!!u);hide('reset-area',false);
 if(!u){msg('Register or sign in to continue.');return}
 await ensureProfile();
 if(profile.role==='admin' && profile.review==='approved'){window.location.replace('admin.html');return;}
 if(profile.role==='nurse'){window.location.replace('nurse-portal.html');return;}
 $('welcome').textContent='Hello, '+profile.full_name;$('badge').textContent=profile.role+' • '+profile.review;
 msg(profile.review==='approved'?'Your account is approved.':'Your account is awaiting ToothScout review. You can sign in, but cannot book or publish until approved.');
 await renderWork();
 }catch(e){msg(e.message,true)}
}
const button=(text,action,id)=>`<button type="button" class="btn" data-action="${action}" data-id="${safe(id)}">${safe(text)}</button>`;
const card=(body)=>`<article class="ts-card">${body}</article>`;
async function renderWork(){let html='';
 if(profile.role==='practice'){
  html='<h3>Post a shift</h3>';
  if(profile.review==='approved')html+=`<form id="job" class="ts-card"><div class="ts-grid"><label>Shift title<input name="title" required minlength="3"></label><label>Location<input name="location" required></label><label>Date<input name="date" type="date" required></label><label>Start<input name="start" type="time" required></label><label>Finish<input name="end" type="time" required></label><label>Hourly rate (£)<input name="rate" type="number" step="0.01" min="1" max="999" required></label></div><label>Skills, systems and requirements<textarea name="requirements"></textarea></label><button class="btn">Submit for ToothScout approval</button></form>`;
  const {data:jobs,error}=await db.from('ts_jobs').select('*').eq('practice_id',user.id).order('created_at',{ascending:false});if(error)throw error;
  html+='<h3>My shifts</h3>'+(!jobs.length?'<p>No shifts yet.</p>':'');
  for(const j of jobs){const {data:apps,error:e}=await db.from('ts_applications').select('*').eq('job_id',j.id);if(e)throw e;
   html+=card(`<b>${safe(j.title)}</b> • ${safe(j.shift_date)} • ${safe(j.location)} <span class="ts-pill">${safe(j.status)}</span>`+
    apps.map(a=>`<p>Candidate reference ${safe(a.nurse_id.slice(0,8))} • ${safe(a.status)} ${a.status==='proposed'?button('Select this candidate','select',a.id):''}</p>`).join(''));
  }
 }else if(profile.role==='nurse'){
  const {data:jobs,error}=await db.from('ts_jobs').select('*').eq('status','published').gte('shift_date',new Date().toISOString().slice(0,10)).order('shift_date');if(error)throw error;
  const {data:apps,error:e}=await db.from('ts_applications').select('*').eq('nurse_id',user.id);if(e)throw e;
  const applied=new Map(apps.map(a=>[a.job_id,a.status]));
  html='<h3>Available shifts</h3>'+(jobs.length?'':'<p>No published shifts at present.</p>');
  for(const j of jobs)html+=card(`<b>${safe(j.title)}</b><p>${safe(j.shift_date)} • ${safe(j.starts)}–${safe(j.ends)} • ${safe(j.location)} • £${safe(j.rate)}/hour</p><p>${safe(j.requirements)}</p>`+(applied.has(j.id)?`<span class="ts-pill">${safe(applied.get(j.id))}</span>`:profile.review==='approved'?button('Express interest','apply',j.id):'<span class="ts-muted">Approval required to express interest</span>'));
 }else if(profile.role==='admin'){
  const [pr,jb,ap]=await Promise.all([db.from('ts_profiles').select('*').order('created_at',{ascending:false}),db.from('ts_jobs').select('*').order('created_at',{ascending:false}),db.from('ts_applications').select('*').order('created_at',{ascending:false})]);
  for(const r of [pr,jb,ap])if(r.error)throw r.error;
  html='<h3>Account approvals</h3>'+pr.data.filter(p=>p.role!=='admin').map(p=>card(`<b>${safe(p.full_name)}</b> • ${safe(p.organisation||p.role)} • ${safe(p.review)} ${p.review==='pending'?button('Approve','approve',p.id)+button('Reject','reject',p.id):''}`)).join('');
  html+='<h3>Jobs</h3>'+jb.data.map(j=>card(`<b>${safe(j.title)}</b> • ${safe(j.shift_date)} • ${safe(j.status)} ${j.status==='pending'?button('Publish','publish',j.id):''}${j.status==='published'&&ap.data.some(a=>a.job_id===j.id&&a.status==='selected')?button('Confirm booking','confirm',j.id):''}`)).join('');
  html+='<h3>Expressions of interest</h3>'+ap.data.map(a=>card(`Job ${safe(a.job_id.slice(0,8))} • Nurse ${safe(a.nurse_id.slice(0,8))} • ${safe(a.status)} ${a.status==='interested'?button('Propose to practice','propose',a.id):''}`)).join('');
 }
 $('work').innerHTML=html;
}
const submit=async(form,handler)=>{const btn=form.querySelector('button[type=submit],button:not([type])');if(btn)btn.disabled=true;try{await handler(new FormData(form));}catch(e){msg(e.message,true)}finally{if(btn)btn.disabled=false}};
$('register').addEventListener('submit',e=>{e.preventDefault();submit(e.currentTarget,async f=>{
 const {error}=await db.auth.signUp({email:f.get('email'),password:f.get('password'),options:{emailRedirectTo:new URL('account.html',location.href).href,data:{ts_role:f.get('role'),ts_name:f.get('name'),ts_org:f.get('org'),ts_phone:f.get('phone'),ts_postcode:f.get('postcode')}}});if(error)throw error;msg('Check your email for the confirmation link. After confirmation, sign in to finish creating your pending account.');
})});
$('login').addEventListener('submit',e=>{e.preventDefault();submit(e.currentTarget,async f=>{const {error}=await db.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(error)throw error;await refresh()})});
$('forgot').addEventListener('click',async()=>{const email=$('login').elements.email.value;if(!email)return msg('Enter your email in the login form first.',true);const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:new URL('account.html',location.href).href});msg(error?error.message:'If the email is registered, a reset link will be sent.',!!error)});
$('reset').addEventListener('submit',e=>{e.preventDefault();submit(e.currentTarget,async f=>{const {error}=await db.auth.updateUser({password:f.get('password')});if(error)throw error;recovering=false;msg('Password updated.');hide('reset-area',false);await refresh()})});
$('logout').addEventListener('click',async()=>{await db.auth.signOut();await refresh()});
$('work').addEventListener('submit',e=>{if(e.target.id!=='job')return;e.preventDefault();submit(e.target,async f=>{await rpc('ts_post_job',{p_title:f.get('title'),p_location:f.get('location'),p_date:f.get('date'),p_start:f.get('start'),p_end:f.get('end'),p_rate:Number(f.get('rate')),p_requirements:f.get('requirements')});msg('Shift submitted for ToothScout review.');await renderWork()})});
$('work').addEventListener('click',async e=>{const b=e.target.closest('button[data-action]');if(!b)return;b.disabled=true;try{const id=b.dataset.id;const calls={apply:['ts_apply',{p_job:id}],select:['ts_practice_select',{p_application:id}],approve:['ts_admin_review',{p_user:id,p_review:'approved'}],reject:['ts_admin_review',{p_user:id,p_review:'rejected'}],publish:['ts_admin_publish',{p_job:id}],propose:['ts_admin_propose',{p_application:id}],confirm:['ts_admin_confirm',{p_job:id}]};const [fn,args]=calls[b.dataset.action];await rpc(fn,args);msg('Action recorded. ToothScout remains responsible for final booking confirmation.');await renderWork()}catch(err){msg(err.message,true)}finally{b.disabled=false}});
db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){recovering=true;hide('auth-area',false);hide('dashboard',false);hide('reset-area',true);msg('Enter your new password.')}});
await refresh();
