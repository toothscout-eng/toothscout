// ToothScout section-review experience, integrated with existing admin and wizard.
const KEYS=['personal','professional','availability','references','documents','payment'];
const NAMES=['About You','Professional Profile','Availability and Travel','Professional References','Evidence and Documents','Payment Details'];
const LABEL=Object.fromEntries(KEYS.map((k,i)=>[k,NAMES[i]]));
const TONES={not_reviewed:'Not reviewed',in_review:'In review',accepted:'Accepted',amend:'Amendments required',rejected:'Rejected',awaiting_nurse:'Awaiting nurse',resubmitted:'Resubmitted, awaiting review'};
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
async function rpc(db,name,args){const {data,error}=await db.rpc(name,args);if(error)throw error;return data}
async function adminRows(db,nurse){const {data,error}=await db.rpc('ts_admin_section_list',{p_nurse:nurse});if(error)throw error;return data||[]}

async function sectionThread(db,nurse,key,admin){
 const box=make('div','tc-thread');box.append(make('h4','','Section correspondence'));
 const list=make('div','tc-thread-list');box.append(list);
 const reload=async()=>{list.replaceChildren();try{const rows=await rpc(db,'ts_section_messages',{p_nurse:nurse,p_section:key});for(const m of rows||[]){const item=make('article','tc-thread-item tc-from-'+m.sender_role);item.append(make('strong','',m.sender_role==='admin'?'ToothScout':'Nurse'),make('small','',new Date(m.created_at).toLocaleString('en-GB')),make('p','',m.body));list.append(item)}if(!rows?.length)list.append(make('p','','No messages in this section yet.'))}catch(e){list.append(make('p','tc-error','Messages unavailable: '+e.message))}};
 const input=make('textarea');input.maxLength=5000;input.placeholder=admin?'Write a message to the nurse':'Write a message to ToothScout';input.setAttribute('aria-label','New section message');
 const send=make('button','tc-button','Send message');send.type='button';const result=make('p','tc-message','');
 send.onclick=async()=>{send.disabled=true;try{await rpc(db,'ts_section_send_message',{p_nurse:nurse,p_section:key,p_body:input.value});input.value='';result.textContent='Message saved to this section.';await reload()}catch(e){result.textContent='Not sent: '+e.message}finally{send.disabled=false}};
 box.append(input,send,result);await reload();return box;
}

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
  for(const [v,t] of [['not_reviewed','Not reviewed'],['in_review','In review'],['accepted','Accepted'],['amend','Amendments required from nurse'],['rejected','Rejected']]){const o=make('option','',t);o.value=v;select.append(o)}
  select.value=['awaiting_nurse','resubmitted'].includes(r.status)?'in_review':r.status;
  label.append(select);
  const commentLabel=make('label','','Comments for this section');const textarea=make('textarea');textarea.placeholder='Specific feedback or amendment instructions';textarea.value=r.status==='resubmitted'?'':(r.comment||'');commentLabel.append(textarea);
  const save=make('button','tc-button','Save section decision');save.type='button';
  save.onclick=async()=>{save.disabled=true;try{await rpc(db,'ts_admin_section_decide',{p_nurse:nurse,p_section:key,p_status:select.value,p_comment:textarea.value.trim()||null});if(select.value==='amend'){await rpc(db,'ts_admin_publish_section_amendments',{p_nurse:nurse});}setNotice(LABEL[key]+(select.value==='amend'?' amendment saved and published.':' decision saved.'));await refresh()}catch(e){setNotice(e.message,true)}finally{save.disabled=false}};
  controls.append(label,commentLabel,save);section.querySelector('.ts-review-body')?.append(controls);section.querySelector('.ts-review-body')?.append(await sectionThread(db,nurse,key,true));
 }
 const actions=make('div','tc-final-actions');
 const publish=make('button','tc-button','Send all amendment feedback to nurse');publish.type='button';publish.onclick=async()=>{publish.disabled=true;try{await rpc(db,'ts_admin_publish_section_amendments',{p_nurse:nurse});setNotice('Amendments published and recorded. Check email delivery separately.');await refresh()}catch(e){setNotice(e.message,true)}finally{publish.disabled=false}};
 const approved=rows.filter(r=>r.status==='accepted').length===6;
 const approve=make('button','tc-button tc-approve','Approve nurse onboarding');approve.type='button';approve.disabled=!approved;
 approve.title=approved?'Existing Supabase compliance safeguards will also be checked':'Accept all six sections first';
 approve.onclick=async()=>{if(!confirm('Approve this nurse after all required compliance checks?'))return;approve.disabled=true;try{await rpc(db,'ts_admin_final_section_approval',{p_nurse:nurse});await refresh()}catch(e){setNotice(e.message,true);approve.disabled=false}};
 const count=make('p','',rows.filter(r=>r.status==='accepted').length+' of 6 sections accepted');
 actions.append(count,approve);root.append(actions);
 }catch(e){root.append(make('p','tc-message tc-error','Review controls unavailable: '+e.message))}
}
const EDIT_FIELDS={
 personal:[['first_name','First name'],['last_name','Last name'],['email','Email'],['phone','Telephone'],['address_line1','Address line 1'],['address_line2','Address line 2'],['address_town','Town or city'],['address_county','County'],['postcode','Postcode']],
 professional:[['gdc','GDC number'],['experience','Years of experience'],['software','Software'],['specialisms','Specialisms'],['reception_willing','Reception duties']],
 availability:[['days','Working days'],['radius','Travel radius (miles)'],['transport','Transport options']],
 references:[
 ['ref1_practice','Dental practice or organisation'],['ref1_location','Practice location'],['ref1_nurse_role','Your position at this practice'],['ref1_name','Referee full name'],['ref1_role','Referee position / job title'],['ref1_email','Referee email'],['ref1_phone','Referee telephone'],['ref1_from','Employment start date'],['ref1_until','Employment end date'],
 ['ref2_practice','Dental practice or organisation'],['ref2_location','Practice location'],['ref2_nurse_role','Your position at this practice'],['ref2_name','Referee full name'],['ref2_role','Referee position / job title'],['ref2_email','Referee email'],['ref2_phone','Referee telephone'],['ref2_from','Employment start date'],['ref2_until','Employment end date']]

};
export async function mountNurseCorrections({db,nurse,status}){
 const panel=document.querySelector('#panel');if(!panel)return;
 panel.querySelectorAll('.tc-nurse').forEach(x=>x.remove());
 const root=make('section','tc-workspace tc-nurse');root.append(make('h2','','Your ToothScout review feedback'));panel.append(root);
 const notice=make('p','tc-message','');notice.setAttribute('role','status');root.append(notice);
 try{
  const rows=await rpc(db,'ts_nurse_section_feedback',{});
  const state=await rpc(db,'ts_nurse_correction_load',{});
  const open=rows.filter(r=>r.status==='awaiting_nurse');
  if(!rows.length){root.append(make('p','','No published section comments are available.'));return}
  const forms=[];
  for(const r of rows){
   const card=make('article','tc-item');card.append(make('span','tc-light tc-'+r.status,TONES[r.status]||r.status),make('h3','',LABEL[r.section_key]||r.section_key));
   if(r.comment && r.status==='awaiting_nurse'){const note=make('aside','tc-instruction');note.append(make('strong','','ToothScout comment: What you need to correct'),make('p','',r.comment));card.append(note)}
   if(r.status==='awaiting_nurse'){
    const fields=EDIT_FIELDS[r.section_key];
    if(!fields){card.append(make('p','','For evidence replacements, contact ToothScout for a specific document request. Existing files are preserved.'));root.append(card);if(r.status!=='accepted')card.append(await sectionThread(db,nurse,r.section_key,false));continue}
    const form=make('form','tc-edit-form');const inputs=[];let refGroup=null;
    for(const [key,label] of fields){
     if(r.section_key==='references' && /^ref[12]_/.test(key)){
      const number=key.slice(3,4);
      if(!refGroup || refGroup.dataset.reference!==number){refGroup=make('fieldset','tc-ref-card');refGroup.dataset.reference=number;refGroup.append(make('legend','','Professional Reference '+number));form.append(refGroup)}
     }
     const wrap=make('label','tc-field');wrap.append(make('span','',label));const input=make('input','tc-input');input.type=/^ref[12]_(from|until)$/.test(key)?'month':(key.includes('email')?'email':'text');input.name=key;
     const val=(state?.drafts?.[r.section_key]||{})[key] ?? (state?.answers||{})[key] ?? '';
     input.value=Array.isArray(val)?val.join(', '):String(val);
     if(r.section_key==='availability' && ['days','radius','transport'].includes(key)){
       input.type='hidden';wrap.append(input);
       if(key==='days'||key==='transport'){
         const options=key==='days'?['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']:['Car','Motorcycle','Public transport','Cycling','Walking','Other'];
         const choices=make('div','tc-choice-row');
         const selected=()=>input.value.split(',').map(x=>x.trim()).filter(Boolean);
         const update=()=>{choices.querySelectorAll('button').forEach(btn=>{const on=selected().includes(btn.dataset.choice);btn.classList.toggle('tc-selected',on);btn.setAttribute('aria-pressed',String(on))})};
         for(const opt of options){const btn=make('button','tc-choice',opt);btn.type='button';btn.dataset.choice=opt;btn.addEventListener('click',()=>{const v=new Set(selected());v.has(opt)?v.delete(opt):v.add(opt);input.value=[...v].join(', ');update()});choices.append(btn)}
         wrap.append(choices);update();
       }else{
         const range=make('input','tc-radius');range.type='range';range.min='0';range.max='60';range.step='5';range.value=String(Math.max(0,Math.min(60,parseInt(input.value,10)||0)));
         const readout=make('output','tc-radius-readout');const set=()=>{input.value=range.value==='60'?'60+':range.value;readout.textContent=input.value+' miles'};
         range.addEventListener('input',set);set();wrap.append(range,readout);
         const ticks=make('div','tc-radius-ticks');for(let n=0;n<=60;n+=5)ticks.append(make('span','',n===60?'60+':String(n)));wrap.append(ticks);
       }
     }else wrap.append(input);
     (refGroup||form).append(wrap);inputs.push([key,input]);}
    const save=make('button','tc-save','Save progress');save.type='submit';form.append(save); const send=make('button','tc-send','Submit this section for review');send.type='button';form.append(send);
    const result=make('p','tc-message','');form.append(result);
    form.addEventListener('submit',async ev=>{ev.preventDefault();save.disabled=true;result.textContent='Saving...';try{
      const patch={};for(const [key,input] of inputs){const v=input.value.trim();if(v){patch[key]=['days','transport'].includes(key)?v.split(',').map(x=>x.trim()).filter(Boolean):v;}}
      if(!Object.keys(patch).length)throw new Error('Enter at least one answer');
      await rpc(db,'ts_nurse_correction_save',{p_section:r.section_key,p_answers:patch});result.textContent='Saved securely. You can now submit all requested sections.';
      form.dataset.saved='yes';
     }catch(e){result.textContent='Not saved: '+e.message;}finally{save.disabled=false;}});
    send.onclick=async()=>{send.disabled=true;result.textContent='Submitting section...';try{const response=await rpc(db,'ts_nurse_correction_submit_section',{p_section:r.section_key});result.textContent='Received by ToothScout. Revision '+response.revision+' is now awaiting review.';form.remove();card.querySelector('.tc-light').textContent='Resubmitted, awaiting review';card.classList.add('tc-submitted');const pending=root.querySelectorAll('.tc-edit-form').length;if(!pending){notice.textContent='Thank you for providing the additional information. ToothScout has received your responses and they are now under review. If further information is needed, our team will contact you. Once all checks are satisfactory, we will progress your onboarding.';root.classList.add('tc-all-done');}}catch(e){result.textContent='Submission not completed: '+e.message;send.disabled=false;}};
    card.append(form);forms.push(form);
   }
   root.append(card);if(r.status!=='accepted')card.append(await sectionThread(db,nurse,r.section_key,false));
  }
  if(!open.length && rows.some(r=>r.status==='resubmitted')){notice.textContent='Thank you for providing the additional information. Your responses have been received and are under review. ToothScout will contact you if further information is needed.';}
 }catch(e){notice.textContent='Feedback could not be loaded: '+e.message;notice.classList.add('tc-error')}
}
export async function enhanceNurseTracker({db,nurse,status}){
 const card=document.querySelector('.ts-track-card');if(!card)return;
 // Remove duplicate legacy feedback and redundant next-steps blocks by heading, without removing the tracker itself.
 for(const heading of [...card.querySelectorAll('h2,h3,h4,strong')]){
  const t=(heading.textContent||'').trim().toLowerCase();
  if(t==='previous review comments'||t==='what happens next?'||t==='what happens next'){
   const section=heading.closest('.ts-track-history,.ts-track-comments,.ts-track-next,section,article')||heading.parentElement;
   if(section && section!==card)section.remove();
  }
 }
 card.querySelectorAll('.ts-track-previous-comments,.ts-track-what-next').forEach(el=>el.remove());
 const hero=card.querySelector('.ts-track-hero p');
 if(hero && status==='changes_required')hero.textContent='Please review the sections below and provide the information requested by ToothScout. You can save progress and submit each section separately. If you have a question, use the correspondence box in the relevant section or email admint@toothscout.com. Once submitted, our team will review your answers and contact you if anything further is required. Please check your portal and email for updates.';
 card.querySelectorAll('.ts-track-dot').forEach((dot,i)=>{dot.classList.remove('tc-round-dot');dot.classList.add('tc-step-square');dot.setAttribute('aria-label','Application stage '+(i+1));});
}
