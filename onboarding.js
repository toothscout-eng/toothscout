(async()=>{'use strict';
const $=id=>document.getElementById(id);
const notice=(text,bad=false)=>{let e=$('notice');e.textContent=text;e.className='notice'+(bad?' error':'');};
const cfg=window.TS_CONFIG||window.TOOTHSCOUT_CONFIG;
const url=window.SUPABASE_URL||window.TS_SUPABASE_URL||cfg?.url||cfg?.supabaseUrl;
const key=window.SUPABASE_ANON_KEY||window.TS_SUPABASE_ANON_KEY||cfg?.anonKey||cfg?.supabaseAnonKey;
if(!url||!key){notice('Supabase configuration not found. See INSTALL_FIRST.md for the two configuration lines.',true);return;}
const db=window.supabase.createClient(url,key);
const {data:{user},error:authError}=await db.auth.getUser();
if(authError||!user){location.replace('account.html');return;}
const {data:profile,error:pe}=await db.from('ts_profiles').select('role,review').eq('id',user.id).single();
if(pe||profile?.role!=='nurse'){notice('This page is for nurse accounts only.',true);return;}
const sections=[['profile','Profile and rates','nurse-portal.html'],['availability','Weekly availability','nurse-portal.html'],['dates','Date exceptions','nurse-portal.html'],['experience','Experience and education','nurse-portal.html'],['references','Professional references','references.html'],['evidence','Qualifications and evidence','evidence.html'],['compliance','Compliance and declarations','compliance.html']];
let state;
function render(){
 const names={draft:'Not submitted',submitted:'Submitted, awaiting review',under_review:'Under ToothScout review',changes_required:'Changes required',approved:'Approved'};
 $('status').textContent=names[state.state]||state.state;
 $('status').className='badge '+(state.state==='approved'?'good':state.state==='changes_required'?'danger':state.state==='submitted'||state.state==='under_review'?'warn':'');
 $('statusDetail').textContent=state.state==='changes_required'?(state.review_note||'Please correct the highlighted sections and resubmit.'):state.state==='approved'?'Your application is approved. You can access the full nurse portal.':state.state==='draft'?'Complete your onboarding sections and submit when ready.':'Your application is saved. We will update this status as the review progresses.';
 $('sections').replaceChildren();for(const [id,label,href] of sections){let div=document.createElement('div');div.className='stage';let strong=document.createElement('strong');strong.textContent=label;div.append(strong);if(state.changes_sections?.includes(id)){let p=document.createElement('p');p.textContent='Changes requested';p.className='badge danger';div.append(p);}let a=document.createElement('a');a.href=href;a.className='btn secondary';a.textContent='Open section';div.append(a);$('sections').append(div);}
 $('submitCard').classList.toggle('hidden',!['draft','changes_required'].includes(state.state));
 if(state.state==='approved'){let a=document.createElement('a');a.href='nurse-portal.html';a.className='btn';a.textContent='Open full nurse portal';$('statusDetail').append(' ',a);}
}
async function refresh(){let {data,error}=await db.rpc('ts_onboarding_get_or_create');if(error){notice(error.message,true);return;}state=data;render();let h=await db.from('ts_nurse_onboarding_events').select('event_type,created_at,note').eq('nurse_id',user.id).order('created_at',{ascending:false}).limit(30);$('history').replaceChildren();if(h.error){notice(h.error.message,true);return;}if(!h.data.length){let li=document.createElement('li');li.textContent='No application activity yet.';$('history').append(li);}for(let e of h.data){let li=document.createElement('li');li.textContent=`${new Date(e.created_at).toLocaleString()} · ${e.event_type.replaceAll('_',' ')}${e.note?' · '+e.note:''}`;$('history').append(li);}}
$('submit').onclick=async()=>{if(!$('confirm').checked){notice('Please confirm your application is ready before submitting.',true);return;}if(!confirm('Submit your application to ToothScout for review?'))return;$('submit').disabled=true;let {error}=await db.rpc('ts_onboarding_submit');$('submit').disabled=false;if(error)notice(error.message,true);else{notice('Application submitted. ToothScout can now review it.');await refresh();}};
await refresh();
})();
