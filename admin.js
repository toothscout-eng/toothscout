import { createOpsEnhancement } from './ops-enhancement.js';
import { mountAdminCorrections } from './correction-ui.js';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './supabase-config.js';
const db=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const modules=['Overview','Nurse Applications','General Messages','Live Operations','Calendar','Directory','System Health','Action Centre','Dental Nurses','Dental Practices','Regional Intelligence','Compliance','Evidence Review','Shifts','Matching','Bookings','Timesheets','Finance & VAT','Incidents','Availability','Agreements','Practice Checks','Communications','Reports & Audit','Settings'];
const tables={ 'Action Centre':'ts_ops_actions','Bookings':'ts_ops_bookings','Timesheets':'ts_ops_timesheets','Finance & VAT':'ts_ops_invoices','Incidents':'ts_ops_incidents','Availability':'ts_ops_availability','Agreements':'ts_ops_agreements','Practice Checks':'ts_ops_practice_checks'};
let state={},current='Overview',uid=null,selectedTask=null;
let opsEnhancement=null;
  let liveSectionReviews=new Map();let sectionReviewErrors=[];let loading=false;
const notify=(text,bad=false)=>{$('notice').textContent=text;$('notice').classList.toggle('bad',bad)};
async function fetchTable(name){const {data,error}=await db.from(name).select('*').limit(1000);if(error)throw Error(name+': '+error.message);return data||[]}
  async function load(){if(loading)return;loading=true;try{notify('Refreshing live records...');const names=['ts_profiles','ts_jobs','ts_applications','ts_compliance_documents','ts_ops_actions','ts_ops_bookings','ts_ops_timesheets','ts_ops_invoices','ts_ops_incidents','ts_ops_availability','ts_ops_agreements','ts_ops_practice_checks','ts_nurse_preferences','ts_nurse_weekly_hours','ts_nurse_date_overrides','ts_nurse_evidence','ts_nurse_payment_events','ts_nurse_notice_outbox','ts_nurse_references','ts_nurse_onboarding','ts_onboarding_wizard_drafts','ts_application_review_history'];const results=await Promise.allSettled(names.map(fetchTable));state={};const errors=[];results.forEach((r,i)=>{state[names[i]]=r.status==='fulfilled'?r.value:[];if(r.status==='rejected')errors.push(r.reason.message)});$('stamp').textContent='Updated '+new Date().toLocaleTimeString('en-GB');// Read the authoritative section statuses from the SAME RPC used by the application review pack.
  // Never substitute a guessed alert from overall onboarding state.
  const nurses=state.ts_nurse_onboarding||[];
  const settled=await Promise.allSettled(nurses.slice(0,100).map(async row=>{
    const {data,error}=await db.rpc('ts_admin_section_list',{p_nurse:row.nurse_id});
    if(error)throw Error(row.nurse_id.slice(0,8)+': '+error.message);
    return [row.nurse_id,Array.isArray(data)?data:[]];
  }));
  const fresh=new Map(),reviewErrors=[];
  settled.forEach((r,i)=>{if(r.status==='fulfilled')fresh.set(r.value[0],r.value[1]);else reviewErrors.push(r.reason?.message||String(r.reason))});
  liveSectionReviews=fresh;sectionReviewErrors=reviewErrors;
  const allErrors=[...errors,...reviewErrors.map(x=>'Section review: '+x)];
  notify(allErrors.length?'Some data could not load: '+allErrors.join(' | '):'Live records loaded. Figures reflect stored data only.',!!allErrors.length);render();if(opsEnhancement)opsEnhancement.onRefresh();refreshGeneralUnread().catch(e=>{console.warn('General message alerts unavailable',e);notify('General message alerts unavailable: '+e.message,true)})}finally{loading=false}}
const data=t=>state[t]||[],count=(t,f)=>data(t).filter(f).length;
const card=(label,value,section)=>`<button class="ops-card ops-kpi" data-go="${esc(section)}"><small>${esc(label)}</small><strong>${esc(value)}</strong><span>Open records →</span></button>`;
const record=(fields,actions='')=>`<div class="ops-record">${fields.map(([a,b])=>`<p><b>${esc(a)}:</b> ${esc(b)}</p>`).join('')}<div class="ops-actions">${actions}</div></div>`;
const button=(label,action,id,secondary=false)=>`<button type="button" class="${secondary?'secondary':''}" data-act="${esc(action)}" data-id="${esc(id)}">${esc(label)}</button>`;
const empty=()=>'<p>No records in this category.</p>';
function region(p){const raw=String(p.postcode||p.area||p.location||'').trim().toUpperCase();return raw?raw.split(/\s+/)[0].replace(/[0-9].*$/,'')||raw:'Not recorded'}
function regional(){let html='<div class="ops-grid">';for(const [label,arr] of [['Nurses',data('ts_profiles').filter(p=>p.role==='nurse')],['Practices',data('ts_profiles').filter(p=>p.role==='practice')],['Shifts',data('ts_jobs')]]){const groups={};arr.forEach(p=>{const r=region(p);groups[r]=(groups[r]||0)+1});const max=Math.max(1,...Object.values(groups));html+=`<div class="ops-card"><h2>${label} by postcode prefix / area</h2>${Object.entries(groups).sort((a,b)=>b[1]-a[1]).map(([r,n])=>`<p>${esc(r)}: ${n}</p><div class="ops-bar"><i style="width:${n/max*100}%"></i></div>`).join('')||empty()}</div>`}return html+'</div><p class="ops-mapnote">No exact address pins or geocoding. Region is estimated from available profile fields and must be checked before using for planning.</p>'}
function nurseReadiness(id){
 const pref=data('ts_nurse_preferences').find(p=>p.nurse_id===id);
 const hours=data('ts_nurse_weekly_hours').filter(h=>h.nurse_id===id&&h.available);
 const today=new Date().toISOString().slice(0,10);
 const evidence=data('ts_nurse_evidence').filter(e=>e.nurse_id===id&&e.status==='verified'&&(!e.expires_on||e.expires_on>=today));
 const required=['gdc','indemnity','life_support','safeguarding','qualification'];
 const missing=required.filter(k=>!evidence.some(e=>e.kind===k));
 const refs=data('ts_nurse_references').filter(r=>r.nurse_id===id&&r.status==='verified');
 const ready=!!(pref?.profile_complete&&hours.length&&missing.length===0&&refs.length>=2&&pref.years_experience!==null&&pref.years_experience!==undefined&&String(pref.education_summary||'').trim());
 return {ready,pref,hours,missing,refs};
}
function autoActions(){
 const items=[];const add=(type,id,title,section,priority='normal',resolution='')=>items.push({type,id,title,section,priority,resolution});
 data('ts_profiles').filter(p=>p.review==='pending'&&(p.role==='practice'||(p.role==='nurse'&&nurseReadiness(p.id).ready))).forEach(p=>add('profile',p.id,`Review completed ${p.role} onboarding: ${p.full_name||p.id}`,p.role==='nurse'?'Dental Nurses':'Dental Practices','high','approve/reject'));
 data('ts_compliance_documents').filter(d=>d.status==='pending').forEach(d=>add('document',d.id,`Verify uploaded certificate ${d.type_code||d.id}`,'Compliance','high','verify/reject'));
 data('ts_nurse_references').filter(r=>['pending','requested'].includes(r.status)).forEach(r=>add('reference',r.id,`Verify professional reference ${r.referee_name}`,'Dental Nurses','high','contact referee'));
 data('ts_nurse_evidence').filter(d=>d.status==='pending').forEach(d=>add('new-evidence',d.id,`Verify nurse evidence ${d.kind}`,'Compliance','high','review evidence'));
 data('ts_jobs').filter(j=>j.status==='pending').forEach(j=>add('job',j.id,`Review shift: ${j.title||j.id}`,'Shifts','high','publish'));
 data('ts_applications').filter(a=>a.status==='interested').forEach(a=>add('application',a.id,`Review nurse interest ${a.id}`,'Matching','normal','propose'));
 data('ts_applications').filter(a=>a.status==='selected').forEach(a=>add('selected',a.job_id,`Confirm selected booking for shift ${a.job_id}`,'Bookings','high','confirm'));
 data('ts_ops_timesheets').filter(t=>['submitted','disputed'].includes(t.status)).forEach(t=>add('timesheet',t.id,`Review timesheet ${t.id}`,'Timesheets','high','review'));
 data('ts_ops_incidents').filter(i=>i.status!=='resolved').forEach(i=>add('incident',i.id,`Resolve incident: ${i.summary}`,'Incidents',i.severity,'resolve'));
 data('ts_ops_bookings').filter(b=>b.status==='replacement_required').forEach(b=>add('replacement',b.id,`Arrange replacement for booking ${b.id}`,'Bookings','critical','replacement'));
 const today=new Date().toISOString().slice(0,10);
 data('ts_ops_invoices').filter(i=>i.status==='issued'&&i.due_on<today&&Number(i.paid_amount)<Number(i.net_amount)+Number(i.vat_amount)).forEach(i=>add('invoice',i.id,`Overdue invoice ${i.invoice_number}`,'Finance & VAT','high','payment'));
 data('ts_ops_agreements').filter(a=>a.status==='pending').forEach(a=>add('agreement',a.id,`Agreement awaiting acceptance ${a.agreement_type}`,'Agreements','normal','acceptance'));
 data('ts_ops_practice_checks').filter(c=>c.outcome==='pending').forEach(c=>add('practice-check',c.id,`Practice verification ${c.check_type}`,'Practice Checks','normal','verification'));
 return items;
}
function taskButton(a){return `<button type="button" data-task="${esc(a.type)}" data-id="${esc(a.id)}">Review record →</button>`}
function taskList(items){return items.map(a=>record([['Priority',a.priority],['Action',a.title],['Required',a.resolution]],taskButton(a))).join('')||empty()}
function actionDetail(type,id){const table={profile:'ts_profiles',document:'ts_compliance_documents','new-evidence':'ts_nurse_evidence',reference:'ts_nurse_references',job:'ts_jobs',application:'ts_applications',selected:'ts_jobs',timesheet:'ts_ops_timesheets',incident:'ts_ops_incidents',replacement:'ts_ops_bookings',invoice:'ts_ops_invoices',agreement:'ts_ops_agreements','practice-check':'ts_ops_practice_checks'}[type];const r=data(table).find(x=>x.id===id);if(!r)return '<p>Record no longer requires review. Refresh the dashboard.</p>';const fields=Object.entries(r).filter(([k])=>!['storage_path'].includes(k)).slice(0,20);let controls='';if(type==='profile'){
 const pref=data('ts_nurse_preferences').find(p=>p.nurse_id===id);
 const hours=data('ts_nurse_weekly_hours').filter(h=>h.nurse_id===id&&h.available);
 const nurse=r.role==='nurse';
 const evidence=data('ts_nurse_evidence').filter(d=>d.nurse_id===id&&d.status==='verified'&&(!d.expires_on||d.expires_on>=new Date().toISOString().slice(0,10)));const kinds=['gdc','indemnity','life_support','safeguarding','qualification'];const missing=kinds.filter(k=>!evidence.some(d=>d.kind===k));const refs=data('ts_nurse_references').filter(x=>x.nurse_id===id&&x.status==='verified');const ready=!nurse||(pref?.profile_complete&&hours.length>0&&missing.length===0&&refs.length>=2&&pref.years_experience!==null&&pref.years_experience!==undefined&&!!pref.education_summary);
 controls=(nurse?`<p><b>Onboarding:</b> ${ready?'Profile and availability recorded (compliance still requires separate verification)':'Can sign in and complete onboarding. Placement approval remains unavailable until all checks are complete.'}</p>${pref?record(Object.entries(pref).filter(([k])=>k!=='nurse_id')):''}<p>Available weekdays: ${hours.map(h=>h.weekday).join(', ')||'None'}</p><p>Missing verified evidence: ${missing.join(', ')||'None'}</p><p>Verified references: ${refs.length}/2 | Experience/education: ${pref?.years_experience??'Missing'} years / ${pref?.education_summary?'Provided':'Missing'}</p>`:'')+(ready?button('Approve','rpc-approve',id):'')+button('Reject','rpc-reject',id,true);
 }if(type==='job')controls=button('Publish shift','rpc-publish',id);if(type==='application')controls=button('Propose to practice','rpc-propose',id);if(type==='selected')controls=button('Confirm booking','rpc-confirm',id);if(type==='reference')controls='<p>Contact the referee, then record the outcome.</p><a href="references-review.html">Open reference review</a>';if(type==='new-evidence')controls='<p>Open the secure evidence reviewer to inspect the file and record a decision.</p><a href="evidence-review.html">Open evidence reviewer</a>';if(type==='document')controls='<p>Document verification must be completed in the existing compliance reviewer, with secure evidence viewing. Do not approve without inspecting the certificate.</p><a href="compliance-review.html">Open compliance reviewer</a>';
if(!controls)controls='<p>This record requires a genuine resolution in its operational workflow. No generic dismiss or Mark Complete is offered.</p>';
return `<div class="ops-card"><h2>Record requiring action</h2>${record(fields,controls)}<button data-back="1">Back to Action Centre</button></div>`}

function overview(){const p=data('ts_profiles'),j=data('ts_jobs'),b=data('ts_ops_bookings'),inv=data('ts_ops_invoices').filter(i=>i.status==='issued');const gbp=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n);const net=inv.reduce((s,i)=>s+Number(i.net_amount||0),0),vat=inv.reduce((s,i)=>s+Number(i.vat_amount||0),0);return `<div class="ops-kpis">${card('Registered nurses',p.filter(x=>x.role==='nurse').length,'Dental Nurses')}${card('Dental practices',p.filter(x=>x.role==='practice').length,'Dental Practices')}${card('Open shifts',j.filter(x=>x.status==='published').length,'Shifts')}${card('Confirmed bookings',b.filter(x=>x.status==='confirmed').length,'Bookings')}${card('Completed bookings',b.filter(x=>x.status==='completed').length,'Bookings')}${card('Applications in review',count('ts_nurse_onboarding',a=>['submitted','under_review','changes_required'].includes(a.state)),'Nurse Applications')}${card('Action items',autoActions().length+count('ts_ops_actions',a=>a.status==='open'),'Action Centre')}${card('Issued invoice net',gbp(net),'Finance & VAT')}${card('Output VAT on issued invoices',gbp(vat),'Finance & VAT')}</div><div class="ops-grid"><div class="ops-card"><h2>Requires your attention</h2>${autoActions().slice(0,12).map(a=>record([['Task',a.title]],taskButton(a))).join('')||'<p>No automatic alerts from the available records.</p>'}${button('Open Action Centre','go','Action Centre')}</div><div class="ops-card"><h2>Business coverage</h2>${regional()}</div></div><p class="ops-mapnote">Unfilled shifts and fill rate require agreed lifecycle definitions and accurate job statuses. Revenue here is issued invoice value, not cash received.</p>`}
function actions(){const a=autoActions();return `<div class="ops-card"><h2>Requires your decision (${a.filter(x=>!['invoice','agreement'].includes(x.type)).length})</h2>${taskList(a.filter(x=>!['invoice','agreement'].includes(x.type)))}</div><div class="ops-card"><h2>Upcoming and at risk (${a.filter(x=>['invoice','agreement'].includes(x.type)).length})</h2>${taskList(a.filter(x=>['invoice','agreement'].includes(x.type)))}</div><div class="ops-card"><h2>How actions close</h2><p>Actions are calculated from underlying records. When an authorised decision changes the record's status, the item disappears from this queue. There is no manual completion button.</p><p>Refresh to capture changes made in another session.</p></div>`}
function profiles(role){const rows=data('ts_profiles').filter(p=>p.role===role);return `<div class="ops-card"><h2>${role==='nurse'?'Dental Nurses':'Dental Practices'} (${rows.length})</h2>${rows.map(p=>record([['Name',p.full_name||p.practice_name||p.id],['Account',p.review==='approved'?'Approved for opportunities':'Can sign in; onboarding '+(p.role==='nurse'?(nurseReadiness(p.id).ready?'ready for review':'in progress'):'pending review')],['Area',region(p)],['GDC',role==='nurse'?p.gdc_number||'Not recorded':'Not applicable'],['Email',p.email||'']],p.role==='nurse'&&p.review==='approved'?`<button type="button" class="ts-profile-message" data-general-profile="${esc(p.id)}">Open nurse communications →</button>`:p.review==='pending'&&p.role==='nurse'&&!nurseReadiness(p.id).ready?'Onboarding in progress':p.review==='pending'?button('Review in marketplace','marketplace',p.id):'')).join('')||empty()}</div>`}
function generic(name){const t=tables[name],rows=data(t);const statuses={Bookings:['confirmed','in_progress','completed','cancelled','replacement_required'],Timesheets:['awaiting','submitted','approved','disputed'],Incidents:['open','investigating','resolved'],'Finance & VAT':['draft','issued','void'],Agreements:['pending','accepted','superseded']};let h=`<div class="ops-card"><h2>${esc(name)} (${rows.length})</h2>`;if(name==='Incidents')h+=`<form id="new-incident"><label>Incident type<input name="kind" required></label><label>Summary<input name="summary" required></label><label>Severity<select name="severity"><option>normal</option><option>high</option><option>critical</option></select></label><button>Add incident</button></form>`;if(name==='Finance & VAT')h+=`<form id="new-invoice"><label>Invoice number<input name="invoice_number" required></label><label>Net amount (£)<input name="net_amount" type="number" min="0" step="0.01" required></label><label>VAT amount (£)<input name="vat_amount" type="number" min="0" step="0.01" required></label><button>Create draft invoice record</button></form><p>Draft records are not issued invoices or payment requests.</p>`;h+=rows.map(r=>record(Object.entries(r).filter(([k])=>!['notes'].includes(k)).slice(0,12),statuses[name]?`<label>Change status<select data-status="${esc(r.id)}" data-table="${t}">${statuses[name].map(s=>`<option ${r.status===s?'selected':''}>${s}</option>`).join('')}</select></label>${button('Save status','save-status',r.id)}`:'' )).join('')||empty();return h+'</div>'}
  // Existing Control Centre: administrator evidence review module.
  const evidenceKinds={gdc:'GDC registration',identity:'Proof of identity',proof_of_address:'Proof of address',rtw:'Right to work',dbs:'Enhanced DBS',indemnity:'Professional indemnity',hepb:'Hepatitis B / occupational health',bls:'Life support',life_support:'Life support (legacy)',safeguarding:'Safeguarding',qualification:'Qualification',cv:'CV'};
  let evidenceNurse='';
  function evidenceReview(){
    const nurses=data('ts_profiles').filter(p=>p.role==='nurse');
    const rows=data('ts_nurse_evidence').filter(e=>!evidenceNurse||e.nurse_id===evidenceNurse);
    return `<div class="ops-card"><h2>Nurse evidence review</h2><p>Review documents individually. A rejected document requires a clear explanation so the nurse can resubmit it.</p>
      <label>Select nurse <select id="evidence-nurse"><option value="">All nurses</option>${nurses.map(n=>`<option value="${esc(n.id)}" ${evidenceNurse===n.id?'selected':''}>${esc(n.full_name||n.email||n.id)}</option>`).join('')}</select></label>
      <p>Documents: ${rows.length}. Private files are opened using short-lived signed URLs.</p>
      ${rows.map(r=>`<div class="ops-record" style="margin:12px 0;padding:16px;border:1px solid #cfe1e5;border-radius:12px">
        <b>${esc(evidenceKinds[r.kind]||r.kind)}</b> · ${esc(r.original_name)}<br>
        <small>Uploaded: ${esc(r.uploaded_at||'')} · Status: ${esc(r.status||'pending')} · Expires: ${esc(r.expires_on||'Not applicable')}</small>
        ${r.review_note?`<p><b>Review note:</b> ${esc(r.review_note)}</p>`:''}
        <div class="ops-actions"><button type="button" data-evidence-open="${esc(r.id)}">Open secure document</button></div>
        <label>Review comment <textarea data-evidence-note="${esc(r.id)}" placeholder="For example: Image is blurry. Please upload a clear copy showing the full document.">${esc(r.review_note||'')}</textarea></label>
        <div class="ops-actions"><button type="button" data-evidence-review="verified" data-id="${esc(r.id)}">Accept</button>
        <button type="button" data-evidence-review="rejected" data-id="${esc(r.id)}">Request resubmission / Reject</button></div>
      </div>`).join('')||empty()}
      <h3>Administrator upload on behalf of nurse</h3>
      <form id="admin-evidence-upload"><label>Nurse <select name="nurse_id" required><option value="">Select nurse</option>${nurses.map(n=>`<option value="${esc(n.id)}" ${evidenceNurse===n.id?'selected':''}>${esc(n.full_name||n.email||n.id)}</option>`).join('')}</select></label>
      <label>Document category <select name="kind" required>${Object.entries(evidenceKinds).filter(([k])=>k!=='life_support').map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('')}</select></label>
      <label>Expiry date (if applicable) <input type="date" name="expires_on"></label>
      <label>Source / internal note <textarea name="source_note" required placeholder="Received securely from nurse on date; reason for administrator upload"></textarea></label>
      <label>PDF / JPEG / PNG, maximum 5MB <input type="file" name="file" accept="application/pdf,image/jpeg,image/png" required></label>
      <button type="submit">Upload on nurse's behalf</button></form>
      <p>Admin uploads are recorded as pending until separately reviewed. Do not use personal messaging accounts for sensitive evidence.</p></div>`;
  }
  async function openEvidence(id){
    const item=data('ts_nurse_evidence').find(e=>e.id===id);if(!item)throw Error('Evidence record not found');
    const {data:link,error}=await db.storage.from('ts-nurse-evidence').createSignedUrl(item.object_path,60);
    if(error)throw error;
    const a=document.createElement('a');a.href=link.signedUrl;a.target='_blank';a.rel='noopener noreferrer';document.body.append(a);a.click();a.remove();
  }
  async function reviewEvidence(id,status){
    const field=document.querySelector(`[data-evidence-note="${id}"]`);
    const note=field?.value.trim()||'';
    if(status==='rejected'&&!note)throw Error('Explain why the nurse must resubmit this document.');
    const {error}=await db.rpc('ts_admin_evidence_review',{p_evidence:id,p_status:status,p_note:note||null});
    if(error)throw error;notify(status==='verified'?'Document accepted and saved.':'Document rejected and saved. Check nurse replacement access.');await load();
  }
  async function uploadEvidence(form){
    const f=new FormData(form),file=f.get('file'),nurse=f.get('nurse_id'),kind=f.get('kind');
    if(!file||!file.size||file.size>5*1024*1024||!['application/pdf','image/jpeg','image/png'].includes(file.type))throw Error('Select a PDF, JPEG or PNG file up to 5MB.');
    if(!nurse||!evidenceKinds[kind])throw Error('Choose a nurse and valid document type.');
    const extension=file.type==='application/pdf'?'pdf':file.type==='image/png'?'png':'jpg';
    const path=`${nurse}/admin-${crypto.randomUUID()}.${extension}`;
    const {error:uploadError}=await db.storage.from('ts-nurse-evidence').upload(path,file,{contentType:file.type,upsert:false});
    if(uploadError)throw uploadError;
    const {error}=await db.rpc('ts_admin_evidence_add',{p_nurse:nurse,p_kind:kind,p_path:path,p_filename:file.name,p_expiry:f.get('expires_on')||null,p_note:f.get('source_note')});
    if(error)throw Error('File uploaded but record insertion failed. Do not upload again until the storage object is reconciled: '+error.message);
    await load();
  }
  let packNurse = null;
  const safeJson = value => { try { return typeof value === 'string' ? JSON.parse(value) : (value || {}); } catch { return {}; } };
  const bankFields = /bank|sort_code|account_number|declaration/i;
  const sectionLabels = {personal:'About You',professional:'Professional Profile',availability:'Availability and Travel',documents:'Documents and References',payment:'Payment Details'};
  function applicationQueue(){
    const needsReview=r=>(liveSectionReviews.get(r.nurse_id)||[]).some(s=>s.status==='resubmitted');
      const rows=data('ts_nurse_onboarding').slice().sort((a,b)=>Number(needsReview(b))-Number(needsReview(a))||String(b.submitted_at||b.updated_at||'').localeCompare(String(a.submitted_at||a.updated_at||'')));
    const labels={submitted:'Awaiting review',under_review:'Review in progress',changes_required:'Action required',approved:'Approved',rejected:'Rejected'};
    const palette=['#087e8b','#6d55a1','#b15d38','#247b60','#a34778','#4265aa','#997020','#497b84'];
    const hue=id=>{let h=2166136261;for(const c of String(id)){h=Math.imul(h^c.charCodeAt(0),16777619)}return palette[(h>>>0)%palette.length]};
    const cards=rows.map(r=>{const profile=data('ts_profiles').find(x=>x.id===r.nurse_id)||{};
      const sectionRows=liveSectionReviews.get(r.nurse_id)||[];
        const newlyReceived=sectionRows.filter(s=>s.status==='resubmitted');
        const awaitingNurse=sectionRows.some(s=>s.status==='awaiting_nurse');
        const labelNew=newlyReceived.map(s=>({personal:'About You',professional:'Professional Profile',availability:'Availability and Travel',references:'Professional References',documents:'Evidence and Documents',payment:'Payment Details'}[s.section_key]||s.section_key)).join(', ');
        const name=profile.full_name||r.nurse_id;const initials=String(name).split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
      const docs=data('ts_nurse_evidence').filter(x=>x.nurse_id===r.nurse_id);
      const verified=docs.filter(x=>x.status==='verified').length;
      const date=r.submitted_at?new Date(r.submitted_at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'Not submitted';
      return `<article class="ts-queue-card ${newlyReceived.length?'ts-queue-new':''}" style="--nurse-accent:${hue(r.nurse_id)}"><div class="ts-queue-head"><div class="ts-queue-avatar">${esc(initials)}</div><div><h3>${esc(name)}</h3><span class="ts-queue-ref">Application ${esc(String(r.nurse_id).slice(0,8).toUpperCase())}</span></div><span class="ts-queue-status" data-new-info="${newlyReceived.length>0}">${esc(newlyReceived.length?'NEW INFORMATION RECEIVED':awaitingNurse?'Awaiting nurse response':labels[r.state]||r.state)}</span></div>${newlyReceived.length?`<div class="ts-queue-alert" role="status"><span class="ts-alert-light" aria-hidden="true"></span><div><strong>New information received</strong><small>${esc(labelNew)} resubmitted and awaiting your review.</small></div></div>`:''}${generalUnread.get(r.nurse_id)?`<div class="ts-chat-alert" role="status"><span class="ts-alert-light" aria-hidden="true"></span><strong>New nurse message · ${generalUnread.get(r.nurse_id)} unread</strong></div>`:''}<div class="ts-queue-facts"><span>Submitted <strong>${esc(date)}</strong></span><span>Evidence <strong>${docs.length} received</strong></span><span>Verified <strong>${verified}</strong></span></div><button type="button" class="ts-queue-open" data-pack="${esc(r.nurse_id)}">Review application <span aria-hidden="true">→</span></button></article>`;
    }).join('');
    return `<section class="ts-queue"><div class="ts-queue-intro"><div><small>TOOTHSCOUT / APPLICATION WORKSPACE</small><h2>Nurse applications</h2><p>Review submissions, evidence and decisions in one place.</p></div><div class="ts-queue-total"><strong>${rows.length}</strong><span>Applications</span></div></div><div class="ts-queue-grid">${cards||'<p>No applications received yet.</p>'}</div></section>`;
  }
    function applicationPack(id){
      const a=data('ts_nurse_onboarding').find(x=>x.nurse_id===id);
      if(!a)return '<div class="ops-card">Application unavailable. Refresh the dashboard.</div>';
      const p=data('ts_profiles').find(x=>x.id===id)||{};
      const draft=data('ts_onboarding_wizard_drafts').find(x=>x.nurse_id===id);
      const d=safeJson(draft?.answers);
      const evidence=data('ts_nurse_evidence').filter(x=>x.nurse_id===id).sort((x,y)=>String(y.uploaded_at||'').localeCompare(String(x.uploaded_at||'')));
      const statusText={submitted:'Awaiting review',under_review:'Review in progress',changes_required:'Corrections requested',approved:'Approved',rejected:'Rejected'};
      const status=statusText[a.state]||a.state;
      const stages=['submitted','under_review','changes_required','approved'];
      const active=stages.indexOf(a.state);
      const progressHtml=`<nav class="ts-stage-track" aria-label="Application review progress">${stages.map((stage,i)=>`${stage==='submitted'?`<span class="ts-stage ${i===active?'ts-stage-active':''} ${i<active?'ts-stage-done':''}">${esc(statusText[stage])}</span>`:((stage==='under_review'&&a.state==='submitted')||(stage==='changes_required'&&['submitted','under_review'].includes(a.state))||(stage==='approved'&&['submitted','under_review'].includes(a.state)))?`<button type="button" class="ts-stage ts-stage-action" data-stage-action="${stage}" aria-label="${esc(statusText[stage])}">${esc(statusText[stage])} →</button>`:`<span class="ts-stage ${i===active?'ts-stage-active':''} ${i<active?'ts-stage-done':''}">${esc(statusText[stage])}</span>`}`).join('')}</nav>`;
      const show=(key)=>{if(!draft||!draft.answers||Object.keys(d).length===0)return 'Unavailable: saved answers not loaded';const v=d[key];return Array.isArray(v)?v.join(', '):v==null||v===''?'Not provided':String(v)};
      const field=(label,key)=>`<div class="ts-field"><dt>${esc(label)}</dt><dd>${esc(show(key))}</dd></div>`;
      const feedback=(key)=>`<div class="ts-section-feedback"><label>Feedback for ${esc(sectionLabels[key])}<textarea data-review-comment="${esc(key)}" placeholder="Explain exactly what should be checked or corrected"></textarea></label><label class="ts-checkline"><input type="checkbox" data-review-request="${esc(key)}"> Request correction for this section</label></div>`;
      const section=(title,body,open=false)=>`<details class="ts-review-section" ${open?'open':''}><summary><span>${esc(title)}</span><span class="ts-chevron" aria-hidden="true">⌄</span></summary><div class="ts-review-body">${body}${feedback(({ '01':'personal','02':'professional','03':'availability','04':'documents','05':'documents','06':'payment'})[title.slice(0,2)]||'personal')}</div></details>`;
      const refs=[1,2].map(n=>{
        const keys=['practice','location','nurse_role','name','role','email','phone','from','until'];
        return `<div class="ts-reference"><h4>Reference ${n}</h4><dl class="ts-fields">${keys.map(k=>field(k.replaceAll('_',' '),'ref'+n+'_'+k)).join('')}</dl></div>`;
      }).join('');
      const documentRows=evidence.map(e=>`<div class="ts-document"><div class="ts-document-head"><div><strong>${esc(evidenceKinds[e.kind]||e.kind)}</strong><small>${esc(e.original_name||'Document')} · ${esc(e.uploaded_at?new Date(e.uploaded_at).toLocaleDateString('en-GB'):'Date not recorded')}</small></div><span class="ts-state">${esc(e.status||'pending')}</span></div><div class="ts-document-actions"><button type="button" data-evidence-open="${esc(e.id)}">View document ↗</button><button type="button" data-evidence-review="verified" data-id="${esc(e.id)}" ${e.status==='verified'?'disabled':''}>${e.status==='verified'?'Accepted ✓':'Accept document'}</button><button type="button" data-evidence-review="rejected" data-id="${esc(e.id)}" ${e.status==='rejected'?'disabled':''}>${e.status==='rejected'?'Rejected':'Reject / request replacement'}</button></div><label class="ts-comment">Administrator comment (optional)<textarea data-evidence-note="${esc(e.id)}" placeholder="For example, the image is blurred or the PDF cannot be opened.">${esc(e.review_note||'')}</textarea></label><small>Accept or reject this evidence using the controls above. Rejection requires a comment; replacement access for the nurse must be verified separately.</small></div>`).join('');
      const history=data('ts_application_review_history').filter(h=>h.nurse_id===id).sort((x,y)=>String(y.created_at).localeCompare(String(x.created_at)));
      const historyHtml=`<section class="ts-review-history"><h3>Review history and previous feedback</h3>${history.map(h=>`<article class="ts-history-entry"><strong>${esc(sectionLabels[h.section_key]||h.section_key)} · ${esc(h.event_kind)}</strong><small>Revision ${esc(h.revision)} · ${esc(new Date(h.created_at).toLocaleString('en-GB'))}</small><p>${esc(h.comment_text)}</p>${h.answer_snapshot?`<details><summary>Previous answers at this review</summary><pre>${esc(JSON.stringify(h.answer_snapshot,null,2))}</pre></details>`:''}</article>`).join('')||'<p>No recorded review comments yet. Earlier messages sent before this history system was installed are not recoverable here.</p>'}</section>`;
      const pending=evidence.filter(e=>!['verified','rejected'].includes(e.status)).length;
      const reviews=section('01 · Personal details',`<dl class="ts-fields">${[['First name','first_name'],['Last name','last_name'],['Email','email'],['Telephone','phone'],['Address line 1','address_line1'],['Address line 2','address_line2'],['Town or city','address_town'],['County','address_county'],['Postcode','postcode']].map(([l,k])=>field(l,k)).join('')}</dl>`,true)
      +section('02 · Professional profile',`<dl class="ts-fields">${[['GDC registration','gdc'],['Years of experience','experience'],['Software','software'],['Specialisms','specialisms'],['Reception preference','reception_willing']].map(([l,k])=>field(l,k)).join('')}</dl>`)
      +section('03 · Availability and travel',`<dl class="ts-fields">${[['Working days','days'],['Travel radius','radius'],['Transport','transport']].map(([l,k])=>field(l,k)).join('')}</dl>`)
      +section('04 · Professional references',`<div class="ts-reference-grid">${refs}</div>`)
      +section(`05 · Evidence and documents (${evidence.length})`,`<p class="ts-subtle">${pending} document checks remain outstanding. Existing secure document links are preserved.</p><div class="ts-documents">${documentRows||'<p>No evidence records visible.</p>'}</div>`)
      +section('06 · Payment details',`<div class="ts-payment" id="ts-admin-bank"><p><button type="button" data-bank-read="masked">View banking details</button> <button type="button" data-bank-read="reveal">Reveal account numbers</button><div id="ts-bank-result" aria-live="polite">Bank details are restricted and access is audited.</div></p></div>`);
      return `<div class="ts-application"><div class="ts-application-hero"><button type="button" class="ts-back" data-pack-back="1">← Back to applications</button><div class="ts-hero-row"><div><small>TOOTHSCOUT · APPLICATION REVIEW</small><h2>${esc(p.full_name||id)}</h2><p>Submitted ${esc(a.submitted_at?new Date(a.submitted_at).toLocaleString('en-GB'):'Not recorded')} · Revision ${esc(a.revision||1)}</p></div><span class="ts-status-badge">${esc(status)}</span></div><div class="ts-application-metrics"><div><strong>${evidence.length}</strong><span>Documents received</span></div><div><strong>${evidence.filter(x=>x.status==='verified').length}</strong><span>Verified</span></div><div><strong>${pending}</strong><span>Awaiting checks</span></div></div></div><div id="ts-pack-general" class="ts-pack-general" aria-label="General ToothScout conversation"></div><div class="ts-review-layout"><main class="ts-review-main">${progressHtml}${reviews}</main><aside class="ts-review-aside"><div class="ts-decision"><small>REVIEW CONTROL</small><h3>Application decision</h3><p class="ts-subtle">Current status: <strong>${esc(status)}</strong></p>${a.state==='submitted'?'<button type="button" class="ts-primary" data-pack-action="start_review">Start review</button>':'<p class="ts-current">Review has started. Continue checking the application.</p>'}<label>General message (optional)<textarea id="ts-pack-note" placeholder="Explain what needs updating, if applicable"></textarea></label><p class="ts-subtle">Select sections needing corrections:</p>${Object.entries(sectionLabels).map(([k,v])=>`<label class="ts-checkline"><input type="checkbox" data-pack-section="${esc(k)}"> ${esc(v)}</label>`).join('')}<button type="button" class="ts-primary" data-pack-action="request_changes" ${!['submitted','under_review','changes_required'].includes(a.state)?'disabled':''}>Send section feedback</button> <button type="button" data-pack-action="approved">Approve application</button> <button type="button" data-pack-action="rejected">Reject application</button><p class="ts-subtle">Status changes are saved to Supabase and reflected in the nurse tracker. Approval requires verified evidence, references and professional checks.</p></div></aside></div></div>`;
    }
  async function readBank(reveal){
 if(!packNurse)throw Error('Select an application');
 if(reveal&&!confirm('Reveal sensitive bank details? This access is audited.'))return;
 const {data,error}=await db.rpc('ts_admin_bank_read',{p_nurse:packNurse,p_reveal:reveal});
 if(error)throw Error(error.message);
 const x=Array.isArray(data)?data[0]:data;
 const target=document.getElementById('ts-bank-result');
 if(target)target.textContent=x?`Account holder: ${x.account_holder} | Bank: ${x.bank_name} | Sort code: ${x.sort_code} | Account number: ${x.account_number}`:'No bank details supplied.';
}
async function packDecision(action){
    if(!packNurse)throw Error('Select an application');
      if(!data('ts_onboarding_wizard_drafts').some(x=>x.nurse_id===packNurse&&x.answers&&Object.keys(safeJson(x.answers)).length))throw Error('Submitted answers unavailable. Decision blocked to protect application data.');
      const note=document.getElementById('ts-pack-note')?.value.trim()||'';
      const commentFields=[...document.querySelectorAll('[data-review-comment]')];
      const comments=commentFields.map(x=>({section:x.dataset.reviewComment,comment:x.value.trim()})).filter(x=>x.comment);
      const sections=[...new Set([...document.querySelectorAll('[data-review-request]:checked')].map(x=>x.dataset.reviewRequest))];
      if(action==='request_changes'){throw Error('Use the field-specific correction review panel above.');
        if(!sections.length)throw Error('Select at least one section requiring correction.');
        for(const key of sections){if(!comments.some(c=>c.section===key)&&!note)throw Error('Add a comment for '+sectionLabels[key]+' or provide a general message.');}
        const {error}=await db.rpc('ts_review_send_feedback',{p_nurse:packNurse,p_comments:comments,p_sections:sections,p_general:note||null});
        if(error)throw Error('Supabase rejected feedback: '+error.message);
        await load();notify('Section feedback saved. Nurse status updated; email delivery must be checked separately.');return;
      }
    const final=['approved','rejected'].includes(action);
    if(final&&!confirm(`Confirm final ${action} decision?`))return;
    const {error}=final
      ? await db.rpc('ts_application_final_decision',{p_nurse:packNurse,p_decision:action,p_note:note||null})
      : await db.rpc('ts_onboarding_admin_decide',{p_nurse_id:packNurse,p_action:action,p_note:note||null,p_sections:sections});
    if(error)throw Error(`Supabase rejected this decision: ${error.message}`);
    await load();
    notify('Application status saved in Supabase. Check the nurse tracker; email delivery is separate.');
  }
  let generalNurse=null;let generalUnread=new Map();
  function renderPackSectionHistory(nurse){
    const records=data('ts_application_review_history').filter(h=>h.nurse_id===nurse).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
    const sections=[...document.querySelectorAll('.ts-review-section')];
    const sectionKeys=['personal','professional','availability','references','documents','payment'];
    const aliases={personal:['personal'],professional:['professional'],availability:['availability'],references:['references'],documents:['documents'],payment:['payment']};
    sections.slice(0,6).forEach((section,i)=>{
      section.querySelectorAll('.ts-section-history').forEach(x=>x.remove());
      const key=sectionKeys[i];const events=records.filter(h=>(aliases[key]||[key]).includes(h.section_key)||key==='references'&&h.section_key==='documents_and_references'||key==='documents'&&h.section_key==='documents_and_references');
      const details=document.createElement('details');details.className='ts-section-history';const summary=document.createElement('summary');summary.textContent='Review history ('+events.length+')';details.append(summary);
      if(!events.length){const empty=document.createElement('p');empty.textContent='No recorded review events for this section.';details.append(empty)}
      for(const event of events){const article=document.createElement('article');article.className='ts-history-entry';const title=document.createElement('strong');title.textContent=(event.event_kind||'Review event').replaceAll('_',' ');const date=document.createElement('small');date.textContent='Revision '+(event.revision??'')+' · '+new Date(event.created_at).toLocaleString('en-GB');const comment=document.createElement('p');comment.textContent=event.comment_text||'';article.append(title,date,comment);
        if(event.answer_snapshot){const prior=document.createElement('details');const caption=document.createElement('summary');caption.textContent='Previous submitted answers';const pre=document.createElement('pre');pre.textContent=JSON.stringify(event.answer_snapshot,null,2);prior.append(caption,pre);article.append(prior)}details.append(article)}
      section.querySelector('.ts-review-body')?.append(details);
    });
  }
  async function refreshGeneralUnread(){
    const {data:messages,error}=await db.from('ts_general_correspondence').select('nurse_id,sender_role,created_at').eq('sender_role','nurse').order('created_at',{ascending:false}).limit(500);
    if(error)throw error;
    const {data:reads,error:readError}=await db.from('ts_general_message_reads').select('nurse_id,last_read_at').eq('admin_id',uid);if(readError)throw readError;
    const map=new Map((reads||[]).map(r=>[r.nurse_id,r.last_read_at]));const unread=new Map();
    for(const m of messages||[]){if(!map.has(m.nurse_id)||new Date(m.created_at)>new Date(map.get(m.nurse_id))){unread.set(m.nurse_id,(unread.get(m.nurse_id)||0)+1)}}
    const changed=JSON.stringify([...generalUnread])!==JSON.stringify([...unread]);generalUnread=unread;
    if(changed&&['Nurse Applications','General Messages'].includes(current)&&!document.hidden)render();
  }
  async function mountPackGeneralMessages(nurse){
    const host=document.getElementById('ts-pack-general');if(!host)return;
    host.replaceChildren();const heading=document.createElement('h3');heading.textContent='Message nurse · General conversation';const intro=document.createElement('p');intro.textContent='General onboarding messages are separate from section decisions. This conversation follows the nurse into their approved profile.';
    const details=document.createElement('details');details.className='ts-general-details';const summary=document.createElement('summary');summary.textContent='Open conversation';const list=document.createElement('div');list.className='ts-general-list';const status=document.createElement('p');status.setAttribute('role','status');
    const textarea=document.createElement('textarea');textarea.maxLength=5000;textarea.placeholder='Write a general reply to the nurse';textarea.setAttribute('aria-label','General message to nurse');const send=document.createElement('button');send.type='button';send.textContent='Send message';
    const loadMessages=async()=>{const {data,error}=await db.rpc('ts_general_messages_list',{p_nurse:nurse});if(error)throw error;list.replaceChildren();for(const m of data||[]){const item=document.createElement('article');item.className='ts-general-item';const who=document.createElement('strong');who.textContent=m.sender_role==='admin'?'ToothScout':'Nurse';const time=document.createElement('small');time.textContent=new Date(m.created_at).toLocaleString('en-GB');const body=document.createElement('p');body.textContent=m.body;item.append(who,time,body);list.append(item)}if(!data?.length)list.textContent='No general messages yet.'};
    send.onclick=async()=>{const body=textarea.value.trim();if(!body){status.textContent='Enter a message first.';return}send.disabled=true;try{const {error}=await db.rpc('ts_general_message_send',{p_nurse:nurse,p_body:body});if(error)throw error;textarea.value='';status.textContent='Message sent. Delivery notification is processed separately.';await loadMessages()}catch(e){status.textContent='Not sent: '+e.message}finally{send.disabled=false}};
    const mark=document.createElement('button');mark.type='button';mark.className='ts-mark-read';mark.textContent='Mark nurse messages as read';mark.onclick=async()=>{mark.disabled=true;try{const {error}=await db.from('ts_general_message_reads').upsert({nurse_id:nurse,admin_id:uid,last_read_at:new Date().toISOString()},{onConflict:'nurse_id,admin_id'});if(error)throw error;status.textContent='Messages marked as read.';await refreshGeneralUnread()}catch(e){status.textContent='Could not mark as read: '+e.message}finally{mark.disabled=false}};
    details.append(summary,list,textarea,send,mark,status);host.append(heading,intro,details);await loadMessages();
    if(generalUnread.get(nurse)){const badge=document.createElement('span');badge.className='ts-chat-badge';badge.textContent=generalUnread.get(nurse)+' new nurse message(s)';heading.append(badge)}
  }

  async function renderGeneralInbox(){
    const target=document.getElementById('ts-general-inbox-content');if(!target)return;
    const {data,error}=await db.from('ts_general_correspondence').select('id,nurse_id,sender_role,body,created_at').order('created_at',{ascending:false}).limit(500);
    if(error){target.textContent='Unable to load messages: '+error.message;return}
    const grouped=new Map();for(const row of data||[]){if(!grouped.has(row.nurse_id))grouped.set(row.nurse_id,[]);grouped.get(row.nurse_id).push(row)}
    target.replaceChildren();if(!grouped.size){target.textContent='No general messages yet.';return}
    for(const [id,rows] of grouped){if(generalNurse&&id!==generalNurse)continue;const profile=dataFromProfile(id);const card=document.createElement('section');card.className='ts-general-conversation';const heading=document.createElement('h3');heading.textContent=profile?.full_name||'Nurse '+id.slice(0,8);card.append(heading);
      for(const m of rows.slice().reverse()){const article=document.createElement('div');article.className='tc-thread-item '+(m.sender_role==='admin'?'tc-from-admin':'tc-from-nurse');const strong=document.createElement('strong');strong.textContent=m.sender_role==='admin'?'ToothScout':'Nurse';const time=document.createElement('small');time.textContent=new Date(m.created_at).toLocaleString('en-GB');const body=document.createElement('p');body.textContent=m.body;article.append(strong,time,body);card.append(article)}
      const input=document.createElement('textarea');input.maxLength=5000;input.placeholder='Reply to this nurse';input.setAttribute('aria-label','General reply for '+heading.textContent);
      const button=document.createElement('button');button.type='button';button.textContent='Send reply';const feedback=document.createElement('p');feedback.setAttribute('role','status');button.onclick=async()=>{const body=input.value.trim();if(!body){feedback.textContent='Enter a reply.';return}button.disabled=true;try{const {error}=await db.rpc('ts_general_message_send',{p_nurse:id,p_body:body});if(error)throw error;input.value='';await renderGeneralInbox()}catch(e){feedback.textContent='Not sent: '+e.message}finally{button.disabled=false}};
      card.append(input,button,feedback);target.append(card);
    }
  }
  function dataFromProfile(id){return data('ts_profiles').find(p=>p.id===id)}
function render(){const nav=$('nav');nav.innerHTML=modules.map(m=>`<button data-go="${esc(m)}" class="${current===m?'active':''}">${esc(m)}</button>`).join('');$('heading').textContent=current;let html='';if(selectedTask)html=actionDetail(selectedTask.type,selectedTask.id);else if(current==='Overview')html=overview();else if(['Live Operations','Calendar','Directory','System Health'].includes(current))html='<div id="ops-enhancement-root"></div>';else if(current==='Action Centre')html=actions();else if(current==='Nurse Applications')html=packNurse?applicationPack(packNurse):applicationQueue();else if(current==='General Messages')html='<div id="ts-general-inbox" class="ops-card"><h2>General ToothScout messages</h2><p>Messages are separate from application review decisions.</p><div id="ts-general-inbox-content">Loading...</div></div>';else if(current==='Dental Nurses')html=profiles('nurse');else if(current==='Dental Practices')html=profiles('practice');else if(current==='Regional Intelligence')html=regional();else if(current==='Evidence Review')html=evidenceReview();else if(current==='Compliance')html=`<div class="ops-card"><h2>Certificate verification</h2><p>${count('ts_compliance_documents',d=>d.status==='pending')} pending submissions.</p><a href="evidence-review.html">Open secure evidence reviewer</a> | <a href="compliance.html">Nurse upload page</a><p>Use the existing verified compliance administration controls for evidence review. This new dashboard does not replace those review permissions.</p></div>`;else if(current==='Shifts')html=`<div class="ops-card"><h2>Shifts</h2>${data('ts_jobs').map(j=>record(Object.entries(j).slice(0,12))).join('')||empty()}</div>`;else if(current==='Matching')html=`<div class="ops-card"><h2>Expressions of interest</h2>${data('ts_applications').map(a=>record(Object.entries(a).slice(0,12))).join('')||empty()}<p>Matching decisions remain in the existing marketplace administration workflow.</p></div>`;else if(tables[current])html=generic(current);else if(current==='Reports & Audit')html=`<div class="ops-card"><h2>Reports</h2><p>Current records: ${data('ts_profiles').length} profiles, ${data('ts_jobs').length} shifts, ${data('ts_ops_bookings').length} bookings.</p><p>Audit history remains in the existing marketplace database; this screen does not yet expose it.</p></div>`;else html=`<div class="ops-card"><h2>${esc(current)}</h2><p>This module needs a separate service or workflow before it can be operated here. No automated email, payments, contract signing or configuration changes are claimed.</p></div>`;$('view').innerHTML=html;if(opsEnhancement)opsEnhancement.render(current);if(current==='Nurse Applications'&&packNurse)mountAdminCorrections({db,nurse:packNurse,refresh:load});if(current==='Nurse Applications'&&packNurse){renderPackSectionHistory(packNurse);mountPackGeneralMessages(packNurse).catch(e=>notify('Messaging: '+e.message,true));}if(current==='General Messages')renderGeneralInbox().catch(e=>notify('General inbox unavailable: '+e.message,true));}
async function change(table,id,values){const {error}=await db.from(table).update(values).eq('id',id);if(error)throw Error(error.message);await load()}
async function insert(table,values){const {error}=await db.from(table).insert(values);if(error)throw Error(error.message);await load()}
document.addEventListener('click',async e=>{const profileMessage=e.target.closest('[data-general-profile]');if(profileMessage){generalNurse=profileMessage.dataset.generalProfile;current='General Messages';packNurse=null;render();return;}const pack=e.target.closest('[data-pack],[data-pack-back],[data-pack-action]');if(pack){try{if(pack.dataset.pack){packNurse=pack.dataset.pack;current='Nurse Applications';render()}else if(pack.dataset.packBack){packNurse=null;render()}else if(pack.dataset.packAction){pack.disabled=true;await packDecision(pack.dataset.packAction)}}catch(ex){
  const message=ex?.message||String(ex);
  notify(message,true);
  const panel=document.querySelector('.ts-decision');
  if(panel){let box=panel.querySelector('#ts-decision-feedback');if(!box){box=document.createElement('p');box.id='ts-decision-feedback';box.setAttribute('role','alert');panel.prepend(box)}box.textContent=message;box.style.cssText='padding:12px;border-radius:8px;background:#fff1ef;color:#8c2525;font-weight:700;overflow-wrap:anywhere';}
}finally{if(pack.isConnected)pack.disabled=false}return;}const stage=e.target.closest('[data-stage-action]');
 if(stage){
  try{
   const action=stage.dataset.stageAction;
   if(action==='changes_required'){
    const box=document.getElementById('ts-pack-note');
    box?.focus();box?.scrollIntoView({behavior:'smooth',block:'center'});
    notify('Select the sections requiring correction, enter a message, then choose Request section corrections.');
   }else{
    stage.disabled=true;
    await packDecision(action==='under_review'?'start_review':'approved');
    notify('Application decision saved. Notification queued; email delivery must be checked separately.');
   }
  }catch(ex){notify(ex.message,true)}finally{stage.disabled=false}return;
 }
 const bank=e.target.closest('[data-bank-read]');if(bank){try{bank.disabled=true;await readBank(bank.dataset.bankRead==='reveal')}catch(ex){notify(ex.message,true)}finally{bank.disabled=false}return;}const special=e.target.closest('[data-evidence-open],[data-evidence-review]');if(special){special.disabled=true;try{if(special.dataset.evidenceOpen)await openEvidence(special.dataset.evidenceOpen);else await reviewEvidence(special.dataset.id,special.dataset.evidenceReview)}catch(ex){notify(ex.message,true)}finally{special.disabled=false}return;}const go=e.target.closest('[data-go]');if(go){selectedTask=null;packNurse=null;current=go.dataset.go;render();return}if(e.target.closest('[data-back]')){selectedTask=null;current='Action Centre';render();return}const task=e.target.closest('[data-task]');if(task){selectedTask={type:task.dataset.task,id:task.dataset.id};current='Action Centre';render();return}const a=e.target.closest('[data-act]');if(!a)return;try{if(a.dataset.act.startsWith('rpc-')){const map={'rpc-approve':['ts_admin_review',{p_user:a.dataset.id,p_review:'approved'}],'rpc-reject':['ts_admin_review',{p_user:a.dataset.id,p_review:'rejected'}],'rpc-publish':['ts_admin_publish',{p_job:a.dataset.id}],'rpc-propose':['ts_admin_propose',{p_application:a.dataset.id}],'rpc-confirm':['ts_admin_confirm',{p_job:a.dataset.id}]};const [name,args]=map[a.dataset.act];const {error}=await db.rpc(name,args);if(error)throw Error(error.message);selectedTask=null;await load();return;}if(a.dataset.act==='go'){selectedTask=null;current=a.dataset.id;render()}if(a.dataset.act==='marketplace')location.href='account.html';if(a.dataset.act==='save-status'){const s=document.querySelector(`[data-status="${a.dataset.id}"]`);await change(s.dataset.table,a.dataset.id,{status:s.value})}}catch(err){notify(err.message,true)}});
document.addEventListener('change',e=>{if(e.target.id==='evidence-nurse'){evidenceNurse=e.target.value;render()}});
document.addEventListener('submit',async e=>{if(e.target.id==='admin-evidence-upload'){e.preventDefault();const button=e.target.querySelector('button[type=submit]');button.disabled=true;try{await uploadEvidence(e.target)}catch(ex){notify(ex.message,true)}finally{button.disabled=false}return;}if(!['new-action','new-incident','new-invoice'].includes(e.target.id))return;e.preventDefault();const f=new FormData(e.target),v=Object.fromEntries(f);try{if(e.target.id==='new-action')await insert('ts_ops_actions',{title:v.title,priority:v.priority,due_on:v.due_on||null});if(e.target.id==='new-incident')await insert('ts_ops_incidents',v);if(e.target.id==='new-invoice')await insert('ts_ops_invoices',{invoice_number:v.invoice_number,issued_on:new Date().toISOString().slice(0,10),due_on:new Date(Date.now()+30*86400000).toISOString().slice(0,10),net_amount:Number(v.net_amount),vat_amount:Number(v.vat_amount)})}catch(err){notify(err.message,true)}});
opsEnhancement=createOpsEnhancement({db,getState:()=>state,esc,notify,navigate:(section)=>{current=section;selectedTask=null;render()}});
  setInterval(()=>{if((current==='Nurse Applications'&&!packNurse||current==='General Messages')&&!document.hidden)load().catch(e=>notify(e.message,true))},20000);
$('refresh').onclick=()=>load().catch(e=>notify(e.message,true));$('signout').onclick=async()=>{await db.auth.signOut();location.href='account.html'};
(async()=>{const {data:{session}}=await db.auth.getSession();if(!session){location.href='account.html';return}uid=session.user.id;const {data,error}=await db.rpc('ts_compliance_is_admin');if(error||data!==true){notify('Administrator access required. Sign in through My Account.',true);return}await load()})().catch(e=>notify(e.message,true));
/* Additive ToothScout presentation layer. No database writes. */
(() => {
  'use strict';
  const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const root=document.documentElement;
  const formatMonth=(v)=>{const m=/^(\d{4})-(0[1-9]|1[0-2])$/.exec(v.trim());return m?MONTHS[Number(m[2])-1]+' '+m[1]:null};
  const statuses=[
    {test:/resubmitted|nurse response received|new information received/i,kind:'returned',label:'New information received'},
    {test:/awaiting nurse|amendments required|corrections requested|action required/i,kind:'waiting',label:'Awaiting nurse response'},
    {test:/rejected/i,kind:'rejected',label:'Rejected'},
    {test:/approved|ready for approval/i,kind:'approved',label:'Ready for approval'},
    {test:/in review|under review/i,kind:'review',label:'Under review'},
    {test:/submitted|new application/i,kind:'new',label:'New application'}
  ];
  function polish(){
    document.querySelectorAll('.tc-item').forEach(card=>{
      const badge=card.querySelector('.tc-light');
      if(!badge)return;
      const resubmitted=/resubmitted/i.test(badge.textContent||'');
      card.querySelectorAll('.tc-instruction').forEach(note=>{note.hidden=resubmitted;});
    });
    // Format only reference answer value elements, never inputs, source data or correspondence.
    document.querySelectorAll('.ts-review-section').forEach(section=>{
      const heading=section.querySelector('summary')?.textContent||'';
      if(!/professional references/i.test(heading))return;
      section.querySelectorAll('.ts-review-body *').forEach(el=>{
        if(el.children.length||el.closest('textarea,select,button,pre,code,.tc-thread'))return;
        const v=el.textContent?.trim()||'';
        const pretty=formatMonth(v);
        if(pretty&&el.dataset.tsMonthFormatted!=='yes'){el.textContent=pretty;el.dataset.tsMonthFormatted='yes';}
      });
    });

  }
  let pending=false;
  const schedule=()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;polish();});};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule,{once:true});else schedule();
  const obs=new MutationObserver(schedule);
  obs.observe(document.body||document.documentElement,{subtree:true,childList:true});
})();

