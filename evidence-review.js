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

const GUIDANCE = {
  gdc: 'Upload your current GDC registration evidence. ToothScout will check your registration against the live GDC register before approval.',
  identity: 'Upload a clear, valid passport or photocard driving licence. The document must show your identity details and expiry date.',
  proof_of_address: 'Upload a recent utility bill, council tax bill, broadband bill or bank statement showing your name and current residential address. This document has no expiry date. If you move home, notify ToothScout promptly and provide updated proof of address. A document used as proof of identity cannot also satisfy proof of address.',
  rtw: 'Upload evidence of your right to work in the UK. If your permission is time-limited, enter its expiry date. ToothScout may need to carry out its own right-to-work verification.',
  dbs: 'Upload your Enhanced DBS certificate. DBS certificates have no official expiry date; ToothScout will review the certificate and may request further checks.',
  indemnity: 'Upload evidence of your current professional indemnity cover showing the policyholder, cover and renewal or expiry date.',
  hepb: 'Upload your occupational-health or Hepatitis B evidence. If it contains a follow-up or review date, ToothScout may ask for updated confirmation.',
  bls: 'Upload your most recent Basic or Immediate Life Support training evidence. ToothScout may request further confirmation of current training.',
  safeguarding: 'Upload your most recent safeguarding training certificate. ToothScout will assess whether the training remains current and suitable.',
  qualification: 'Upload your dental nursing qualification certificate, such as your NEBDN National Diploma.',
  cv: 'Upload your current CV showing your professional experience and employment history. This document is recommended.'
};
function updateGuidance() {
  $('document-guidance').textContent = GUIDANCE[$('kind').value] || '';
}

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
  updateGuidance();
}
$('kind').addEventListener('change', () => { $('next-evidence').hidden = true; $('expiry-choice').value = ''; updateExpiry(); });
$('expiry-choice').addEventListener('change', updateExpiry);

// Links from Step 4 identify the exact document category; no second selection.
// Invalid or missing category parameters retain the ordinary dropdown.
const requestedKind = new URLSearchParams(window.location.search).get('kind');
const knownKind = requestedKind && Object.hasOwn(EXPIRY, requestedKind);
const ORDER = ['gdc','identity','proof_of_address','rtw','dbs','indemnity','hepb','bls','safeguarding','qualification','cv'];
const wizardReturn = 'wizard.html?step=4';
function nextEvidence() {
  const index = ORDER.indexOf($('kind').value);
  location.href = index >= 0 && index < ORDER.length - 1 ? 'evidence.html?kind=' + encodeURIComponent(ORDER[index+1]) : wizardReturn;
}
$('evidence-back').href = wizardReturn;
$('next-evidence').addEventListener('click', nextEvidence);
$('next-evidence').hidden = true;
if (knownKind) {
  $('kind').value = requestedKind;
  $('kind-picker').classList.add('ts-evidence-hidden');
  const selected = $('selected-kind');
  selected.classList.remove('ts-evidence-hidden');
  selected.textContent = 'Uploading: ' + $('kind').selectedOptions[0].textContent;
}
if (!knownKind) { $('kind').value = ''; updateExpiry(); }
else updateExpiry();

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
    form.reset();
    if (knownKind) $('kind').value = requestedKind;
    updateExpiry();
    message('Submitted for administrator review.');
    await refresh();
    $('next-evidence').hidden = false;
    $('next-evidence').textContent = ORDER.indexOf(kind) === ORDER.length - 1 ? 'Return to document checklist →' : 'Continue to next document →';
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
