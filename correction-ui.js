// ToothScout section-review experience, integrated with existing admin and wizard.
const KEYS=['personal','professional','availability','references','documents','payment'];
const NAMES=['About You','Professional Profile','Availability and Travel','Professional References','Evidence and Documents','Payment Details'];
const LABEL=Object.fromEntries(KEYS.map((k,i)=>[k,NAMES[i]]));
const TONES={not_reviewed:'Not reviewed',in_review:'In review',accepted:'Accepted',amend:'Amendments required',rejected:'Rejected',awaiting_nurse:'Awaiting nurse',resubmitted:'Resubmitted, awaiting review'};
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
async function rpc(db,name,args){const {data,error}=await db.rpc(name,args);if(error)throw error;return data}
async function adminRows(db,nurse){const {data,error}=await db.rpc('ts_admin_section_list',{p_nurse:nurse});if(error)throw error;return data||[]}

async function sectionThread(db,nurse,key,admin,canCompose=true){
 const box=make('div','tc-thread');box.append(make('h4','','Section correspondence'));
 const list=make('div','tc-thread-list');box.append(list);
 const reload=async()=>{list.replaceChildren();try{const rows=await rpc(db,'ts_section_messages',{p_nurse:nurse,p_section:key});for(const m of rows||[]){const item=make('article','tc-thread-item tc-from-'+m.sender_role);item.append(make('strong','',m.sender_role==='admin'?'ToothScout':'Nurse'),make('small','',new Date(m.created_at).toLocaleString('en-GB')),make('p','',m.body));list.append(item)}if(!rows?.length)list.append(make('p','','No messages in this section yet.'))}catch(e){list.append(make('p','tc-error','Messages unavailable: '+e.message))}};
 const input=make('textarea');input.maxLength=5000;input.placeholder=admin?'Write a message to the nurse':'Write a message to ToothScout';input.setAttribute('aria-label','New section message');
 const send=make('button','tc-button','Send message');send.type='button';const result=make('p','tc-message','');
 send.onclick=async()=>{send.disabled=true;try{await rpc(db,'ts_section_send_message',{p_nurse:nurse,p_section:key,p_body:input.value});input.value='';result.textContent='Message saved to this section.';await reload()}catch(e){result.textContent='Not sent: '+e.message}finally{send.disabled=false}};
 if(canCompose)box.append(input,send,result);else box.append(make('p','tc-readonly-note','This section has been accepted. Previous correspondence remains available for reference.'));await reload();return box;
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
  if(!document.getElementById('ts-premium-review-style')){const style=document.createElement('style');style.id='ts-premium-review-style';style.textContent="\n/* ToothScout administrator section decision form, scoped to the existing review UI */\n.tc-admin .ts-review-body .ts-premium-review,\n.ts-review-body .ts-premium-review {\n  display:grid !important;grid-template-columns:minmax(0,1fr) !important;\n  gap:17px !important;align-items:stretch !important;\n  padding:22px !important;margin:22px 0 18px !important;\n  border:1px solid #cfe3e6 !important;border-radius:15px !important;\n  background:linear-gradient(180deg,#f6fbfb,#fff) !important;\n  box-shadow:0 5px 20px rgba(12,54,71,.055) !important;\n  width:100% !important;max-width:100% !important;box-sizing:border-box !important;\n}\n.ts-review-body .ts-premium-review::before {\n content:'SECTION REVIEW DECISION';display:block;font-size:11px;font-weight:800;\n letter-spacing:.11em;color:#087f82;margin-bottom:0;\n}\n.ts-review-body .ts-premium-review > label {\n display:flex !important;flex-direction:column !important;align-items:stretch !important;\n gap:9px !important;margin:0 !important;width:100% !important;\n color:#143e50 !important;font-size:13px !important;font-weight:750 !important;\n line-height:1.5 !important;white-space:normal !important;\n}\n.ts-review-body .ts-premium-review > label > select,\n.ts-review-body .ts-premium-review > label > textarea {\n display:block !important;width:100% !important;max-width:100% !important;\n box-sizing:border-box !important;margin:0 !important;\n border:1px solid #b7d2d9 !important;border-radius:10px !important;\n background:#fff !important;color:#12394c !important;\n padding:13px 15px !important;font:500 14px/1.5 inherit !important;\n box-shadow:0 1px 2px rgba(0,0,0,.025) !important;\n}\n.ts-review-body .ts-premium-review > label > select {min-height:48px !important;cursor:pointer !important}\n.ts-review-body .ts-premium-review > label > textarea {min-height:120px !important;resize:vertical !important;font-family:inherit !important}\n.ts-review-body .ts-premium-review > label > :is(select,textarea):focus-visible {\n outline:3px solid rgba(0,171,165,.23) !important;outline-offset:1px !important;border-color:#009e9a !important;\n}\n.ts-review-body .ts-premium-review > button {\n display:inline-flex !important;justify-content:center !important;align-items:center !important;\n width:100% !important;min-height:48px !important;margin:3px 0 0 !important;\n padding:13px 22px !important;border:0 !important;border-radius:10px !important;\n background:#009f9c !important;color:#fff !important;font-size:14px !important;\n font-weight:800 !important;line-height:1.35 !important;cursor:pointer !important;\n box-shadow:0 5px 14px rgba(0,126,125,.18) !important;\n}\n.ts-review-body .ts-premium-review > button:hover:not(:disabled){background:#007e80 !important}\n.ts-review-body .ts-premium-review > button:disabled{opacity:.55 !important;cursor:wait !important}\n@media(max-width:600px){.ts-review-body .ts-premium-review{padding:16px !important;gap:14px !important}}\n";document.head.append(style)}
  const controls=make('div','tc-section-controls ts-premium-review');
  const label=make('label','','Review decision');const select=make('select');
  for(const [v,t] of [['not_reviewed','Not reviewed'],['in_review','In review'],['accepted','Accepted'],['amend','Amendments required from nurse'],['rejected','Rejected']]){const o=make('option','',t);o.value=v;select.append(o)}
  select.value=['awaiting_nurse','resubmitted'].includes(r.status)?'in_review':r.status;
  label.append(select);
  const commentLabel=make('label','','Comments for this section');const textarea=make('textarea');textarea.placeholder='Specific feedback or amendment instructions';textarea.value=r.status==='resubmitted'?'':(r.comment||'');commentLabel.append(textarea);
  const save=make('button','tc-button','Save section decision');save.type='button';
  save.onclick=async()=>{save.disabled=true;try{await rpc(db,'ts_admin_section_decide',{p_nurse:nurse,p_section:key,p_status:select.value,p_comment:textarea.value.trim()||null});if(select.value==='amend'){await rpc(db,'ts_admin_publish_section_amendments',{p_nurse:nurse});}setNotice(LABEL[key]+(select.value==='amend'?' amendment saved and published.':' decision saved.'));await refresh()}catch(e){setNotice(e.message,true)}finally{save.disabled=false}};
  controls.append(label,commentLabel,save);section.querySelector('.ts-review-body')?.append(controls);{const conversation=document.createElement('details');conversation.className='ts-section-conversation';const caption=document.createElement('summary');caption.textContent='Section correspondence';conversation.append(caption,await sectionThread(db,nurse,key,true));section.querySelector('.ts-review-body')?.append(conversation);}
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
 availability:[],
 references:[
 ['ref1_practice','Dental practice or organisation'],['ref1_location','Practice location'],['ref1_nurse_role','Your position at this practice'],['ref1_name','Referee full name'],['ref1_role','Referee position / job title'],['ref1_email','Referee email'],['ref1_phone','Referee telephone'],['ref1_from','Employment start date'],['ref1_until','Employment end date'],
 ['ref2_practice','Dental practice or organisation'],['ref2_location','Practice location'],['ref2_nurse_role','Your position at this practice'],['ref2_name','Referee full name'],['ref2_role','Referee position / job title'],['ref2_email','Referee email'],['ref2_phone','Referee telephone'],['ref2_from','Employment start date'],['ref2_until','Employment end date']]

};
export async function mountNurseCorrections({db,nurse,status}){
 const panel=document.querySelector('#panel');if(!panel)return;
 panel.querySelectorAll('.tc-nurse').forEach(x=>x.remove());
 const root=make('section','tc-workspace tc-nurse tc-nurse-summary');root.append(make('h2','','Your application review'),make('p','tc-summary-intro','See what ToothScout has accepted, what is under review and anything requiring your action.'));panel.append(root);
 const notice=make('p','tc-message','');notice.setAttribute('role','status');root.append(notice);
 try{
  const rows=await rpc(db,'ts_nurse_section_feedback',{});
  const state=await rpc(db,'ts_nurse_correction_load',{});
  const open=rows.filter(r=>r.status==='awaiting_nurse');
  if(!rows.length){root.append(make('p','','No published section comments are available.'));return}
  const forms=[];const hasActions=open.length>0;root.classList.toggle('tc-needs-action',hasActions);const hero=document.querySelector('.ts-track-hero');if(hero){const heading=hero.querySelector('h2'),desc=hero.querySelector('p');if(heading)heading.textContent=hasActions?'Your action is needed':'Your application is under review';if(desc)desc.textContent=hasActions?'Please complete only the sections requiring changes below. Other sections remain preserved.':'Your latest information has been received. There is nothing further to complete unless ToothScout requests an amendment. Check your account and email for updates.';}const overview=make('div','tc-review-overview');root.append(overview);
  for(const r of rows){
   const card=make('article','tc-item');card.classList.add('tc-status-'+r.status);card.append(make('span','tc-light tc-'+r.status,TONES[r.status]||r.status),make('h3','',LABEL[r.section_key]||r.section_key));
   if(r.comment && r.status==='awaiting_nurse'){const instruction=make('div','tc-instruction');instruction.append(make('strong','','ToothScout comment: What you need to correct'),make('p','',r.comment));card.append(instruction);}
   if(r.status==='awaiting_nurse'){
    const fields=EDIT_FIELDS[r.section_key];
    if(!fields){card.append(make('p','','For evidence replacements, contact ToothScout for a specific document request. Existing files are preserved.'));root.append(card);card.append(await sectionThread(db,nurse,r.section_key,false,r.status!=='accepted'));continue}
    const form=make('form','tc-edit-form');const inputs=[];let refGroup=null;
    if(r.section_key==='availability'){
      const saved={...state?.answers,...(state?.drafts?.availability||{})};
      const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
      const transport=['Car','Motorcycle','Public transport','Cycling','Walking','Other'];
      const existingTransport=Array.isArray(saved.transport)?saved.transport:String(saved.transport||'').split(',').map(x=>x.trim()).filter(Boolean);
      const selectedDays=new Set(Array.isArray(saved.days)?saved.days:String(saved.days||'').split(',').map(x=>x.trim()).filter(Boolean));
      const selectedTransport=new Set(existingTransport.map(x=>x==='I can drive'?'Car':x));
      const group=(title,values,selected,key)=>{
        const wrap=make('div','tc-field tc-wide');wrap.append(make('strong','',title));
        const choices=make('div','tc-choice-row');choices.setAttribute('role','group');choices.setAttribute('aria-label',title);
        for(const value of values){const b=make('button','tc-choice'+(selected.has(value)?' tc-selected':''),value);b.type='button';b.setAttribute('aria-pressed',String(selected.has(value)));
          b.onclick=()=>{selected.has(value)?selected.delete(value):selected.add(value);b.classList.toggle('tc-selected',selected.has(value));b.setAttribute('aria-pressed',String(selected.has(value)));form.dataset.saved='no';};choices.append(b);}
        wrap.append(choices);form.append(wrap);
      };
      group('Usual working days',days,selectedDays,'days');
      const radiusValues=['0','5','10','15','20','25','30','35','40','45','50','55','60_plus'];
      const current=String(saved.radius??'20');
      const radiusWrap=make('div','tc-field tc-wide');radiusWrap.append(make('strong','','Maximum travel distance'));
      const readout=make('output','tc-radius-readout',current==='60_plus'?'60+ miles':current+' miles');
      const slider=make('input','tc-radius');slider.type='range';slider.min='0';slider.max='12';slider.step='1';slider.value=String(Math.max(0,radiusValues.indexOf(current)));
      slider.setAttribute('aria-label','Travel radius, in five-mile increments');slider.setAttribute('aria-valuetext',readout.textContent);
      const ticks=make('div','tc-radius-ticks');for(const n of ['0','10','20','30','40','50','60+'])ticks.append(make('span','',n));
      slider.addEventListener('input',()=>{const v=radiusValues[Number(slider.value)];readout.textContent=v==='60_plus'?'60+ miles':v+' miles';slider.setAttribute('aria-valuetext',readout.textContent);form.dataset.saved='no';});
      radiusWrap.append(readout,slider,ticks);form.append(radiusWrap);
      group('Transport methods',transport,selectedTransport,'transport');
      const otherWrap=make('label','tc-field tc-wide');otherWrap.append(make('span','','Other transport details (if selected)'));
      const other=make('input','tc-input');other.type='text';other.value=String(saved.transport_other??'');other.maxLength=250;otherWrap.append(other);form.append(otherWrap);
      const buildPatch=()=>{
        if(!selectedDays.size)throw Error('Select at least one working day.');
        if(!selectedTransport.size)throw Error('Select at least one transport method.');
        if(selectedTransport.has('Other')&&!other.value.trim())throw Error('Describe your other transport method.');
        return {days:days.filter(x=>selectedDays.has(x)),radius:radiusValues[Number(slider.value)],transport:transport.filter(x=>selectedTransport.has(x)).map(x=>x==='Car'?'I can drive':x),transport_other:selectedTransport.has('Other')?other.value.trim():''};
      };
      const save=make('button','tc-save','Save progress');save.type='submit';form.append(save);
      const send=make('button','tc-send','Submit this section for review');send.type='button';form.append(send);
      const result=make('p','tc-message','');form.append(result);
      form.addEventListener('submit',async ev=>{ev.preventDefault();save.disabled=true;result.textContent='Saving...';try{await rpc(db,'ts_nurse_correction_save',{p_section:'availability',p_answers:buildPatch()});form.dataset.saved='yes';result.textContent='Availability and travel saved.';}catch(e){result.textContent='Not saved: '+e.message}finally{save.disabled=false}});
      send.onclick=async()=>{send.disabled=true;try{
        await rpc(db,'ts_nurse_correction_save',{p_section:'availability',p_answers:buildPatch()});
        const response=await rpc(db,'ts_nurse_correction_submit_section',{p_section:'availability'});
        form.remove();card.querySelector('.tc-light').textContent='Resubmitted, awaiting review';card.querySelector('.tc-instruction')?.remove();
        result.textContent='Received by ToothScout. Revision '+(response?.revision??'')+' awaiting review.';
        if(!root.querySelector('.tc-edit-form'))notice.textContent='Your updated information is under ToothScout review. Please check your portal and email for updates.';
      }catch(e){result.textContent='Not submitted: '+e.message;send.disabled=false}};
      card.append(form);root.append(card);card.append(await sectionThread(db,nurse,r.section_key,false));continue;
    }

    for(const [key,label] of fields){
     if(r.section_key==='references' && /^ref[12]_/.test(key)){
      const number=key.slice(3,4);
      if(!refGroup || refGroup.dataset.reference!==number){refGroup=make('fieldset','tc-ref-card');refGroup.dataset.reference=number;refGroup.append(make('legend','','Professional Reference '+number));form.append(refGroup)}
     }
     const wrap=make('label','tc-field');wrap.append(make('span','',label));const input=make('input','tc-input');input.type=/^ref[12]_(from|until)$/.test(key)?'month':(key.includes('email')?'email':'text');input.name=key;
     const val=(state?.drafts?.[r.section_key]||{})[key] ?? (state?.answers||{})[key] ?? '';
     const saved=Array.isArray(val)?val.join(', '):String(val);input.value=input.type==='month'?(saved.match(/^\d{4}-\d{2}/)?.[0]||''):saved;wrap.append(input);(refGroup||form).append(wrap);inputs.push([key,input]);}
    const save=make('button','tc-save','Save progress');save.type='submit';form.append(save); const send=make('button','tc-send','Submit this section for review');send.type='button';form.append(send);
    const result=make('p','tc-message','');form.append(result);
    form.addEventListener('submit',async ev=>{ev.preventDefault();save.disabled=true;result.textContent='Saving...';try{
      const patch={};for(const [key,input] of inputs){const v=input.value.trim();if(v){patch[key]=['days','transport'].includes(key)?v.split(',').map(x=>x.trim()).filter(Boolean):v;}}
      if(!Object.keys(patch).length)throw new Error('Enter at least one answer');
      await rpc(db,'ts_nurse_correction_save',{p_section:r.section_key,p_answers:patch});result.textContent='Saved securely. You can now submit all requested sections.';
      form.dataset.saved='yes';
     }catch(e){result.textContent='Not saved: '+e.message;}finally{save.disabled=false;}});
    send.onclick=async()=>{send.disabled=true;result.textContent='Submitting section...';try{const response=await rpc(db,'ts_nurse_correction_submit_section',{p_section:r.section_key});result.textContent='Received by ToothScout. Revision '+response.revision+' is now awaiting review.';form.remove();card.querySelector('.tc-light').textContent='Resubmitted, awaiting review';card.classList.add('tc-submitted');card.querySelector('.tc-instruction')?.remove();const pending=root.querySelectorAll('.tc-edit-form').length;if(!pending){notice.textContent='Thank you for providing the additional information. ToothScout has received your responses and they are now under review. If further information is needed, our team will contact you. Once all checks are satisfactory, we will progress your onboarding.';root.classList.add('tc-all-done');}}catch(e){result.textContent='Submission not completed: '+e.message;send.disabled=false;}};
    card.append(form);forms.push(form);
   }
     if(r.status==='awaiting_nurse'){root.append(card);card.append(await sectionThread(db,nurse,r.section_key,false,true));}else{card.classList.add('tc-compact-status');overview.append(card);}
  }
  for(const key of KEYS){if(rows.some(r=>r.section_key===key))continue;const card=make('article','tc-item tc-compact-status tc-status-unavailable');card.append(make('span','tc-light','Status awaiting confirmation'),make('h3','',LABEL[key]));overview.append(card);}
  if(!open.length && rows.some(r=>r.status==='resubmitted')){notice.textContent='Thank you for providing the additional information. Your responses have been received and are under review. ToothScout will contact you if further information is needed.';}
 }catch(e){notice.textContent='Feedback could not be loaded: '+e.message;notice.classList.add('tc-error')}
}
export async function enhanceNurseTracker({db,nurse,status}){
 const card=document.querySelector('.ts-track-card');if(!card)return;
 const dots=card.querySelectorAll('.ts-track-dot');dots.forEach(d=>d.classList.add('tc-round-dot'));
 if(status==='changes_required'){const hero=card.querySelector('.ts-track-hero p');if(hero)hero.textContent='Please read the section feedback below. Your original application is preserved.'}
}

// General messaging uses its existing RPCs and table. The alert uses two
// additional authenticated, nurse-only RPCs created by the accompanying SQL.
export async function mountNurseGeneralMessages({db,nurse}){
 const panel=document.querySelector('#panel');if(!panel)return;
 panel.querySelectorAll('.tc-general').forEach(e=>e.remove());
 document.querySelectorAll('.tc-nurse-unread-alert').forEach(e=>e.remove());
 const box=make('section','tc-workspace tc-general');
 box.id='tc-nurse-general-messages';
 box.append(make('h2','','Message ToothScout'),make('p','','For general questions, independent of application corrections.'));
 panel.append(box);
 const alert=make('div','tc-nurse-unread-alert');alert.hidden=true;
 alert.setAttribute('role','status');alert.setAttribute('aria-live','polite');
 const alertLabel=make('strong','','New message from ToothScout');
 const alertCount=make('span','','');
 const read=make('button','tc-nurse-read-button','Read messages');read.type='button';
 alert.append(alertLabel,alertCount,read);box.before(alert);
 const list=make('div','tc-thread-list');const status=make('p','tc-message','');
 const input=make('textarea','tc-input');input.placeholder='Write your general question to ToothScout';
 input.maxLength=5000;input.setAttribute('aria-label','General message to ToothScout');
 const send=make('button','tc-send','Send general message');send.type='button';
 const load=async()=>{
  const {data,error}=await db.rpc('ts_general_messages_list',{p_nurse:nurse});if(error)throw error;
  list.replaceChildren();for(const row of data||[]){
   const item=make('article','tc-thread-item '+(row.sender_role==='admin'?'tc-from-admin':'tc-from-nurse'));
   item.append(make('strong','',row.sender_role==='admin'?'ToothScout':'You'),
    make('small','',new Date(row.created_at).toLocaleString('en-GB')),make('p','',row.body));list.append(item);
  }
  if(!data?.length)list.append(make('p','','No general messages yet.'));
 };
 const checkUnread=async()=>{
  if(!box.isConnected)return;
  const {data,error}=await db.rpc('ts_nurse_general_unread_count');
  if(error){alert.hidden=true;console.warn('[ToothScout] Unread status unavailable:',error.message);return;}
  const count=Math.max(0,Number(data)||0);
  alert.hidden=count===0;
  alertCount.textContent=count===1?'1 unread message':count+' unread messages';
 };
 read.onclick=async()=>{
  read.disabled=true;
  try{
   await load(); // Never mark as read unless the conversation loaded successfully.
   const {error}=await db.rpc('ts_nurse_general_mark_read');if(error)throw error;
   await checkUnread();
   box.scrollIntoView({behavior:'smooth',block:'start'});
   list.focus({preventScroll:true});
  }catch(e){status.textContent='Could not confirm messages as read: '+e.message}
  finally{read.disabled=false}
 };
 list.tabIndex=-1;
 send.onclick=async()=>{
  const body=input.value.trim();if(!body){status.textContent='Please enter a message.';return}
  send.disabled=true;try{
   const {error}=await db.rpc('ts_general_message_send',{p_nurse:nurse,p_body:body});if(error)throw error;
   input.value='';status.textContent='Message saved. ToothScout can now reply in the administrator inbox.';
   await load();await checkUnread();
  }catch(e){status.textContent='Message not sent: '+e.message}finally{send.disabled=false}
 };
 box.append(list,input,send,status);
 try{await load();await checkUnread()}catch(e){status.textContent='General messages unavailable: '+e.message;send.disabled=true}
 // Only one polling loop for the currently mounted panel. No extra subscriptions.
 const poll=()=>{if(!box.isConnected){clearInterval(timer);return}if(!document.hidden)checkUnread().catch(console.warn)};
 const timer=setInterval(poll,30000);
}
