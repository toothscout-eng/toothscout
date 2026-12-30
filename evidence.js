import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';

// Existing ToothScout Supabase project, storage bucket and evidence table.
const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let uid = null;
let uploading = false;

const EXPIRY = {
  gdc: {mode:'none', help:'GDC registration is verified against the current register and renewal status.'},
  identity: {mode:'required', help:'Enter the expiry date shown on your passport or photocard driving licence.'},
  proof_of_address: {mode:'none', help:'Proof of address has no expiry date. Upload a recent document showing your current name and residential address. If you move, notify ToothScout and provide updated proof.'},
  rtw: {mode:'choice', help:'Choose Yes if your permission to work is time-limited. Otherwise select No expiry date.'},
  dbs: {mode:'none', help:'DBS certificates have no official expiry date. ToothScout will assess the certificate and any applicable Update Service status.'},
  indemnity: {mode:'required', help:'Enter the expiry date of your current professional indemnity cover.'},
  hepb: {mode:'choice', help:'If the occupational-health evidence states an expiry or review date, enter it.'},
  bls: {mode:'choice', help:'If your training certificate states a valid-until date, enter it.'},
  safeguarding: {mode:'choice', help:'If your training certificate states a valid-until date, enter it.'},
  qualification: {mode:'none', help:'Qualifications generally do not expire.'},
  cv: {mode:'none', help:'A CV does not have an expiry date.'}
};

function message(text, error = false) {
  $('message').textContent = text;
  $('message').dataset.state = error ? 'error' : 'success';
}
function updateExpiry() {
  const policy = EXPIRY[$('kind').value] || {mode:'choice',help:''};
  const choice = $('expiry-choice');
  const choiceLabel = $('expiry-choice-label');
  const dateLabel = $('expiry-date-label');
  const date = $('expires-on');
  const required = policy.mode === 'required';
  const optional = policy.mode === 'choice';
  choiceLabel.classList.toggle('ts-evidence-hidden', !optional);
  choice.required = optional;
  if (!optional) choice.value = required ? 'yes' : 'no';
  const showDate = required || (optional && choice.value === 'yes');
  dateLabel.classList.toggle('ts-evidence-hidden', !showDate);
  date.required = showDate;
  if (!showDate) date.value = '';
  $('expiry-help').textContent = policy.help;
}
$('kind').addEventListener('change', () => { $('expiry-choice').value = ''; updateExpiry(); });
$('expiry-choice').addEventListener('change', updateExpiry);
updateExpiry();

async function refresh() {
  const {data,error} = await db.from('ts_nurse_evidence')
    .select('id,kind,original_name,expires_on,status,review_note,uploaded_at')
    .eq('nurse_id',uid).order('uploaded_at',{ascending:false});
  if(error) throw error;
  $('records').innerHTML = (data || []).map(r =>
    `<p><b>${esc(r.kind)}</b>: ${esc(r.original_name)} | ${esc(r.status)} | expiry: ${esc(r.expires_on || 'Not applicable')} | ${esc(r.review_note || '')}</p>`
  ).join('') || '<p>No submissions yet.</p>';
}

$('upload').addEventListener('submit', async event => {
  event.preventDefault();
  if(uploading || !uid) return;
  const form = event.currentTarget;
  const f = new FormData(form);
  const file = f.get('file');
  const kind = String(f.get('kind'));
  const policy = EXPIRY[kind];
  const expiry = String(f.get('expires_on') || '');
  const choice = String(f.get('expiry_choice') || '');
  let objectPath = null;
  try {
    if(!policy) throw Error('Please choose a valid document type.');
    if(f.get('accuracy_confirmed') !== 'on') throw Error('Please confirm that your information is accurate and that you will notify ToothScout of changes.');
    if(!file || !file.size || file.size > 5242880 || !['application/pdf','image/jpeg','image/png'].includes(file.type))
      throw Error('Use a PDF, JPEG or PNG under 5MB.');
    if(policy.mode === 'choice' && !['yes','no'].includes(choice)) throw Error('Please confirm whether the document expires.');
    if((policy.mode === 'required' || (policy.mode === 'choice' && choice === 'yes')) && !expiry)
      throw Error('Please enter the document expiry date.');
    const expiresOn = policy.mode === 'none' || (policy.mode === 'choice' && choice === 'no') ? null : expiry;
    uploading = true;
    $('upload-button').disabled = true;
    message('Uploading document…');
    objectPath = `${uid}/${crypto.randomUUID()}.${file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg'}`;
    const {error:uploadError} = await db.storage.from('ts-nurse-evidence').upload(objectPath,file,{contentType:file.type,upsert:false});
    if(uploadError) throw uploadError;
    const {error} = await db.from('ts_nurse_evidence').insert({
      nurse_id:uid,kind,object_path:objectPath,original_name:file.name,
      issued_on:null,expires_on:expiresOn
    });
    if(error) throw Error('File uploaded but record could not be saved. Contact administrator. ' + error.message);
    objectPath = null;
    form.reset(); updateExpiry();
    message('Submitted for administrator review.');
    await refresh();
  } catch(error) {
    message('Error: ' + error.message,true);
    // An upload may have succeeded before a database insert failed.
    // Do not delete a file without confirming storage permissions and ownership.
    if(objectPath) console.warn('Check orphaned evidence object:',objectPath);
  } finally {
    uploading = false;
    $('upload-button').disabled = false;
  }
});

(async () => {
  const {data:{session},error:sessionError} = await db.auth.getSession();
  if(sessionError) throw sessionError;
  if(!session) {location.href='account.html';return;}
  uid = session.user.id;
  const {data,error} = await db.from('ts_profiles').select('role').eq('id',uid).single();
  if(error || data?.role !== 'nurse') {
    message('Nurse account required',true);
    $('upload').hidden = true;
    return;
  }
  message('Evidence is pending until ToothScout reviews it.');
  await refresh();
})().catch(error => message(error.message,true));
