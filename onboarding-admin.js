(async()=>{'use strict';
const $=id=>document.getElementById(id),notice=(text,bad=false)=>{let e=$('notice');e.textContent=text;e.className='notice'+(bad?' error':'');};
const cfg=window.TS_CONFIG||window.TOOTHSCOUT_CONFIG;
const url=window.SUPABASE_URL||window.TS_SUPABASE_URL||cfg?.url||cfg?.supabaseUrl;
const key=window.SUPABASE_ANON_KEY||window.TS_SUPABASE_ANON_KEY||cfg?.anonKey||cfg?.supabaseAnonKey;
if(!url||!key){notice('Supabase configuration missing. See INSTALL_FIRST.md.',true);return;}
const db=window.supabase.createClient(url,key);let {data:{user}}=await db.auth.getUser();if(!user){location.replace('account.html');return;}
const admin=await db.rpc('ts_compliance_is_admin');if(admin.error||admin.data!==true){notice('Administrator access required.',true);return;}
const sections=['profile','availability','dates','experience','references','evidence','compliance'];
async function decide(id,action,note,selected){let {error}=await db.rpc('ts_onboarding_admin_decide',{p_nurse_id:id,p_action:action,p_note:note||null,p_sections:selected||[]});if(error)notice(error.message,true);else{notice('Decision saved. The nurse will see the updated status when signed in.');await load();}}
async function load(){let {data,error}=await db.from('ts_nurse_onboarding').select('nurse_id,state,submitted_at,review_note,changes_sections').in('state',['submitted','under_review','changes_required']).order('submitted_at',{ascending:false}).limit(100);let root=$('applications');root.replaceChildren();if(error){notice(error.message,true);return;}if(!data.length){root.textContent='No applications currently awaiting review.';return;}
for(const r of data){let box=document.createElement('div');box.className='stage';let title=document.createElement('h2');title.textContent=`Nurse ${r.nurse_id.slice(0,8)} · ${r.state.replaceAll('_',' ')}`;box.append(title);let meta=document.createElement('p');meta.textContent=`Submitted: ${r.submitted_at?new Date(r.submitted_at).toLocaleString():'Not recorded'}`;box.append(meta);let link=document.createElement('a');link.href=`admin.html`;link.textContent='Open Control Centre / Directory to inspect nurse profile and evidence';link.className='btn secondary';box.append(link);
let note=document.createElement('textarea');note.placeholder='Reason for changes (required when requesting changes)';box.append(note);
let p=document.createElement('p');p.textContent='Sections requiring correction:';box.append(p);let checks=[];for(let s of sections){let label=document.createElement('label');label.style.marginRight='12px';let check=document.createElement('input');check.type='checkbox';check.style.width='auto';check.value=s;label.append(check,document.createTextNode(' '+s));box.append(label);checks.push(check);}
let buttons=document.createElement('div');buttons.className='actions';for(const [text,action] of [['Start review','start_review'],['Request changes','request_changes'],['Mark approved (after existing approval)','mark_approved']]){let b=document.createElement('button');b.className='btn';b.textContent=text;b.disabled=action==='start_review'&&r.state!=='submitted'||action==='mark_approved'&&r.state==='changes_required';b.onclick=()=>decide(r.nurse_id,action,note.value,checks.filter(x=>x.checked).map(x=>x.value));buttons.append(b);}box.append(buttons);root.append(box);}}
await load();
})();
