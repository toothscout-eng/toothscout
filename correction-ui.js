// ToothScout section-review experience, integrated with existing admin and wizard.
const KEYS=['personal','professional','availability','references','documents','payment'];
const NAMES=['About You','Professional Profile','Availability and Travel','Professional References','Evidence and Documents','Payment Details'];
const LABEL=Object.fromEntries(KEYS.map((k,i)=>[k,NAMES[i]]));
const TONES={not_reviewed:'Not reviewed',in_review:'In review',accepted:'Accepted',amend:'Amendments required from nurse',rejected:'Rejected',awaiting_nurse:'Awaiting nurse response',resubmitted:'Resubmitted, awaiting review'};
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
 const root=make('section','tc-workspace tc-admin');root.append(make('h2','','Section-by-section application review'),make('p','','Save each section decision. Requests for further information are published immediately and must be confirmed in the nurse-facing record.'));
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
  const commentLabel=make('label','','Comments for this section');const textarea=make('textarea');textarea.placeholder='Specific feedback or amendment instructions';textarea.value='';commentLabel.append(textarea);
  const save=make('button','tc-button','Save section decision');save.type='button';
  save.onclick=async()=>{save.disabled=true;try{
    const body=textarea.value.trim(),needs=select.value==='amend';
    if(needs&&!body)throw Error('Please explain what the nurse needs to correct.');
    await rpc(db,'ts_admin_section_decide',{p_nurse:nurse,p_section:key,p_status:select.value,p_comment:body||null});
    if(needs){
      await rpc(db,'ts_admin_reopen_section_for_nurse',{p_nurse:nurse,p_section:key});
      const latest=(await adminRows(db,nurse)).find(x=>x.section_key===key);
      if(latest?.status!=='awaiting_nurse')throw Error('Section did not reopen. Database status: '+(latest?.status||'unknown'));
      setNotice(LABEL[key]+' is now awaiting the nurse response.');
    }else setNotice(LABEL[key]+' review saved.');
    textarea.value='';await refresh();
  }catch(e){setNotice('Review was not fully published: '+e.message,true)}finally{save.disabled=false}};
  controls.append(label,commentLabel,save);section.querySelector('.ts-review-body')?.append(controls);section.querySelector('.ts-review-body')?.append(await sectionThread(db,nurse,key,true));
 }
 const actions=make('div','tc-final-actions');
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
 availability:[['days','Working days (comma separated)'],['radius','Travel radius (miles)'],['transport','Transport (comma separated)']],
 references:[['ref1_name','Reference 1 name'],['ref1_email','Reference 1 email'],['ref1_phone','Reference 1 phone'],['ref1_practice','Reference 1 practice'],['ref1_location','Reference 1 location'],['ref2_name','Reference 2 name'],['ref2_email','Reference 2 email'],['ref2_phone','Reference 2 phone'],['ref2_practice','Reference 2 practice'],['ref2_location','Reference 2 location']]
};
async function generalThread(db,nurse){
 const box=make('section','tc-general-chat');box.append(make('h3','','Message ToothScout'),make('p','','Have a general question? Send a message here at any stage of your application. For a requested correction, use the relevant section above.'));
 const list=make('div','tc-general-list');box.append(list);
 const input=make('textarea','tc-general-input');input.placeholder='Write your message to ToothScout';input.maxLength=5000;input.setAttribute('aria-label','General message to ToothScout');box.append(input);
 const send=make('button','tc-send','Send message');send.type='button';box.append(send);
 const status=make('p','tc-message','');status.setAttribute('role','status');box.append(status);
 const load=async()=>{list.replaceChildren();try{const rows=await rpc(db,'ts_general_messages_list',{p_nurse:nurse});if(!rows?.length)list.append(make('p','','No messages yet.'));for(const m of rows||[]){const item=make('article','tc-thread-item '+(m.sender_role==='admin'?'tc-from-admin':''));item.append(make('strong','',m.sender_role==='admin'?'ToothScout':'You'),make('small','',new Date(m.created_at).toLocaleString('en-GB')),make('p','',m.body));list.append(item)}}catch(e){status.textContent='General messages unavailable: '+e.message}};
 send.onclick=async()=>{const text=input.value.trim();if(!text){status.textContent='Write a message first.';return}send.disabled=true;try{await rpc(db,'ts_general_message_send',{p_nurse:nurse,p_body:text});input.value='';status.textContent='Your message has been saved in ToothScout.';await load()}catch(e){status.textContent='Not sent: '+e.message}finally{send.disabled=false}};
 await load();return box;
}
export async function mountNurseCorrections({db,nurse,status}){
 const panel=document.querySelector('#panel');if(!panel)return;
 panel.querySelectorAll('.tc-nurse').forEach(x=>x.remove());
 const root=make('section','tc-workspace tc-nurse');root.append(make('h2','','Your ToothScout review feedback'));panel.append(root);
 const notice=make('p','tc-message','');notice.setAttribute('role','status');root.append(notice);
 try{
  const rows=await rpc(db,'ts_nurse_section_feedback',{});
  const state=await rpc(db,'ts_nurse_correction_load',{});
  const open=rows.filter(r=>r.status==='awaiting_nurse');
  if(!rows.length){root.append(make('p','','No section corrections are currently outstanding.'));root.append(await generalThread(db,nurse));return}
  const forms=[];
  for(const r of rows){
   const card=make('article','tc-item');card.append(make('span','tc-light tc-'+r.status,TONES[r.status]||r.status),make('h3','',LABEL[r.section_key]||r.section_key));
   if(r.comment && r.status==='awaiting_nurse'){const note=make('aside','tc-instruction');note.append(make('strong','','What ToothScout needs you to correct'),make('p','',r.comment));card.append(note)}
   if(r.status==='awaiting_nurse'){
    const fields=EDIT_FIELDS[r.section_key];
    if(!fields){card.append(make('p','','For evidence replacements, contact ToothScout for a specific document request. Existing files are preserved.'));root.append(card);if(r.status!=='accepted')card.append(await sectionThread(db,nurse,r.section_key,false));continue}
    const form=make('form','tc-edit-form');const inputs=[];
    for(const [key,label] of fields){const wrap=make('label','tc-field');wrap.append(make('span','',label));const input=make('input','tc-input');input.type=key.includes('email')?'email':'text';input.name=key;
     const val=(state?.drafts?.[r.section_key]||{})[key] ?? (state?.answers||{})[key] ?? '';
     input.value=Array.isArray(val)?val.join(', '):String(val);
     if(r.section_key==='availability' && ['days','transport','radius'].includes(key)){
      input.type='hidden';wrap.append(input);
      if(key==='days'||key==='transport'){
       const options=key==='days'?['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']:['Car','Motorcycle','Public transport','Cycling','Walking','Other'];
       const choices=make('div','tc-choice-row');const current=()=>input.value.split(',').map(x=>x.trim()).filter(Boolean);
       const sync=()=>{for(const b of choices.querySelectorAll('button')){const active=current().includes(b.dataset.value);b.setAttribute('aria-pressed',String(active));b.classList.toggle('tc-selected',active)}};
       for(const option of options){const b=make('button','tc-choice',option);b.type='button';b.dataset.value=option;b.onclick=()=>{const v=new Set(current());v.has(option)?v.delete(option):v.add(option);input.value=[...v].join(', ');sync()};choices.append(b)}wrap.append(choices);sync();
      }else{const range=make('input','tc-radius');range.type='range';range.min='0';range.max='60';range.step='5';range.value=String(Math.max(0,Math.min(60,parseInt(input.value,10)||0)));const output=make('output','tc-radius-value');const update=()=>{input.value=range.value==='60'?'60+':range.value;output.textContent=input.value+' miles'};range.addEventListener('input',update);update();wrap.append(range,output);const marks=make('div','tc-range-marks');for(let n=0;n<=60;n+=5){marks.append(make('span','',n===60?'60+':String(n)))}wrap.append(marks)}
     }else wrap.append(input);form.append(wrap);inputs.push([key,input]);}
    const save=make('button','tc-save','Save progress');save.type='submit';form.append(save); const send=make('button','tc-send','Submit this section for review');send.type='button';form.append(send);
    const result=make('p','tc-message','');form.append(result);
    form.addEventListener('submit',async ev=>{ev.preventDefault();save.disabled=true;result.textContent='Saving...';try{
      const patch={};for(const [key,input] of inputs){const v=input.value.trim();if(v){patch[key]=['days','transport'].includes(key)?v.split(',').map(x=>x.trim()).filter(Boolean):v;}}
      if(!Object.keys(patch).length)throw new Error('Enter at least one answer');
      await rpc(db,'ts_nurse_correction_save',{p_section:r.section_key,p_answers:patch});result.textContent='Progress saved. Submit this section whenever you are ready.';
      form.dataset.saved='yes';
     }catch(e){result.textContent='Not saved: '+e.message;}finally{save.disabled=false;}});
    send.onclick=async()=>{send.disabled=true;result.textContent='Submitting section...';try{const response=await rpc(db,'ts_nurse_correction_submit_section',{p_section:r.section_key});result.textContent='Received by ToothScout. Revision '+response.revision+' is now awaiting review.';form.remove();card.querySelector('.tc-light').textContent='Resubmitted, awaiting review';card.classList.add('tc-submitted');const pending=root.querySelectorAll('.tc-edit-form').length;if(!pending){notice.textContent='Thank you for providing the additional information. ToothScout has received your responses and they are now under review. If further information is needed, our team will contact you. Once all checks are satisfactory, we will progress your onboarding.';root.classList.add('tc-all-done');}}catch(e){result.textContent='Submission not completed: '+e.message;send.disabled=false;}};
    card.append(form);forms.push(form);
   }
   root.append(card);if(r.status!=='accepted')card.append(await sectionThread(db,nurse,r.section_key,false));
  }
  root.append(await generalThread(db,nurse));
  if(!open.length && rows.some(r=>r.status==='resubmitted')){notice.textContent='Thank you for providing the additional information. Your responses have been received and are under review. ToothScout will contact you if further information is needed.';}
 }catch(e){notice.textContent='Feedback could not be loaded: '+e.message;notice.classList.add('tc-error')}
}
export async function enhanceNurseTracker({db,nurse,status}){
 const card=document.querySelector('.ts-track-card');if(!card)return;
 const dots=card.querySelectorAll('.ts-track-dot');dots.forEach(d=>{d.classList.remove('tc-round-dot');d.classList.add('tc-step-mark')});
 card.querySelectorAll('.ts-track-previous-comments,.ts-track-what-next').forEach(el=>el.remove());
 for(const el of [...card.querySelectorAll('h2,h3,h4,strong')]){if(/^(previous review comments|what happens next\??)$/i.test(el.textContent.trim())){const block=el.closest('section,article,.ts-track-comments,.ts-track-next')||el.parentElement;if(block && block!==card)block.remove()}}
 if(status==='changes_required'){const hero=card.querySelector('.ts-track-hero p');if(hero)hero.textContent='Please complete the sections below that need further information. Submit each section when ready. Questions? Email admint@toothscout.com or use the section correspondence box. ToothScout will review your responses and contact you if anything further is needed. Check your portal and email for updates.'}
}