// ToothScout section-review experience, integrated with existing admin and wizard.
const KEYS=['personal','professional','availability','references','documents','payment'];
const NAMES=['About You','Professional Profile','Availability and Travel','Professional References','Evidence and Documents','Payment Details'];
const LABEL=Object.fromEntries(KEYS.map((k,i)=>[k,NAMES[i]]));
const TONES={not_reviewed:'Not reviewed',in_review:'In review',accepted:'Accepted',amend:'Amendments required',rejected:'Rejected',awaiting_nurse:'Awaiting nurse',resubmitted:'Resubmitted'};
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
async function rpc(db,name,args){const {data,error}=await db.rpc(name,args);if(error)throw error;return data}
async function adminRows(db,nurse){const {data,error}=await db.rpc('ts_admin_section_list',{p_nurse:nurse});if(error)throw error;return data||[]}
export async function mountAdminCorrections({db,nurse,refresh}){
 const main=document.querySelector('.ts-review-main');if(!main)return;
 main.querySelectorAll('.tc-admin').forEach(x=>x.remove());
 const aside=document.querySelector('.ts-review-aside');if(aside)aside.remove();
 const old=main.querySelector('.ts-stage-track');if(old)old.remove();
 main.querySelectorAll('.ts-section-feedback').forEach(x=>x.remove());
 const root=make('section','tc-workspace tc-admin');root.append(make('h2','','Section-by-section application review'),make('p','','Record a decision and optional comment in each section. Publish amendments together when ready.'));
 main.prepend(root);
 try{
 const rows=await adminRows(db,nurse),map=new Map(rows.map(r=>[r.section_key,r]));
 const sections=[...main.querySelectorAll('.ts-review-section')];
 const notice=make('p','tc-message','');notice.setAttribute('role','status');root.append(notice);
 const setNotice=(s,bad=false)=>{notice.textContent=s;notice.classList.toggle('tc-error',bad)};
 for(let i=0;i<Math.min(6,sections.length);i++){
  const key=KEYS[i],section=sections[i],r=map.get(key)||{status:'not_reviewed',comment:''};
  const summary=section.querySelector('summary');if(!summary)continue;
  summary.querySelectorAll('.tc-light').forEach(x=>x.remove());
  const badge=make('span','tc-light tc-'+r.status,TONES[r.status]||'Not reviewed');summary.append(badge);
  const controls=make('div','tc-section-controls');
  const label=make('label','','Review decision');const select=make('select');
  for(const [v,t] of [['not_reviewed','Not reviewed'],['in_review','In review'],['accepted','Accepted'],['amend','Amend, refer to comments'],['rejected','Rejected']]){const o=make('option','',t);o.value=v;select.append(o)}
  select.value=['awaiting_nurse','resubmitted'].includes(r.status)?'in_review':r.status;
  label.append(select);
  const commentLabel=make('label','','Comments for this section');const textarea=make('textarea');textarea.placeholder='Specific feedback or amendment instructions';textarea.value=r.comment||'';commentLabel.append(textarea);
  const save=make('button','tc-button','Save section decision');save.type='button';
  save.onclick=async()=>{save.disabled=true;try{await rpc(db,'ts_admin_section_decide',{p_nurse:nurse,p_section:key,p_status:select.value,p_comment:textarea.value.trim()||null});setNotice(LABEL[key]+' decision saved.');await refresh()}catch(e){setNotice(e.message,true)}finally{save.disabled=false}};
  controls.append(label,commentLabel,save);section.querySelector('.ts-review-body')?.append(controls);
 }
 const actions=make('div','tc-final-actions');
 const publish=make('button','tc-button','Send all amendment feedback to nurse');publish.type='button';publish.onclick=async()=>{publish.disabled=true;try{await rpc(db,'ts_admin_publish_section_amendments',{p_nurse:nurse});setNotice('Amendments published and recorded. Check email delivery separately.');await refresh()}catch(e){setNotice(e.message,true)}finally{publish.disabled=false}};
 const approved=rows.filter(r=>r.status==='accepted').length===6;
 const approve=make('button','tc-button tc-approve','Approve nurse onboarding');approve.type='button';approve.disabled=!approved;
 approve.title=approved?'Existing Supabase compliance safeguards will also be checked':'Accept all six sections first';
 approve.onclick=async()=>{if(!confirm('Approve this nurse after all required compliance checks?'))return;approve.disabled=true;try{await rpc(db,'ts_admin_final_section_approval',{p_nurse:nurse});await refresh()}catch(e){setNotice(e.message,true);approve.disabled=false}};
 const count=make('p','',rows.filter(r=>r.status==='accepted').length+' of 6 sections accepted');
 actions.append(publish,count,approve);root.append(actions);
 }catch(e){root.append(make('p','tc-message tc-error','Review controls unavailable: '+e.message))}
}
export async function mountNurseCorrections({db,nurse,status}){
 const panel=document.querySelector('#panel');if(!panel)return;
 panel.querySelectorAll('.tc-nurse').forEach(x=>x.remove());
 const root=make('section','tc-workspace tc-nurse');root.append(make('h2','','Your ToothScout review feedback'));
 panel.append(root);
 try{const rows=await rpc(db,'ts_nurse_section_feedback',{});
  if(!rows?.length){root.append(make('p','','No published section comments are available. Your original application remains unchanged.'));return}
  for(const r of rows){const card=make('article','tc-item');card.append(make('span','tc-light tc-'+r.status,TONES[r.status]||r.status),make('h3','',LABEL[r.section_key]||r.section_key));
   if(r.comment)card.append(make('p','tc-instruction',r.comment));
   if(r.status==='awaiting_nurse'||r.status==='rejected')card.append(make('p','','ToothScout has requested an update. Please use the correction controls below once the requested items are available.'));
   root.append(card)}
 }catch(e){root.append(make('p','tc-message tc-error','Feedback could not be loaded: '+e.message))}
}
export async function enhanceNurseTracker({db,nurse,status}){
 const card=document.querySelector('.ts-track-card');if(!card)return;
 const dots=card.querySelectorAll('.ts-track-dot');dots.forEach(d=>d.classList.add('tc-round-dot'));
 if(status==='changes_required'){const hero=card.querySelector('.ts-track-hero p');if(hero)hero.textContent='Please read the section feedback below. Your original application is preserved.'}
}
