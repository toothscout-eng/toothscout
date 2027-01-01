import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { mountNurseCorrections, enhanceNurseTracker, mountNurseGeneralMessages } from './correction-ui.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';
/* ToothScout nurse onboarding - reconstructed complete wizard.js
 * IMPORTANT: RPC argument names and database return shapes must be verified
 * against the live Supabase definitions before production use.
 * Keeps bank details OUT of general onboarding draft and browser storage.
 */
(() => {
  'use strict';
  const CONFIG = Object.assign({
    loginPage: 'account.html', approvedPage: 'nurse-portal.html',
    evidencePage: 'evidence.html',
    // Override these mappings ONLY after checking pg_get_function_arguments().
    rpc: {
      load: { name: 'ts_onboarding_get_or_create', args: () => ({}) },
      save: { name: 'ts_wizard_save', args: data => ({ p_answers: data, p_completed: validSections().filter(section => ['personal','professional','availability','documents'].includes(section)) }) },
      bankStatus: { name: 'ts_bank_status', args: () => ({}) },
      bankRead: { name: 'ts_bank_read_own', args: () => ({}) },
      bankSave: { name: 'ts_bank_save', args: data => ({ p_holder: data.holder, p_bank: data.name, p_sort: data.sort, p_account: data.account }) },
      submit: { name: 'ts_onboarding_submit', args: () => ({}) }
    }
  }, window.TS_WIZARD_CONFIG || {});
  const TITLES = ['About You', 'Professional Profile', 'Availability and Travel', 'Documents and Professional References', 'Payment Details', 'Review and Submit'];
  const SECTION_KEYS = ['personal','professional','availability','documents','payment'];
  const SECTION_NAMES = Object.fromEntries(SECTION_KEYS.map((key,i)=>[key,TITLES[i]]));
  const allowedStep = index => index===5 || state.correctionSections.includes(SECTION_KEYS[index]);
  function enterCorrections(index) {
    if(!allowedStep(index)) return;
    state.correctionMode=true; state.submitted=false; state.step=index;
    render(); window.scrollTo({top:0,behavior:'smooth'});
  }
  async function resubmitCorrections() {
    if(!state.correctionMode) return;
    await submit();
  }
  const DISTANCES = ['0', '5', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', '60_plus'];
  const KINDS = [['gdc','GDC registration'],['identity','Proof of identity'],['proof_of_address','Proof of address'],['rtw','Right to work'],['dbs','Enhanced DBS'],['indemnity','Professional indemnity'],['hepb','Hepatitis B / occupational health'],['bls','Basic or immediate life support'],['safeguarding','Safeguarding'],['qualification','Dental nursing qualification'],['cv','CV (recommended)']];
  const BANK_KEYS = new Set(['bank_holder','bank_name','bank_sort','bank_account','holder','sort_code','account_number']);
  const state = { correctionMode: false, reviewNote: '', correctionSections: [], step: 0, draft: {}, evidence: [], bankReady: false, bankDetails: null, dirty: false, saving: false, savePromise: null, submitted: false, busy: false, navigating: false, saveTimer: null, lastError: '', client: null, user: null, status: '' };
  const $ = (selector, root = document) => root.querySelector(selector);
  const el = (tag, className, text) => { const x = document.createElement(tag); if(className) x.className = className; if(text !== undefined) x.textContent = text; return x; };
  const text = value => String(value ?? '').trim();
  const filled = value => text(value).length > 0;
  const arr = value => Array.isArray(value) ? value : [];
  const has = (key, value) => arr(state.draft[key]).includes(value);
  const validEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(value));
  const digits = value => text(value).replace(/\D/g, '');
  let notificationTimer = null;
  const toast = message => {
    const node = $('#alert');
    const status = $('#saveState');
    const error = /failed|could not|unable|missing|not found|error|incomplete|unsaved|outstanding/i.test(message);
    const pending = /saving|pending|checking/i.test(message) && !error;
    const success = !error && !pending;
    if(status) {
      status.textContent = message;
      status.style.color = error ? '#B42318' : pending ? '#175CD3' : '#087568';
    }
    if(!node) return;
    // Keep routine autosave feedback in the fixed top-right status only.
    // This prevents the banner changing the page height on every keystroke.
    if(!error) {
      node.textContent = '';
      node.style.display = 'none';
      node.style.padding = '0';
      node.style.margin = '0';
      node.style.border = '0';
      return;
    }
    node.textContent = '⚠ ' + message;
    node.setAttribute('role','alert');
    node.style.setProperty('background-color','#FEECEB','important');
    node.style.setProperty('color','#B42318','important');
    node.style.borderRadius = '12px';
    node.style.padding = '12px 16px';
    node.style.display = 'block';
  };
  const err = (context, error) => { console.error('[ToothScout] ' + context, error); state.lastError = context + ': ' + (error?.message || String(error)); toast(state.lastError); };
  function sanitize(input) {
    const clean = {};
    for(const [key,value] of Object.entries(input || {})) {
      if(BANK_KEYS.has(key) || key.startsWith('bank_') || key === 'declaration') continue;
      clean[key] = value;
    }
    return clean;
  }
  function client() {
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) throw new Error('Supabase configuration missing');
    return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }
  async function rpc(key, payload) {
    const entry = CONFIG.rpc[key];
    if(!entry?.name || typeof entry.args !== 'function') throw new Error('Missing RPC configuration: ' + key);
    const result = await state.client.rpc(entry.name, entry.args(payload));
    if(result.error) throw result.error;
    return result.data;
  }
  function parseDraft(data) {
    const record = Array.isArray(data) ? data[0] : data;
    const possible = record?.answers ?? {};
    return sanitize(typeof possible === 'string' ? JSON.parse(possible) : possible);
  }
  async function loadSavedAnswers() {
    // The get_or_create RPC returns application status, not answers.
    // The save RPC writes to ts_onboarding_wizard_drafts.
    const { data, error } = await state.client.from('ts_onboarding_wizard_drafts')
      .select('answers').eq('nurse_id', state.user.id).maybeSingle();
    if (error) throw new Error('Cannot read saved draft. Check RLS SELECT policy on ts_onboarding_wizard_drafts: ' + error.message);
    return parseDraft(data);
  }
  function completedReference(index) {
    const prefix = 'ref' + index + '_';
    const required = ['practice','location','nurse_role','name','role','email','from'];
    return required.every(key => filled(state.draft[prefix + key])) && validEmail(state.draft[prefix+'email']) && /^\d{4}-\d{2}$/.test(text(state.draft[prefix+'from'])) && (!filled(state.draft[prefix+'until']) || text(state.draft[prefix+'until']) >= text(state.draft[prefix+'from']));
  }
  function otherValid(key) { return !has(key,'Other') || filled(state.draft[key+'_other']); }
  function evidenceComplete() {
    // A separate identity and address record must exist. A single storage object
    // cannot be reused to satisfy both categories.
    const accepted = state.evidence.filter(item => !['rejected','deleted','removed'].includes(String(item.status || '').toLowerCase()));
    const identity = accepted.find(item => item.kind === 'identity');
    const address = accepted.find(item => item.kind === 'proof_of_address');
    if (!identity || !address) return false;
    const identityPath = identity.object_path;
    const addressPath = address.object_path;
    if (identityPath && addressPath && identityPath === addressPath) return false;
    return KINDS.filter(([key]) => !['cv', 'qualification'].includes(key)).every(([key]) => accepted.some(item => item.kind === key));
  }
  function sectionChecks() {
    const d = state.draft;
    return {
      personal: ['first_name','last_name','email','phone','postcode','address_line1','address_town'].every(key => filled(d[key])) && validEmail(d.email) && /^([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})$/i.test(text(d.postcode)),
      professional: filled(d.gdc) && Number.isFinite(Number(d.experience)) && Number(d.experience) >= 0 && filled(d.experience) && arr(d.software).length > 0 && arr(d.specialisms).length > 0 && otherValid('software') && otherValid('specialisms') && ['Yes','No'].includes(d.reception_willing),
      availability: arr(d.days).length > 0 && DISTANCES.includes(String(d.radius)) && arr(d.transport).length > 0 && otherValid('transport'),
      documents: evidenceComplete() && completedReference(1) && completedReference(2),
      payment: state.bankReady
    };
  }
  function validSections() { const checks = sectionChecks(); return Object.keys(checks).filter(key => checks[key]); }
  function percentage() { const c = sectionChecks(); return Math.round(Object.values(c).filter(Boolean).length / 5 * 100); }
  function changed() {
    if(state.submitted) return;
    state.dirty = true;
    updateProgress();
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => { saveDraft().catch(e => err('Autosave failed',e)); }, 850);
  }
  async function saveDraft() {
    if(state.submitted) return;
    if(state.savePromise) { await state.savePromise; if(state.dirty) return saveDraft(); return; }
    if(!state.dirty) return;
    const snapshot = JSON.stringify(sanitize(state.draft));
    state.saving = true;
    toast('Saving your changes…');
    state.savePromise = (async () => {
      try {
        await rpc('save', JSON.parse(snapshot));
        state.dirty = JSON.stringify(sanitize(state.draft)) !== snapshot;
        toast(state.dirty ? 'Changes pending save' : 'Progress saved');
      } catch(e) { state.dirty = true; throw e; }
    })();
    try { await state.savePromise; }
    finally {
      state.savePromise = null; state.saving = false;
      if(state.dirty && !state.submitted) {
        clearTimeout(state.saveTimer);
        state.saveTimer = setTimeout(() => saveDraft().catch(e => err('Autosave failed',e)), 1800);
      }
    }
  }
  function field(label,key,type='text',required=false) {
    const wrap = el('label','field'); wrap.append(el('span','',label + (required ? ' *' : '')));
    const input = el('input'); input.type=type; input.name=key; input.required=required; input.value = state.draft[key] ?? '';
    if(type === 'number') { input.min='0'; input.step='1'; }
    input.addEventListener('input',() => { state.draft[key] = input.value; changed(); });
    wrap.append(input); return wrap;
  }
  function chipGroup(label,key,options) {
    const wrap=el('div','field wide'); wrap.append(el('strong','',label)); const chips=el('div','chips');
    for(const option of options) {
      const button=el('button','chip'+(has(key,option)?' selected':''),option); button.type='button'; button.setAttribute('aria-pressed',String(has(key,option)));
      button.addEventListener('click',() => { const values=new Set(arr(state.draft[key])); values.has(option)?values.delete(option):values.add(option); state.draft[key]=[...values]; if(option==='Other' && !values.has('Other')) delete state.draft[key+'_other']; changed(); render(); });
      chips.append(button);
    }
    wrap.append(chips);
    if(options.includes('Other') && has(key,'Other')) wrap.append(field('Please specify other '+label.toLowerCase(),key+'_other','text',true));
    return wrap;
  }
  function singleChoice(label,key,options) {
    const wrap=el('div','field wide'); wrap.append(el('strong','',label+' *')); const chips=el('div','chips');
    for(const option of options) { const button=el('button','chip'+(state.draft[key]===option?' selected':''),option); button.type='button'; button.setAttribute('aria-pressed',String(state.draft[key]===option)); button.addEventListener('click',() => {state.draft[key]=option; changed(); render();}); chips.append(button); }
    wrap.append(chips); return wrap;
  }
  function paragraph(parent,value) { parent.append(el('p','',value)); }
  function updateProgress() {
    const percent = percentage();
    const label = $('#pct'); if(label) label.textContent = percent + '%';
    const ring = $('#ring'); if(ring) { ring.style.setProperty('--progress',percent+'%'); ring.setAttribute('aria-valuenow',String(percent)); }
    const fill = $('#fill'); if(fill) fill.style.width = percent + '%';
    const counter = $('#counter'); if(counter) counter.textContent = 'STEP '+(state.step+1)+' OF 6';
    const steps = $('#steps'); if(steps) {
      steps.replaceChildren();
      TITLES.forEach((title,i) => {
        const row=el('button','step'+(i===state.step?' active':'')+(i<state.step?' done':''),title);
        row.type='button'; row.style.display='block'; row.style.width='100%'; row.style.textAlign='left';
        row.style.cursor='pointer'; row.style.border='0'; row.style.background='transparent';
        row.disabled=state.busy || state.submitted || (state.correctionMode && i!==5 && !allowedStep(i)); row.setAttribute('aria-current',i===state.step?'step':'false');
        row.addEventListener('click',()=>navigate(i,true));
        steps.append(row);
      });
    }
  }
  function referenceFields(index) {
    const box=el('fieldset','reference-card'); box.append(el('legend','','Reference '+index)); const grid=el('div','fields');
    for(const [label,key,type,required] of [['Practice name','practice','text',true],['Practice location','location','text',true],["Your role at this practice",'nurse_role','text',true],['Referee name','name','text',true],['Referee professional role','role','text',true],['Professional email address','email','email',true],['Telephone (optional)','phone','tel',false],['Worked from','from','month',true],['Worked until (leave blank if currently employed)','until','month',false]]) grid.append(field(label,'ref'+index+'_'+key,type,required));
    box.append(grid); return box;
  }
  function renderStep(p, f) {
    const step = state.step;
    const draft = state.draft;
    const evidence = state.evidence;
    const bankReady = state.bankReady;
  // ============================================================
  // STEP 1 - ABOUT YOU / RESIDENTIAL ADDRESS
// ============================================================
// STEP 1 - ABOUT YOU AND RESIDENTIAL ADDRESS
// ============================================================
if (step === 0) {
  paragraph(p, 'Tell us about yourself so ToothScout can identify and contact you.');
  const personalFields = el('div', 'fields');
  personalFields.append(
    field('First name', 'first_name', 'text', true),
    field('Last name', 'last_name', 'text', true),
    field('Email address', 'email', 'email', true),
    field('Telephone', 'phone', 'tel', true)
  );
  p.append(personalFields);
  p.append(el('h3', '', 'Your residential address'));
  paragraph(p, 'Please enter the full address where you currently live.');
  const address = el('fieldset', 'reference-card');
  address.append(el('legend', '', 'Residential address details'));
  const fields = el('div', 'fields');
  fields.append(
    field('House / flat number and street (address line 1)', 'address_line1', 'text', true),
    field('Address line 2 (optional)', 'address_line2', 'text', false),
    field('Town or city', 'address_town', 'text', true),
    field('County (optional)', 'address_county', 'text', false),
    field('Postcode', 'postcode', 'text', true)
  );
  address.append(fields);
  p.append(address);
}
// ============================================================
// STEP 2 - PROFESSIONAL PROFILE
// ============================================================

if (step === 1) {

  paragraph(
    p,
    'Tell practices what you can do. Your GDC registration will be checked separately.'
  );

  f.append(
    field('GDC registration number', 'gdc', 'text', true),

    field(
      'Years of dental nursing experience',
      'experience',
      'number',
      true
    ),

    chipGroup(
      'Software you have used',
      'software',
      [
        'Exact',
        'R4',
        'Dentally',
        'Carestream',
        'Other'
      ]
    ),

    chipGroup(
      'Specialist experience',
      'specialisms',
      [
        'General dentistry',
        'Implants',
        'Orthodontics',
        'Sedation',
        'Radiography',
        'Oral surgery',
        'Endodontics',
        'Periodontics',
        'Other'
      ]
    )
  );

  // RECEPTION WORK PREFERENCE

  const receptionField = document.createElement('div');
  receptionField.className = 'field wide';

  const receptionLabel = document.createElement('strong');
  receptionLabel.textContent =
    'Would you be happy to undertake reception duties?';

  receptionField.append(receptionLabel);

  const receptionOptions = document.createElement('div');
  receptionOptions.className = 'chips';

  ['Yes', 'No'].forEach(option => {

    const button = document.createElement('button');
    button.type = 'button';

    button.className =
      'chip' +
      (draft.reception_willing === option ? ' selected' : '');

    button.textContent = option;

    button.setAttribute(
      'aria-pressed',
      String(draft.reception_willing === option)
    );

    button.addEventListener('click', () => {

      draft.reception_willing = option;

      receptionOptions.querySelectorAll('.chip').forEach(chip => {
        const selected = chip.textContent === option;
        chip.classList.toggle('selected', selected);
        chip.setAttribute('aria-pressed', String(selected));
      });

      changed();
    });

    receptionOptions.append(button);
  });

  receptionField.append(receptionOptions);
  f.append(receptionField);
}


// ============================================================
// STEP 3 - AVAILABILITY AND TRAVEL
// ============================================================

if (step === 2) {

  paragraph(
    p,
    'Tell us when you are available and how far you are willing to travel for shifts.'
  );

  f.append(
    chipGroup(
      'Usual working days',
      'days',
      [
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
        'Sunday'
      ]
    )
  );

  // TRAVEL DISTANCE SLIDER

  const travelField = document.createElement('div');
  travelField.className = 'field wide';

  const travelLabel = document.createElement('strong');
  travelLabel.textContent =
    'How far are you willing to travel for a shift?';

  travelField.append(travelLabel);

  const distances = [
    '5',
    '10',
    '15',
    '20',
    '30',
    '40',
    '50',
    '60_plus'
  ];

  const initialIndex = Math.max(
    0,
    distances.indexOf(String(draft.radius || '20'))
  );

  const distanceDisplay = document.createElement('h3');

  function distanceText(value) {
    return value === '60_plus'
      ? '60+ miles'
      : value + ' miles';
  }

  distanceDisplay.textContent =
    distanceText(distances[initialIndex]);

  travelField.append(distanceDisplay);

  const slider = document.createElement('input');

  slider.type = 'range';
  slider.className = 'ts-travel-range';
  slider.min = '0';
  slider.max = String(distances.length - 1);
  slider.step = '1';
  slider.value = String(initialIndex);
  slider.style.setProperty('--travel-fill', (initialIndex / (distances.length - 1) * 100) + '%');

  slider.setAttribute(
    'aria-label',
    'Maximum preferred travel distance'
  );

  slider.addEventListener('input', () => {

    const selected = distances[Number(slider.value)];

    draft.radius = selected;
    slider.style.setProperty('--travel-fill', (Number(slider.value) / (distances.length - 1) * 100) + '%');

    distanceDisplay.textContent = distanceText(selected);

    changed();
  });

  travelField.append(slider);

  const sliderLabels = document.createElement('div');

  sliderLabels.className = 'travel-slider-labels';

  sliderLabels.style.display = 'flex';
  sliderLabels.style.justifyContent = 'space-between';
  sliderLabels.style.fontSize = '12px';
  sliderLabels.style.paddingInline = '9px';
  slider.style.width = '100%';
  slider.style.marginInline = '0';

  distances.forEach(distance => {

    const label = document.createElement('span');

    label.textContent =
      distance === '60_plus'
        ? '60+'
        : distance;

    sliderLabels.append(label);
  });

  travelField.append(sliderLabels);

  const travelHint = document.createElement('p');

  travelHint.className = 'hint';

  travelHint.textContent =
    'The further you are willing to travel, the more shift opportunities you may be able to access.';

  travelField.append(travelHint);

  f.append(travelField);

  // TRANSPORT

  f.append(
    chipGroup(
      'How do you usually travel to work?',
      'transport',
      [
        'I can drive',
        'Public transport',
        'Cycling',
        'Walking',
        'Other'
      ]
    )
  );
}

// ============================================================
// STEP 4 - DOCUMENTS AND PROFESSIONAL REFERENCES
// ============================================================

if (step === 3) {

  paragraph(
    p,
    'Upload your compliance documents and provide two professional references. All documents and references must be reviewed by ToothScout before approval.'
  );

  // ==========================================================
  // DOCUMENT CHECKLIST
  // ==========================================================

  const kinds = [
    ['gdc', 'GDC registration'],
    ['identity', 'Proof of identity'],
    ['proof_of_address', 'Proof of address'],
    ['rtw', 'Right to work'],
    ['dbs', 'Enhanced DBS'],
    ['indemnity', 'Professional indemnity'],
    ['hepb', 'Hepatitis B / occupational health'],
    ['bls', 'Basic or immediate life support'],
    ['safeguarding', 'Safeguarding'],
    ['cv', 'CV (recommended)']
  ];

  const list = document.createElement('div');

  list.className = 'evidence-list';

  for (const [kind, label] of kinds) {

    const row = document.createElement('div');

    row.className = 'evidence-row';

    const title = document.createElement('strong');

    title.textContent = label;

    const match = evidence
      .filter(item => item.kind === kind)
      .sort(
        (a, b) =>
          String(b.uploaded_at).localeCompare(
            String(a.uploaded_at)
          )
      )[0];

    const status = document.createElement('span');

    status.className = 'ts-evidence-status';

    status.textContent = match
      ? (match.status || 'Uploaded')
      : 'Not uploaded';

    const link = document.createElement('a');

    link.href = CONFIG.evidencePage + '?kind=' + encodeURIComponent(kind);

    link.textContent = 'Manage evidence ↗';

    row.append(title, status, link);

    list.append(row);
  }

  p.append(list);

  // ==========================================================
  // IDENTITY AND ADDRESS GUIDANCE
  // ==========================================================

  const identityGuidance = document.createElement('div');

  identityGuidance.className = 'summary';

  const identityTitle = document.createElement('strong');

  identityTitle.textContent =
    'Proof of identity and address requirements';

  identityGuidance.append(identityTitle);

  paragraph(
    identityGuidance,
    'Proof of identity: Upload a valid passport or photocard driving licence.'
  );

  paragraph(
    identityGuidance,
    'Proof of address: Upload a recent council tax bill, utility bill, broadband bill, bank statement or another accepted document showing your name and current residential address.'
  );

  paragraph(
    identityGuidance,
    'The same document cannot be used for both proof of identity and proof of address. If you use your driving licence as identification, you must provide a different document as proof of address.'
  );

  paragraph(
    identityGuidance,
    'For bills and statements, please use documents dated within the last three months. Current driving licences and annual council tax bills may be accepted subject to verification.'
  );

  p.append(identityGuidance);

  const notice = document.createElement('p');

  notice.className = 'hint';

  notice.textContent =
    'Your documents are uploaded through the secure evidence page. Uploading a document does not mean it has been verified. ToothScout will review the evidence before approving your application.';

  p.append(notice);

  // ==========================================================
  // PROFESSIONAL REFERENCES
  // ==========================================================

  const referencesTitle = document.createElement('h3');

  referencesTitle.textContent =
    'Professional references';

  p.append(referencesTitle);

  paragraph(
    p,
    'Two professional references are mandatory. Please provide referees who can confirm your dental nursing experience, professional conduct and employment history. Both references must be completed before your application can be submitted.'
  );

  for (let i = 1; i <= 2; i++) {

    const box = document.createElement('fieldset');

    box.className = 'reference-card';

    const legend = document.createElement('legend');

    legend.textContent = 'Reference ' + i;

    box.append(legend);

    const referenceFields = document.createElement('div');

    referenceFields.className = 'fields';

    const fields = [
      ['Practice name', 'practice', 'text', true],
      ['Practice location', 'location', 'text', true],
      ['Your role at this practice', 'nurse_role', 'text', true],
      ['Referee name', 'name', 'text', true],
      ['Referee professional role', 'role', 'text', true],
      ['Professional email address', 'email', 'email', true],
      ['Telephone (optional)', 'phone', 'tel', false],
      ['Worked from', 'from', 'month', true],
      ['Worked until (leave blank if currently employed)', 'until', 'month', false]
    ];

    for (const [
      label,
      key,
      type,
      required
    ] of fields) {

      referenceFields.append(
        field(
          label,
          'ref' + i + '_' + key,
          type,
          required
        )
      );
    }

    box.append(referenceFields);

    p.append(box);
  }


}

// ============================================================
// STEP 5 - PAYMENT DETAILS
// ============================================================

if (step === 4) {

  paragraph(
    p,
    'Provide your payment details so ToothScout can arrange payment for completed shifts. Your banking information is stored separately from your onboarding answers.'
  );

  const paymentStatus = document.createElement('div');

  paymentStatus.className = 'summary';

  const paymentTitle = document.createElement('strong');

  paymentTitle.textContent = bankReady
    ? 'Payment details saved'
    : 'Payment details required';

  const paymentDescription = document.createElement('p');

  paymentDescription.textContent = bankReady
    ? 'Your payment details are saved securely. You do not need to enter them again. You can correct them below and select Save & continue.'
    : 'Please complete your bank details before submitting your application.';

  paymentStatus.append(
    paymentTitle,
    paymentDescription
  );

        p.append(paymentStatus);
      if (bankReady && !state.bankDetails) paragraph(p, 'Bank status is saved, but details could not be retrieved. Please check the secure bank read response before replacing any details.');

  // ----------------------------------------------------------
  // BANK DETAILS
  // ----------------------------------------------------------

  const paymentFields = document.createElement('div');

  paymentFields.className = 'fields';

  const bankFields = [
    {
      label: 'Account holder name',
      key: 'bank_holder',
      type: 'text',
      autocomplete: 'off'
    },
    {
      label: 'Bank or building society name',
      key: 'bank_name',
      type: 'text',
      autocomplete: 'off'
    },
    {
      label: 'Sort code',
      key: 'bank_sort',
      type: 'text',
      autocomplete: 'off'
    },
    {
      label: 'Account number',
      key: 'bank_account',
      type: 'text',
      autocomplete: 'off'
    }
  ];

  for (const item of bankFields) {

    const wrapper = document.createElement('label');

    wrapper.className = 'field';

    wrapper.textContent = item.label;

    const input = document.createElement('input');

    input.type = item.type;

    // IMPORTANT:
    // No name attribute is assigned to bank inputs.
    // This prevents snapshot() from placing banking
    // information into the general wizard draft.

    input.dataset.bank = item.key.replace('bank_', '');

    input.autocomplete = item.autocomplete;

          input.required = !bankReady;
      const saved = state.bankDetails;
      const fieldMap = { bank_holder: 'account_holder', bank_name: 'bank_name', bank_sort: 'sort_code', bank_account: 'account_number' };
      if (saved) input.value = String(saved[fieldMap[item.key]] ?? '');
      input.addEventListener('input', updatePaymentContinue);
      if (item.key === 'bank_sort' || item.key === 'bank_account') {
        input.type = 'password';
        input.autocomplete = 'off';
        const reveal = document.createElement('button');
        reveal.type = 'button'; reveal.className = 'btn';
        reveal.textContent = 'Show ' + (item.key === 'bank_sort' ? 'sort code' : 'account number');
        reveal.setAttribute('aria-pressed', 'false');
        reveal.addEventListener('click', () => {
          const show = input.type === 'password';
          input.type = show ? 'text' : 'password';
          reveal.textContent = (show ? 'Hide ' : 'Show ') + (item.key === 'bank_sort' ? 'sort code' : 'account number');
          reveal.setAttribute('aria-pressed', String(show));
        });
        wrapper.append(input, reveal);
      } else wrapper.append(input);

    if (item.key === 'bank_sort') {

      input.inputMode = 'numeric';

      input.maxLength = 8;

      input.placeholder = '00-00-00';

    }

    if (item.key === 'bank_account') {

      input.inputMode = 'numeric';

      input.maxLength = 8;

      input.placeholder = '12345678';

    }

    paymentFields.append(wrapper);
  }

  p.append(paymentFields);

  // ----------------------------------------------------------
  // Banking is saved by the existing Save & continue button.
  // No separate save button or ordinary draft storage.

  const paymentNotice = document.createElement('p');

  paymentNotice.className = 'hint';

  paymentNotice.textContent =
    'Your bank details are used for payment administration. ToothScout must verify your application before you can accept shifts.';

  p.append(paymentNotice);

}
// ============================================================
// STEP 6 - REVIEW AND SUBMIT
// ============================================================

if (step === 5) {

  paragraph(
    p,
    'Review your onboarding information before submitting your application to ToothScout.'
  );

  // ----------------------------------------------------------
  // APPLICATION COMPLETION SUMMARY
  // ----------------------------------------------------------

  const completed = validSections();

  const reviewSections = [
    ['personal', 'About you'],
    ['professional', 'Professional profile'],
    ['availability', 'Availability and travel'],
    ['documents', 'Documents and references'],
    ['payment', 'Payment details']
  ];

  // Full applicant review, with editable sections. Bank details remain outside draft.
  const d = state.draft;
  const reviewRows = [
    ['personal', 'About you', [
      ['First name', d.first_name], ['Last name', d.last_name], ['Email', d.email],
      ['Telephone', d.phone], ['Address line 1', d.address_line1],
      ['Address line 2', d.address_line2], ['Town or city', d.address_town],
      ['County', d.address_county], ['Postcode', d.postcode]]],
    ['professional', 'Professional profile', [
      ['GDC number', d.gdc], ['Years of experience', d.experience],
      ['Software', d.software], ['Specialisms', d.specialisms],
      ['Reception work', d.reception_willing]]],
    ['availability', 'Availability and travel', [
      ['Working days', d.working_days || d.days],
      ['Travel distance', d.travel_distance || d.distance],
      ['Transport', d.transport || d.travel_methods]]],
    ['documents', 'Documents and professional references', []],
          ['payment', 'Payment details', []]
  ];
  // Include every saved non-sensitive field, including reference fields and newer questions.
  const shown = new Set(reviewRows.flatMap(row => row[2].map(pair => pair[0])));
  const coveredKeys = new Set(['first_name','last_name','email','phone','address_line1','address_line2','address_town','address_county','postcode','gdc','experience','software','specialisms','reception_willing','working_days','days','travel_distance','distance','transport','travel_methods']);
  for (const [key, value] of Object.entries(d)) {
    if (coveredKeys.has(key) || BANK_KEYS.has(key) || key.startsWith('bank_') || key === 'declaration') continue;
    const section = key.startsWith('ref1_') || key.startsWith('ref2_') ? 3 : 1;
    reviewRows[section][2].push([key.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),value]);
  }
  for (let index=0; index<reviewRows.length; index++) {
    const [id,label,rows] = reviewRows[index];
    const summary=document.createElement('section'); summary.className='summary';
    const heading=document.createElement('h3'); heading.textContent=label; summary.append(heading);
    const status=document.createElement('p'); status.textContent=completed.includes(id)?'Complete':'Information outstanding'; summary.append(status);
    for (const [name,value] of rows) {
      const line=document.createElement('p');
      const strong=document.createElement('strong'); strong.textContent=name+': ';
      line.append(strong,document.createTextNode(Array.isArray(value)?value.join(', '):String(value??'Not provided')));
      summary.append(line);
    }
          if(id==='payment') bankSummary(summary);
      if(id==='documents') {
      for(const [kind,kindLabel] of KINDS.filter(([kind]) => kind !== 'qualification')) {
        const uploads=state.evidence.filter(item=>item.kind===kind).sort((a,b)=>String(b.uploaded_at||'').localeCompare(String(a.uploaded_at||'')));
        const latest=uploads[0];
        const line=document.createElement('p'); line.textContent=kindLabel+': '+(latest ? (latest.original_name||'Uploaded')+' ('+(latest.status||'pending')+')' : 'Not uploaded'); summary.append(line);
      }
    }
    const edit=document.createElement('button'); edit.type='button'; edit.textContent='Edit '+label;
    edit.addEventListener('click',()=>navigate(index)); summary.append(edit); p.append(summary);
  }

  // ----------------------------------------------------------
  // COMPLIANCE VERIFICATION NOTICE
  // ----------------------------------------------------------

  const verificationNotice = document.createElement('div');

  verificationNotice.className = 'summary';

  const verificationTitle = document.createElement('strong');

  verificationTitle.textContent =
    'What happens after submission?';

  verificationNotice.append(verificationTitle);

  paragraph(
    verificationNotice,
    'ToothScout will review your professional registration, identity, proof of address, compliance documents and professional references.'
  );

  paragraph(
    verificationNotice,
    'We may contact you if additional information is required. You will not be able to undertake shifts until your application has been approved.'
  );

  p.append(verificationNotice);

  // ----------------------------------------------------------
  // DECLARATION
  // ----------------------------------------------------------

  const declarationLabel = document.createElement('label');

  declarationLabel.className = 'check';

  const declarationInput = document.createElement('input');

  declarationInput.type = 'checkbox';

  declarationInput.id = 'declaration';

  declarationLabel.append(
    declarationInput,
    document.createTextNode(
      ' I confirm that I have reviewed my application and, to the best of my knowledge, my information, documents, qualifications, references and payment details are accurate, complete and up to date. I understand ToothScout may verify these details and contact my referees. Missing or incorrect information may delay review while corrections are requested; unresolved material discrepancies may result in my application being declined after review. I will promptly report changes or errors. I understand I cannot undertake placements until approved.'
    )
  );

  declarationInput.addEventListener('change', updateSubmitAvailability);
  p.append(declarationLabel);

  // ----------------------------------------------------------
  // OUTSTANDING INFORMATION
  // ----------------------------------------------------------

  const missingSections = reviewSections.filter(
    ([id]) => !completed.includes(id)
  );

  if (missingSections.length > 0) {

    const warning = document.createElement('p');

    warning.className = 'hint';

    warning.textContent =
      'You still have outstanding onboarding requirements. Please return to the relevant sections and complete them before submitting.';

    p.append(warning);
  }

}
  }
      // Query parameter is the visible one-based wizard stage (1 through 6).
    function syncStepUrl() {
      const url = new URL(window.location.href);
      url.searchParams.set('step', String(state.step + 1));
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
    function initialStep() {
      const value = new URLSearchParams(window.location.search).get('step');
      const step = Number(value);
      return value !== null && Number.isInteger(step) && step >= 1 && step <= 6 ? step - 1 : 0;
    }
    function paymentValues() {
    const values = {};
    document.querySelectorAll('#panel [data-bank]').forEach(input => {
      values[input.dataset.bank] = input.value.trim();
    });
    return values;
  }
  function paymentValid(values) {
    return filled(values.holder) && filled(values.name) &&
      digits(values.sort).length === 6 && digits(values.account).length === 8;
  }
  function paymentChanged(values) {
    const b = state.bankDetails;
    return !b || values.holder !== b.account_holder || values.name !== b.bank_name ||
      digits(values.sort) !== digits(b.sort_code) ||
      digits(values.account) !== digits(b.account_number);
  }
  function updatePaymentContinue() {
    if (state.step !== 4) return;
    const button = $('#next');
    if (!button) return;
    const valid = paymentValid(paymentValues());
    button.disabled = state.busy || state.submitted || !valid;
    button.style.opacity = valid && !button.disabled ? '1' : '0.45';
    button.style.cursor = button.disabled ? 'not-allowed' : 'pointer';
    button.style.backgroundColor = button.disabled ? '#98A2B3' : '#00B3A4';
    button.style.color = button.disabled ? '#344054' : '#002B40';
  }
  function updateSubmitAvailability() {
    const button = $('#next');
    if (!button || state.step !== 5) return;
    const ready = Object.values(sectionChecks()).every(Boolean);
    const declared = $('#declaration')?.checked === true;
    button.disabled = state.busy || state.submitted || (!state.correctionMode && (!ready || !declared));
    button.setAttribute('aria-disabled', String(button.disabled));
    button.style.opacity = button.disabled ? '0.45' : '1';
    button.style.cursor = button.disabled ? 'not-allowed' : 'pointer';
    button.style.backgroundColor = button.disabled ? '#98A2B3' : '';
    button.style.color = '';
  }
  // Status-only view for submitted nurses; reads actual Supabase state.
  function renderApplicationTracker(panel) {
    const style = el('style');
    style.textContent = `
      .ts-track-card{font-family:inherit;color:#083047;max-width:760px;margin:auto}
      .ts-track-hero{background:linear-gradient(120deg,#e5faf6,#f6fbff);border:1px solid #b9e7e1;border-radius:22px;padding:25px;margin-bottom:22px}
      .ts-track-mark{display:inline-flex;align-items:center;gap:9px;color:#007d79;font-weight:800;letter-spacing:.08em;font-size:12px}
      .ts-track-tooth{font-size:28px;line-height:1}
      .ts-track-card h2{font-size:clamp(23px,4vw,32px);line-height:1.2;margin:14px 0}
      .ts-track-card p{line-height:1.65;color:#426675}
      .ts-track-stages{list-style:none;margin:22px 0;padding:0;display:grid;gap:0}
      .ts-track-stages li{display:flex;gap:15px;position:relative;padding:0 0 23px}
      .ts-track-stages li:not(:last-child):before{content:'';position:absolute;left:17px;top:35px;bottom:0;width:3px;background:#d4e6e8}
      .ts-track-stages li.done:not(:last-child):before{background:#00afa3}
      .ts-track-dot{display:grid;place-items:center;flex:0 0 36px;height:36px;border-radius:50%;border:2px solid #b7cbd0;background:#fff;color:#597480;font-weight:800}
      .ts-track-stages .done .ts-track-dot{background:#00a99c;border-color:#00a99c;color:#fff}
      .ts-track-stages .current .ts-track-dot{border-color:#00a99c;box-shadow:0 0 0 5px #d9f8f3;animation:tsPulse 2.5s ease-in-out infinite}
      .ts-track-stages strong{display:block;margin:5px 0;color:#073047}
      .ts-track-stages small{color:#53727d;line-height:1.5}
      .ts-track-info{background:#f4f9fb;border-radius:14px;padding:18px}
      .ts-track-refresh{border:0;background:#00afa3;color:#062f3f;font-weight:800;padding:12px 18px;border-radius:10px;cursor:pointer;margin-top:15px}
      .ts-track-refresh:focus-visible{outline:3px solid #e0a42e;outline-offset:3px}
      @keyframes tsPulse{50%{box-shadow:0 0 0 9px #e6faf6}}
      @media(prefers-reduced-motion:reduce){.ts-track-stages .current .ts-track-dot{animation:none}}
    `;
    panel.append(style);
    const card = el('div','ts-track-card');
    const hero = el('div','ts-track-hero');
    hero.append(el('div','ts-track-mark','🦷 TOOTHSCOUT · APPLICATION TRACKER'));
    const status = state.status;
    const more = ['changes_required','more_information_required'].includes(status);
    const reviewing = ['under_review','under review','pending_review','in_review'].includes(status);
    const rejected = status === 'rejected';
    const title = status==='approved' ? 'Welcome to ToothScout' : more ? 'Your action is needed'  : rejected ? 'An update about your application' : reviewing ? 'Your application is being reviewed' : 'Application received';
    hero.append(el('h2','',title));
    hero.append(el('p','',more ? 'We need some additional information to progress your ToothScout application. Please review the highlighted sections and provide the requested corrections or missing information. You can complete and submit each section separately. If you have questions, use the relevant section correspondence facility. Once submitted, ToothScout will review the updates. We will contact you if further information is needed; otherwise your application will progress towards approval, subject to remaining checks. Please check your portal and email regularly.' : rejected ? 'Please check your email for an update from ToothScout.' : reviewing ? 'Our team is checking your application and professional evidence.' : 'Your onboarding is complete and your application is awaiting review. Please check back in a few days.'));
    card.append(hero);
    const stages=el('ol','ts-track-stages');
    const stageData=[
      ['Application received','We have received your application to join the ToothScout community.'],
      ['Awaiting review','Your application has been received and queued for assessment.'],
      ['Review in progress',more?'ToothScout has completed the initial review and requested corrections.':'Our team is checking your documents and professional details.'],
      [more?'More information requested':rejected?'Decision communicated':'Decision and approval',more?'Please complete the requested changes and resubmit.':'We will contact you when a decision is recorded.']
    ];
    const current=status==='approved'?4:more||rejected?3:reviewing?2:1;
    stageData.forEach(([heading,description],i)=>{
      const li=el('li',i<current?'done':i===current?'current':'');
      const dot=el('span','ts-track-dot',i<current?'✓':String(i+1));
      const detail=el('div');detail.append(el('strong','',heading),el('small','',description));li.append(dot,detail);stages.append(li);
    });
    card.append(stages);
    const info=el('div','ts-track-info');
    // Next-step guidance is consolidated in the introduction.
    
      if(more && state.correctionMode){
        const action=el('section','ts-correction-card');
        action.append(el('h3','','Changes requested by ToothScout'));
        action.append(el('p','ts-correction-note',state.reviewNote||'Please review the selected sections and confirm the information requested.'));
        if(!state.correctionSections.length)action.append(el('p','','No correction sections were returned. Contact ToothScout support.'));
        state.correctionSections.forEach(key=>{
          const index=SECTION_KEYS.indexOf(key);
          const row=el('div','ts-correction-row');row.append(el('strong','',SECTION_NAMES[key]||key));
          if(index>=0){const btn=el('button','ts-track-refresh','Review and edit');btn.type='button';btn.addEventListener('click',()=>enterCorrections(index));row.append(btn);}
          action.append(row);
        });
        card.append(action);
      }
      info.append(el('small','','Your application status is loaded from ToothScout each time you sign in.'));
      card.append(info);panel.append(card); }
  function render() {
    document.body.classList.toggle('ts-submitted-view',state.submitted);
      if(state.submitted && !document.getElementById('ts-nurse-signout')){
        const header=document.querySelector('header');
        if(header){const btn=el('button','ts-nurse-signout','Sign out');btn.id='ts-nurse-signout';btn.type='button';btn.addEventListener('click',async()=>{btn.disabled=true;try{const {error}=await state.client.auth.signOut();if(error)throw error;window.location.replace('account.html')}catch(e){btn.disabled=false;toast('Sign out failed: '+e.message)}});header.append(btn)}
      }

    const panel = $('#panel');
    if(!panel) { toast('Wizard panel missing from wizard.html'); return; }
    panel.replaceChildren();
    if(state.submitted) {
      renderApplicationTracker(panel);
      if(state.user) {
        mountNurseCorrections({db:state.client,nurse:state.user.id,status:state.status});
          mountNurseGeneralMessages({db:state.client,nurse:state.user.id}).catch(e=>console.error('[ToothScout] General messaging unavailable',e));
        enhanceNurseTracker({db:state.client,nurse:state.user.id,status:state.status});
      }
    } else {
      const p=el('div','wizard-panel'); const f=el('div','fields');
      panel.append(el('h2','',TITLES[state.step]),p,f);
      renderStep(p,f);
    }
    const back=$('#back'), next=$('#next');
    if(back) { back.disabled=state.busy || state.step===0 || state.submitted || (state.correctionMode && !allowedStep(state.step-1)); back.onclick=()=>navigate(state.step-1); }
    if(state.correctionMode && state.step!==5) {
      const finish=el('button','ts-track-refresh','Review and resubmit corrections'); finish.type='button';
      finish.onclick=async()=>{ if(state.dirty) await saveDraft(); if(state.dirty){toast('Please save changes before continuing.');return;} state.step=5;render(); };
      panel.append(finish);
    }
    if(next) { next.disabled=state.busy || state.submitted; next.textContent=state.step===5?(state.correctionMode?'Resubmit corrections':'Submit application'):(state.correctionMode?'Save changes & review →':'Save & continue →'); next.onclick=state.step===5?(state.correctionMode?resubmitCorrections:submit):()=>navigate(state.correctionMode?5:state.step+1); }
    if(state.submitted) {
      if(back) back.style.display='none';
      if(next) next.style.display='none';
      const side=$('.side'); if(side) side.style.display='none';
      const counter=$('#counter');if(counter) counter.textContent='APPLICATION STATUS';
      const fill=$('#fill');if(fill) fill.style.width='100%';
      return;
    }
    updateProgress();
    updateSubmitAvailability();
    if (state.step === 4) updatePaymentContinue();
    else if (next && state.step !== 5) { next.style.opacity = ""; next.style.cursor = ""; next.style.backgroundColor = ""; next.style.color = ""; }
  }
  async function navigate(next, sidebar=false) {
          if(state.busy || state.navigating) return;
      state.navigating = true;
      try {
      clearTimeout(state.saveTimer);
    if(state.dirty || state.savePromise) { try { await saveDraft(); if(state.dirty) throw new Error('Unsaved changes remain'); } catch(e) { err('Unable to save before continuing',e); return; } }
    if (state.step === 4 && next > 4) {
      const values = paymentValues();
      if (!paymentValid(values)) {
        toast('Incomplete: Enter account holder, bank name, six-digit sort code and eight-digit account number.');
        return;
      }
      if (paymentChanged(values)) {
        const saved = await saveBank(values);
        if (!saved) return;
      }
    }
    // Backwards navigation is always allowed. Forward navigation requires the current section.
    if (state.correctionMode && !allowedStep(next)) {toast('Only the requested sections can be edited.');return;}
      if (next > state.step && !sidebar && !state.correctionMode) {
      if (state.step < 5) {
        const key = ['personal','professional','availability','documents','payment'][state.step];
        if (!sectionChecks()[key]) {
          const hints = [
            'Complete your name, contact details and residential address before continuing.',
            'Complete your GDC number, experience, software, specialisms and reception preference.',
            'Select your working days, travel distance and transport method.',
            'Upload the required evidence and complete both professional references.',
            'Save your bank details before continuing.'
          ];
          toast('Incomplete: ' + hints[state.step]);
          return;
        }
      }
      // Confirm that Supabase returns the saved answers before leaving the section.
      if (state.step <= 3) {
        try {
          const loaded = await loadSavedAnswers();
          const expected = sanitize(state.draft);
          const keys = Object.keys(expected).filter(k => expected[k] !== undefined);
          if (!keys.every(k => JSON.stringify(loaded[k]) === JSON.stringify(expected[k]))) {
            toast('Save could not be verified. Your answers may not have been retained. Please stay on this page and check the Supabase onboarding record.');
            return;
          }
        } catch(e) { err('Unable to verify saved answers', e); return; }
      }
    }
    if(!state.correctionMode && sidebar && next===5 && !Object.values(sectionChecks()).every(Boolean)) { toast('Complete all onboarding sections before returning to final review.'); return; }
          state.step=Math.max(0,Math.min(5,next)); syncStepUrl(); render(); window.scrollTo({top:0,behavior:'smooth'});
      } finally { state.navigating = false; }
    }
    async function saveBank(values) {
      if (state.busy) return false;
      state.busy = true;
      try {
        await rpc('bankSave', {
          holder: values.holder, name: values.name,
          sort: digits(values.sort), account: digits(values.account)
        });
        await refreshBankDetails();
        if (!state.bankReady || paymentChanged(values)) {
          throw new Error('Saved payment details could not be verified. Please try again.');
        }
        toast('Payment details saved securely');
        return true;
      } catch(e) {
        err('Bank details not confirmed as saved', e);
        return false;
      } finally {
        state.busy = false;
      }
    }
    async function refreshBankDetails() {
      // Values are held in memory only. Never write to localStorage or onboarding draft.
      const result = await rpc('bankRead');
      const row = Array.isArray(result) ? result[0] : result;
      // Supabase table-valued RPCs commonly return arrays; an empty array means no record.
      if (row && typeof row === 'object' &&
          filled(row.account_holder) && filled(row.bank_name) &&
          digits(row.sort_code).length === 6 && digits(row.account_number).length === 8) {
        state.bankDetails = {
          account_holder: String(row.account_holder), bank_name: String(row.bank_name),
          sort_code: digits(row.sort_code), account_number: digits(row.account_number)
        };
        state.bankReady = true;
      } else {
        state.bankDetails = null;
        state.bankReady = false;
        // No sensitive response values in the diagnostic message.
        console.warn('[ToothScout] Bank read returned no complete bank record. Check RPC response shape and permissions.');
      }
    }
  function bankSummary(container) {
    if (!state.bankDetails) {
      container.append(el('p','hint','Bank information is unavailable. Check the secure bank retrieval function before submitting.'));
      return;
    }
    const b = state.bankDetails;
    const summary = el('div','summary');
    summary.append(el('strong','','Saved bank details'));
    const holder=el('p','', 'Account holder: '+b.account_holder);
    const bank=el('p','', 'Bank: '+b.bank_name);
    const sort=el('p',''); const account=el('p','');
    const masked = () => {sort.textContent='Sort code: **-**-'+String(b.sort_code).slice(-2); account.textContent='Account number: ****'+String(b.account_number).slice(-4);};
    const reveal=el('button','','Show full bank details'); reveal.type='button';
    let visible=false;
    reveal.addEventListener('click',()=>{
      visible=!visible;
      if(visible) {sort.textContent='Sort code: '+String(b.sort_code).replace(/(\d{2})(\d{2})(\d{2})/,'$1-$2-$3'); account.textContent='Account number: '+b.account_number;}
      else masked();
      reveal.textContent=visible?'Hide bank details':'Show full bank details';
    });
    masked(); summary.append(holder,bank,sort,account,reveal); container.append(summary);
  }
  function readBankStatus(data) { const row=Array.isArray(data)?data[0]:data; return row===true || row?.saved===true || row?.has_bank_details===true || row?.ready===true || row?.bank_ready===true; }
  function readStatus(data) { const row=Array.isArray(data)?data[0]:data; return text(row?.state || row?.status || row?.application_status || row?.onboarding_status).toLowerCase(); }
  async function refreshEvidence() {
    // Read-only query. Must match the existing evidence table's user linkage and RLS.
    const result=await state.client.from('ts_nurse_evidence').select('*').eq('nurse_id',state.user.id);
    if(result.error) throw result.error;
    state.evidence=arr(result.data);
  }
  async function submit() {
    if(state.busy||state.submitted) return;
    if(!state.correctionMode && !Object.values(sectionChecks()).every(Boolean)) { toast('Complete all five onboarding sections before submitting.'); return; }
    if(!state.correctionMode && !$('#declaration')?.checked) {toast('Please accept the accuracy and reference-contact declaration.');return;}
    state.busy=true;
    try {
      if(state.dirty || state.savePromise) await saveDraft();
      if(state.dirty) throw new Error('Unsaved answers remain. Submission stopped.');
      await refreshEvidence();
      await refreshBankDetails();
      if(!state.correctionMode && !Object.values(sectionChecks()).every(Boolean)) { toast('Your application is incomplete. Please complete all five sections.'); return; }
      // A server-side transaction must validate references, evidence, and status.
      // The client cannot make an unverified submission function safe.
      const response=await rpc('submit');
      const resultStatus=readStatus(response);
      if(!['submitted','under_review','under review','pending_review'].includes(resultStatus)) throw new Error('Submission RPC did not return a confirmed submitted status. Check the application in Supabase before retrying.');
      state.submitted=true; state.correctionMode=false; state.status=resultStatus; render(); toast('Corrections received by ToothScout');
    } catch(e) {err('Submission not confirmed',e);} finally {state.busy=false; render();}
  }
  async function init() {
    state.client=client();
    if(!state.client?.auth?.getUser || !state.client?.rpc) { toast('Existing Supabase client not found. Check the script initialization in wizard.html.'); return; }
    try {
      const {data,error}=await state.client.auth.getUser(); if(error) throw error;
      if(!data?.user) {location.href=CONFIG.loginPage;return;} state.user=data.user;
      const profileResult=await state.client.from('ts_profiles').select('role,review').eq('id',state.user.id).maybeSingle();
      if(profileResult.error) throw profileResult.error;
      if(!profileResult.data || profileResult.data.role !== 'nurse') throw new Error('Nurse profile not found');
      if(profileResult.data.review === 'approved') {location.replace(CONFIG.approvedPage);return;}
      const result=await rpc('load');
      state.status=readStatus(result);
      const statusRow=Array.isArray(result)?result[0]:result;
      state.reviewNote=String(statusRow?.review_note||'');
      const historyResult=await state.client.from('ts_application_review_history').select('section_key,comment_text,created_at').eq('nurse_id',state.user.id).eq('visibility','nurse').order('created_at',{ascending:false}).limit(30);
      state.reviewHistory=historyResult.error?[]:historyResult.data||[];
      state.correctionSections=Array.isArray(statusRow?.changes_sections)?statusRow.changes_sections:[];
      if(['changes_required','more_information_required'].includes(state.status)){
        try{await refreshEvidence();}catch(e){err('Could not load requested evidence',e);}
      }
      if(['submitted','under_review','under review','pending_review','in_review','rejected','approved','changes_required','more_information_required'].includes(state.status)) {state.submitted=true;render();return;}
      state.draft=await loadSavedAnswers();
              state.step = initialStep();
      // Prefill identity from authenticated user, but do not count unconfirmed defaults as answers.
      if(!filled(state.draft.email) && data.user.email) state.draft.email=data.user.email;
      try {await refreshEvidence();} catch(e) {err('Evidence could not be loaded',e);}
      try {await refreshBankDetails();} catch(e) {state.bankReady=false; err('Bank details could not be retrieved',e);}
              syncStepUrl(); render();
      } catch(e) {err('Unable to initialize onboarding',e);}
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();