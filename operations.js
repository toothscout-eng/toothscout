'use strict';
(async()=>{
 const $=id=>document.getElementById(id),cfg=window.TS_OPS_CONFIG;
 const msg=(id,text)=>{$(id).textContent=text};
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
 const renderError=(id,e)=>msg(id,'Unable to load: '+(e?.message||String(e)));
 if(!cfg||!cfg.publishableKey||cfg.publishableKey.startsWith('REPLACE_')){msg('health','Setup required: add existing Supabase public key to operations-config.js. No data loaded.');return}
 if(!window.supabase){msg('health','Supabase library unavailable. Status unknown.');return}
 const db=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey);
 const {data:{user},error:authErr}=await db.auth.getUser();
 if(authErr||!user){location.replace('account.html');return}
 const {data:me,error:roleErr}=await db.from(cfg.profilesTable).select('role,review').eq('id',user.id).single();
 if(roleErr||!me||me.role!=='admin'||me.review!=='approved'){
   document.querySelector('main').replaceChildren(el('h2','Administrator access required'));return;
 }
 const safe=(v)=>v==null||v===''?'Not recorded':String(v);
 const check=async()=>{
  const t=Date.now();const {error}=await db.from(cfg.profilesTable).select('id',{count:'exact',head:true});
  const box=$('health');box.className='notice '+(error?'bad':'ok');box.textContent=error?'Database query failed; service status unknown: '+error.message:'ToothScout database query succeeded ('+(Date.now()-t)+' ms). Last checked '+new Date().toLocaleTimeString()+'. Other services NOT checked.';
 };
 const loadNurses=async()=>{
  const q=$('query').value.trim();const box=$('nurses');box.replaceChildren();
  if(q.length<2){msg('search-status','Enter at least 2 characters.');return}
  // Do not interpolate user input into PostgREST filters. Filter a bounded, admin-authorised result locally.
  const {data,error}=await db.from(cfg.profilesTable).select(cfg.profileFields.join(',')).eq('role','nurse').limit(1000);
  if(error){renderError('search-status',error);return}
  const matches=(data||[]).filter(p=>[p.full_name,p.phone,p.postcode,p.gdc_number].some(v=>String(v||'').toLowerCase().includes(q.toLowerCase()))).slice(0,30);
  msg('search-status',matches.length+' matching records shown'+((data||[]).length===1000?' (first 1000 records only)':''));
  for(const p of matches){const row=el('div',null,'record');row.append(el('strong',safe(p.full_name)),el('div','Status: '+safe(p.review)+' | Area: '+safe(p.postcode)),el('div','Phone: '+safe(p.phone)+' | GDC: '+safe(p.gdc_number)));
   if(p.phone){const a=el('a','Call');a.href='tel:'+String(p.phone).replace(/[^\d+]/g,'');row.append(a)}box.append(row)}
 };
 const date=$('date');date.value=new Date().toLocaleDateString('en-CA');
 const loadShifts=async()=>{
  $('shifts').replaceChildren();$('jobcard').textContent='Select a shift to see its stored details.';
  const {data,error}=await db.from(cfg.jobsTable).select(cfg.jobFields.join(',')).eq(cfg.jobDateColumn,date.value).limit(500);
  if(error){renderError('shift-status',error);return}
  msg('shift-status',(data||[]).length+' stored shifts on '+date.value+'. A scheduled time is not proof of attendance.');
  for(const job of data||[]){const row=el('div',null,'record');const b=el('button','View job card');b.addEventListener('click',()=>{
   const card=$('jobcard');card.replaceChildren();card.append(el('h3','Shift record '+safe(job.id)));
   for(const [k,v] of Object.entries(job))card.append(el('div',k.replaceAll('_',' ')+': '+safe(v),'details'));
   card.append(el('p','Attendance unverified unless confirmed by a separate check-in or practice-approved timesheet.','note'));
  });row.append(el('strong',safe(job.start_time)+' - '+safe(job.end_time)),el('span',' | '+safe(job.status)+' | Nurse ID: '+safe(job.nurse_id)),b);$('shifts').append(row)}
 };
 let timer; $('query').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(loadNurses,250)});
 $('prev').onclick=()=>{const d=new Date(date.value+'T12:00:00');d.setDate(d.getDate()-1);date.value=d.toLocaleDateString('en-CA');loadShifts()};
 $('next').onclick=()=>{const d=new Date(date.value+'T12:00:00');d.setDate(d.getDate()+1);date.value=d.toLocaleDateString('en-CA');loadShifts()};
 $('refresh').onclick=()=>{check();loadShifts();if($('query').value.trim().length>1)loadNurses()};date.onchange=loadShifts;
 await Promise.all([check(),loadShifts()]);setInterval(check,60000);
})();
