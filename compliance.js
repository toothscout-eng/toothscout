import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './supabase-config.js';
const db=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY),$=id=>document.getElementById(id);
const notice=(s,error=false)=>{$('notice').textContent=s;$('notice').classList.toggle('error',error)};
const text=(tag,s)=>{const el=document.createElement(tag);el.textContent=String(s??'');return el};
let me,types=[];
async function load(){const {data:{user},error}=await db.auth.getUser();if(error||!user){location.href='account.html';return}me=user;
 const {data:p,error:pe}=await db.from('ts_profiles').select('role,gdc_number').eq('id',user.id).single();if(pe)throw pe;
 if(p.role!=='nurse'){notice('This page is for dental nurses.');return}
 $('nurse').hidden=false;$('gdc').value=p.gdc_number||'';
 const {data:t,error:te}=await db.from('ts_document_types').select('*').order('label');if(te)throw te;types=t;
 $('type').replaceChildren(...types.map(x=>{const o=document.createElement('option');o.value=x.code;o.textContent=x.label+(x.required_for_nurse?' (required)':' (optional)');return o}));
 $('type').dispatchEvent(new Event('change'));await records();notice('Uploads remain pending until ToothScout verifies them.');}
async function records(){const {data,error}=await db.from('ts_compliance_documents').select('*,ts_document_types(label)').eq('nurse_id',me.id).order('submitted_at',{ascending:false});if(error)throw error;
 const root=$('records');root.replaceChildren();if(!data.length)root.append(text('p','No records submitted.'));
 for(const d of data){const row=document.createElement('div');row.className='tc-record';row.append(text('strong',d.ts_document_types?.label||d.type_code),text('small',`Status: ${d.status} | Expiry: ${d.expires_on||'Not set'} | Review: ${d.review_on||'Not set'}`));if(d.admin_note)row.append(text('p',`Reviewer note: ${d.admin_note}`));if(d.storage_path){const b=text('button','View own file');b.type='button';b.addEventListener('click',async()=>{const {data,error}=await db.storage.from('ts-compliance').createSignedUrl(d.storage_path,60);if(error)return notice(error.message,true);window.open(data.signedUrl,'_blank','noopener')});row.append(b)}root.append(row)}}
$('type').addEventListener('change',()=>{const t=types.find(x=>x.code===$('type').value);$('file').required=!!t?.needs_file});
$('gdc-form').addEventListener('submit',async e=>{e.preventDefault();try{const {error}=await db.rpc('ts_set_gdc',{p_number:$('gdc').value});if(error)throw error;notice('GDC number saved. ToothScout must verify the registration.')}catch(err){notice(err.message,true)}});
$('upload-form').addEventListener('submit',async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;try{
 const type=types.find(x=>x.code===$('type').value),file=$('file').files[0];if(type.needs_file&&!file)throw Error('Select an evidence file.');
 let path=null;if(file){if(file.size>10485760)throw Error('File exceeds 10 MB');const extensions={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'};const ext=extensions[file.type];if(!ext)throw Error('Only PDF, JPG and PNG accepted');path=`${me.id}/${crypto.randomUUID()}.${ext}`;const {error}=await db.storage.from('ts-compliance').upload(path,file,{contentType:file.type,upsert:false});if(error)throw error}
 const {error}=await db.from('ts_compliance_documents').insert({nurse_id:me.id,type_code:type.code,storage_path:path,original_name:file?.name||null,issued_on:$('issued').value||null,expires_on:$('expiry').value||null,review_on:$('review').value||null});if(error)throw error;
 e.target.reset();$('type').dispatchEvent(new Event('change'));notice('Submitted for administrator verification.');await records();
 }catch(err){notice(err.message,true)}finally{button.disabled=false}});
load().catch(e=>notice(e.message,true));
