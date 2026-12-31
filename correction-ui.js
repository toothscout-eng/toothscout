// ToothScout correction workspace, integrated into existing wizard.html and admin.html.
// No duplicate account, wizard or authentication system.
const SECTIONS={personal:'About You',professional:'Professional Profile',availability:'Availability and Travel',documents:'Documents and References'};
const DOCS=new Set(['gdc','identity','proof_of_address','rtw','dbs','indemnity','hepb','bls','safeguarding','qualification','cv']);
const FIELDS={personal:['first_name','last_name','email','phone','address_line1','address_line2','address_town','address_county','postcode'],professional:['gdc','experience','software','software_other','specialisms','specialisms_other','reception_willing'],availability:['days','radius','transport','transport_other'],documents:[...DOCS,...[1,2].flatMap(i=>['practice','location','nurse_role','name','role','email','phone','from','until'].map(k=>`ref${i}_${k}`))]};
const $=(s,root=document)=>root.querySelector(s);
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const label=s=>String(s).replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
const show=v=>v===null||v===undefined?'Not recorded':Array.isArray(v)?v.join(', '):typeof v==='object'?JSON.stringify(v):String(v);
const call=async(db,name,args)=>{const {data,error}=await db.rpc(name,args);if(error)throw error;return data};
const message=(root,s,bad=false)=>{let box=$('.tc-message',root);if(!box){box=node('p','tc-message');box.setAttribute('role','status');root.prepend(box)}box.textContent=s;box.classList.toggle('tc-error',bad)};
const button=(text,fn,cls='tc-button')=>{const b=node('button',cls,text);b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await fn()}catch(e){message(b.closest('.tc-workspace'),e.message||String(e),true)}finally{if(b.isConnected)b.disabled=false}});return b};
function isDocument(r){return r.section_key==='documents'&&DOCS.has(r.field_key)}
async function records(db,nurse){const q=db.from('ts_correction_requests').select('*').eq('nurse_id',nurse).order('requested_at',{ascending:false});const {data,error}=await q;if(error)throw error;return data||[]}
function history(root,rows){const details=node('details','tc-history');details.append(node('summary','',`Permanent correction history (${rows.length})`));for(const r of rows){const e=node('article','tc-history-row');e.append(node('strong','',`${SECTIONS[r.section_key]} · ${label(r.field_key)} · ${r.status}`),node('p','',r.instruction),node('small','',`Requested ${new Date(r.requested_at).toLocaleString('en-GB')} · Revision ${r.revision}`));if(r.nurse_response)e.append(node('p','','Nurse: '+r.nurse_response));if(r.status==='accepted')e.append(node('p','','Accepted '+new Date(r.decided_at).toLocaleString('en-GB')));details.append(e)}root.append(details)}
export async function mountNurseCorrections({db,nurse,status}){
 const panel=$('#panel');if(!panel||status!=='changes_required')return;
 // Remove the old six-step correction controls; retain the original application tracker.
 panel.querySelectorAll('.ts-correction-card,.ts-correction-history').forEach(x=>x.remove());
 const root=node('section','tc-workspace tc-nurse');root.append(node('h2','','Corrections requested by ToothScout'));
 root.append(node('p','','Your original application is preserved. Only the items below need attention.'));
 panel.append(root);
 try{
  const rows=await records(db,nurse),pending=rows.filter(r=>['requested','saved'].includes(r.status));
  if(!pending.length){message(root,'No individual correction requests are available. Editing is blocked. Please contact ToothScout.');history(root,rows);return}
  const {data:d,error}=await db.from('ts_onboarding_wizard_drafts').select('answers').eq('nurse_id',nurse).maybeSingle();
  if(error||!d?.answers||Object.keys(d.answers).length===0)throw Error('Previously submitted answers could not be loaded. Nothing has been changed.');
  for(const r of pending){
   if(!isDocument(r)&&!(r.field_key in d.answers))throw Error(`Saved answer ${label(r.field_key)} is unavailable. Editing blocked to protect the original application.`);
   const card=node('article','tc-item');card.append(node('small','tc-kicker',SECTIONS[r.section_key]),node('h3','',label(r.field_key)),node('p','tc-instruction',r.instruction));
   if(!isDocument(r))card.append(node('p','tc-original','Previously submitted: '+show(r.previous_value)));
   let input=null;
   if(isDocument(r)){
    card.append(node('p','','Upload only this requested replacement. Existing accepted documents remain unchanged.'));
    const a=node('a','tc-link','Upload replacement document');a.href='evidence.html?kind='+encodeURIComponent(r.field_key);card.append(a);
   }else{
    const v=r.status==='saved'?r.revised_value:r.previous_value;
    if(r.field_key==='reception_willing'){
     input=node('select');for(const x of ['Yes','No']){const opt=node('option','',x);opt.value=x;input.append(opt)}input.value=show(v);
    }else if(Array.isArray(v)){
     input=node('textarea');input.value=v.join(', ');input.dataset.array='1';card.append(node('small','','Separate multiple selections with commas.'));
    }else{input=node('input');input.type=r.field_key==='experience'?'number':'text';input.value=v==null?'':String(v);}
    const lab=node('label','','Update your answer');lab.append(input);card.append(lab);
   }
   const response=node('textarea');response.maxLength=2000;response.value=r.nurse_response||'';response.placeholder='Optional explanation to ToothScout';const rl=node('label','','Your response (optional)');rl.append(response);card.append(rl);
   const statusNode=node('small','',r.status==='saved'?'Correction saved':'Not yet saved');card.append(statusNode);
   card.append(button('Save correction',async()=>{
    let value=null;if(input){if(input.dataset.array)value=input.value.split(',').map(s=>s.trim()).filter(Boolean);else if(input.type==='number')value=Number(input.value);else value=input.value.trim();if(value===''||(Array.isArray(value)&&!value.length))throw Error('Enter an updated answer');}
    await call(db,'ts_correction_save',{p_id:r.id,p_value:value,p_response:response.value.trim()||null});statusNode.textContent='Correction saved ✓';r.status='saved';message(root,'Saved successfully. Submit when all requested corrections are saved.');
   }));root.append(card);
  }
  const submit=button('Submit corrections to ToothScout →',async()=>{
   if(!confirm('Submit your saved corrections to ToothScout?'))return;
   const n=await call(db,'ts_correction_submit');message(root,`${n} corrections submitted successfully. Returning to your tracker.`);submit.disabled=true;setTimeout(()=>location.reload(),900);
  },'tc-button tc-submit');root.append(submit);history(root,rows);
 }catch(e){message(root,e.message,true);root.querySelectorAll('button').forEach(b=>b.disabled=true)}
}
export async function mountAdminCorrections({db,nurse,refresh}){
 const main=$('.ts-review-main');if(!main)return;
 main.querySelectorAll('.ts-section-feedback').forEach(x=>x.hidden=true);
 const old=$('[data-pack-action="request_changes"]');if(old)old.hidden=true;
 const root=node('section','tc-workspace tc-admin');root.append(node('h2','','Field-specific correction review'),node('p','','Prepare several requests and send them together. Previously published requests remain in the permanent history.'));
 main.querySelectorAll('.tc-admin').forEach(e=>e.remove());main.prepend(root);
 try{
  const rows=await records(db,nurse);
  const {data:d,error}=await db.from('ts_onboarding_wizard_drafts').select('answers').eq('nurse_id',nurse).maybeSingle();
  if(error||!d?.answers||Object.keys(d.answers).length===0)throw Error('Submitted answers could not be loaded. Correction requests are disabled.');
  const select=node('select');for(const [section,fields] of Object.entries(FIELDS))for(const f of fields){const opt=node('option','',`${SECTIONS[section]} / ${label(f)}`);opt.value=section+'|'+f;select.append(opt)}
  const instruction=node('textarea');instruction.placeholder='Explain precisely what needs correcting (minimum 5 characters)';
  const items=[];const pending=node('div','tc-pending');
  const add=button('Add to pending feedback',async()=>{
   const [section,field]=select.value.split('|');const text=instruction.value.trim();if(text.length<5)throw Error('Enter a specific instruction');
   if(!DOCS.has(field)||section!=='documents'){if(!(field in d.answers))throw Error('Saved answer missing for '+label(field)+'; do not request until recovered');}
   if(items.some(x=>x.section===section&&x.field===field))throw Error('This field is already pending');
   items.push({section,field,instruction:text});pending.append(node('p','',`${SECTIONS[section]} / ${label(field)}: ${text}`));instruction.value='';message(root,`${items.length} draft requests ready to send.`);
  });
  const send=button('Send all pending feedback to nurse →',async()=>{
   if(!items.length)throw Error('Add at least one correction');if(!confirm(`Send ${items.length} correction request(s) to this nurse?`))return;
   await call(db,'ts_correction_request',{p_nurse:nurse,p_items:items});message(root,'Feedback saved in Supabase. Nurse notification queued; delivery must be checked separately.');await refresh();
  },'tc-button tc-submit');
  const lab=node('label','','Select a section and field');lab.append(select);root.append(lab);
  const il=node('label','','Instructions to nurse');il.append(instruction);root.append(il,add,pending,send);
  const submitted=rows.filter(r=>r.status==='submitted');
  if(submitted.length)root.append(node('h3','','Corrections awaiting your decision'));
  for(const r of submitted){const card=node('article','tc-item');card.append(node('strong','',`${SECTIONS[r.section_key]} / ${label(r.field_key)}`),node('p','',r.instruction));
   if(!isDocument(r)){card.append(node('p','','Previous: '+show(r.previous_value)),node('p','','Revised: '+show(r.revised_value)))}else card.append(node('p','','Replacement uploaded. Inspect the pending evidence in the existing secure evidence reviewer before accepting.'));
   if(r.nurse_response)card.append(node('p','','Nurse response: '+r.nurse_response));
   const note=node('textarea');note.placeholder='Reason for requesting another correction';
   card.append(button('Accept correction',async()=>{if(isDocument(r)&&!confirm('Have you independently checked the replacement evidence?'))return;await call(db,'ts_correction_decide',{p_id:r.id,p_accept:true,p_note:null});await refresh()}));
   card.append(note,button('Request further correction',async()=>{await call(db,'ts_correction_decide',{p_id:r.id,p_accept:false,p_note:note.value.trim()});await refresh()}));root.append(card);
  }
  history(root,rows);
 }catch(e){message(root,e.message,true)}
}

// Read-only tracker enhancement: a resubmission is distinct from the original submission.
export async function enhanceNurseTracker({db,nurse,status}){
 const card=$('.ts-track-card');if(!card)return;
 try{
  const rows=await records(db,nurse);
  const hasSubmitted=rows.some(r=>['submitted','accepted'].includes(r.status));
  if(status==='submitted'&&hasSubmitted){
   const h=$('.ts-track-hero h2',card),p=$('.ts-track-hero p',card);
   if(h)h.textContent='Corrections submitted ✓';
   if(p)p.textContent='Your updated information has been received by ToothScout. Our team will continue reviewing your application.';
  }
  if(status==='approved'){
   const h=$('.ts-track-hero h2',card);if(h)h.textContent='Welcome to the ToothScout community ✓';
  }
  if(status==='changes_required'&&!rows.some(r=>['requested','saved'].includes(r.status))){
   const p=$('.ts-track-hero p',card);if(p)p.textContent='We could not load an individual correction request. Please contact ToothScout rather than repeating onboarding.';
  }
 }catch(e){const p=$('.ts-track-hero p',card);if(p)p.textContent='Your application status loaded, but correction details are temporarily unavailable. Please try again later.';}
}
