import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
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
      save: { name: 'ts_wizard_save', args: data => ({ p_answers: data, p_completed: validSections() }) },
      bankStatus: { name: 'ts_bank_status', args: () => ({}) },
      bankSave: { name: 'ts_bank_save', args: data => ({ p_holder: data.holder, p_bank: data.name, p_sort: data.sort, p_account: data.account }) },
      submit: { name: 'ts_onboarding_submit', args: () => ({}) }
    }
  }, window.TS_WIZARD_CONFIG || {});
  const TITLES = ['About You', 'Professional Profile', 'Availability and Travel', 'Documents and Professional References', 'Payment Details', 'Review and Submit'];
  const DISTANCES = ['5', '10', '15', '20', '30', '40', '50', '60_plus'];
  const KINDS = [['gdc','GDC registration'],['identity','Proof of identity'],['proof_of_address','Proof of address'],['rtw','Right to work'],['dbs','Enhanced DBS'],['indemnity','Professional indemnity'],['hepb','Hepatitis B / occupational health'],['bls','Basic or immediate life support'],['safeguarding','Safeguarding'],['qualification','Dental nursing qualification'],['cv','CV (recommended)']];
  const BANK_KEYS = new Set(['bank_holder','bank_name','bank_sort','bank_account','holder','sort_code','account_number']);
  const state = { step: 0, draft: {}, evidence: [], bankReady: false, dirty: false, saving: false, savePromise: null, submitted: false, busy: false, saveTimer: null, lastError: '', client: null, user: null, status: '' };
  const $ = (selector, root = document) => root.querySelector(selector);
  const el = (tag, className, text) => { const x = document.createElement(tag); if(className) x.className = className; if(text !== undefined) x.textContent = text; return x; };
  const text = value => String(value ?? '').trim();
  const filled = value => text(value).length > 0;
  const arr = value => Array.isArray(value) ? value : [];
  const has = (key, value) => arr(state.draft[key]).includes(value);
  const validEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(value));
  const digits = value => text(value).replace(/\D/g, '');
  const toast = message => {
    const node = $('#alert');
    if(node) { node.textContent = message; node.setAttribute('role','status'); }
    const status = $('#saveState');
    if(status) status.textContent = message;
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
    const possible = record?.answers ?? record?.draft ?? record?.wizard_data ?? record?.data ?? record?.onboarding_data ?? {};
    return sanitize(typeof possible === 'string' ? JSON.parse(possible) : possible);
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
    return KINDS.filter(([key]) => key !== 'cv').every(([key]) => accepted.some(item => item.kind === key));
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
        const row=el('div','step'+(i===state.step?' active':'')+(i<state.step?' done':''),title);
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
  if (step === 0) {
    paragraph(p, 'Tell us about yourself so ToothScout can identify and contact you.');
    f.append(
      field('First name', 'first_name', 'text', true),
      field('Last name', 'last_name', 'text', true),
      field('Email address', 'email', 'email', true),
      field('Telephone', 'phone', 'tel', true)
    );
    const addressTitle = document.createElement('h3');
    addressTitle.textContent = 'Your residential address';
    p.append(addressTitle);
    paragraph(p, 'Enter the address where you currently live. If postcode lookup cannot identify your property, use the manual address fields below.');
    const postcodeField = field('Postcode', 'postcode', 'text', true);
    const postcodeInput = postcodeField.querySelector('input');
    postcodeInput.autocomplete = 'postal-code';
    postcodeInput.addEventListener('change', () => {
      const cleaned = postcodeInput.value.toUpperCase().replace(/\s+/g, '');
      if(cleaned.length >= 5) {
        const formatted = cleaned.slice(0,-3) + ' ' + cleaned.slice(-3);
        postcodeInput.value = formatted;
        draft.postcode = formatted;
        changed();
      }
    });
    f.append(postcodeField);
    const postcodeActions = document.createElement('div');
    postcodeActions.className = 'field wide';
    const lookup = document.createElement('button');
    lookup.type = 'button';
    lookup.className = 'btn';
    lookup.textContent = 'Check postcode (free)';
    const lookupStatus = document.createElement('p');
    lookupStatus.className = 'hint';
    lookupStatus.setAttribute('aria-live','polite');
    lookup.addEventListener('click', async () => {
      const code = text(postcodeInput.value).replace(/\s+/g,'').toUpperCase();
      if(!/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(code)) {
        lookupStatus.textContent = 'Please enter a valid UK postcode.';
        return;
      }
      lookup.disabled = true;
      lookupStatus.textContent = 'Checking postcode…';
      try {
        const response = await fetch('https://api.postcodes.io/postcodes/' + encodeURIComponent(code));
        if(!response.ok) throw new Error('Postcode not found. You can still enter your address manually.');
        const payload = await response.json();
        if(!payload?.result?.postcode) throw new Error('Postcode not found.');
        draft.postcode = payload.result.postcode;
        postcodeInput.value = draft.postcode;
        changed();
        lookupStatus.textContent = 'Postcode recognised. Please enter your house or flat, street and town below. This free service does not list individual residential properties.';
      } catch(error) {
        lookupStatus.textContent = error.message || 'Postcode lookup unavailable. Enter your address manually.';
      } finally { lookup.disabled = false; }
    });
    postcodeActions.append(lookup,lookupStatus);
    f.append(postcodeActions);
    const manual = document.createElement('fieldset');
    manual.className = 'reference-card';
    const legend = document.createElement('legend');
    legend.textContent = 'Enter residential address manually';
    manual.append(legend);
    const manualFields = document.createElement('div');
    manualFields.className = 'fields';
    manualFields.append(
      field('House / flat number and street (address line 1)', 'address_line1', 'text', true),
      field('Address line 2 (optional)', 'address_line2', 'text', false),
      field('Town or city', 'address_town', 'text', true),
      field('County (optional)', 'address_county', 'text', false)
    );
    manual.querySelector('legend').setAttribute('aria-label','Manual residential address entry');
    manual.append(manualFields);
    p.append(manual);
  }

  // ============================================================
  if (step === 0) {
    paragraph(p, 'Tell us about yourself so ToothScout can identify and contact you.');
    f.append(
      field('First name', 'first_name', 'text', true),
      field('Last name', 'last_name', 'text', true),
      field('Email address', 'email', 'email', true),
      field('Telephone', 'phone', 'tel', true),
      field('Postcode', 'postcode', 'text', true)
    );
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
  slider.min = '0';
  slider.max = String(distances.length - 1);
  slider.step = '1';
  slider.value = String(initialIndex);

  slider.setAttribute(
    'aria-label',
    'Maximum preferred travel distance'
  );

  slider.addEventListener('input', () => {

    const selected = distances[Number(slider.value)];

    draft.radius = selected;

    distanceDisplay.textContent = distanceText(selected);

    changed();
  });

  travelField.append(slider);

  const sliderLabels = document.createElement('div');

  sliderLabels.className = 'travel-slider-labels';

  sliderLabels.style.display = 'flex';
  sliderLabels.style.justifyContent = 'space-between';
  sliderLabels.style.fontSize = '12px';
  // Match labels to the centres of the native range thumb at each end.
  sliderLabels.style.paddingInline = '8px';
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
    ['qualification', 'Dental nursing qualification'],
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

    link.href = 'evidence.html';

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

  // ==========================================================
  // ADDITIONAL COMPLIANCE LINKS
  // ==========================================================

  const links = document.createElement('div');

  links.className = 'evidence-links';

  const pages = [
    ['Upload documents', 'evidence.html'],
    ['Compliance overview', 'compliance.html']
  ];

  for (const [label, url] of pages) {

    const link = document.createElement('a');

    link.href = url;

    link.textContent = label + ' ↗';

    links.append(link);
  }

  p.append(links);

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
    ? 'Your bank details have been recorded. You can update them below if necessary.'
    : 'Please complete your bank details before submitting your application.';

  paymentStatus.append(
    paymentTitle,
    paymentDescription
  );

  p.append(paymentStatus);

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

    wrapper.append(input);

    paymentFields.append(wrapper);
  }

  p.append(paymentFields);

  // ----------------------------------------------------------
  // SAVE BANK DETAILS
  // ----------------------------------------------------------

  const savePaymentButton = document.createElement('button');

  savePaymentButton.type = 'button';

  savePaymentButton.className = 'btn primary';

  savePaymentButton.textContent = bankReady
    ? 'Update payment details'
    : 'Save payment details securely';

  savePaymentButton.addEventListener(
    'click',
    saveBank
  );

  p.append(savePaymentButton);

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

  for (const [id, label] of reviewSections) {

    const summary = document.createElement('div');

    summary.className = 'summary';

    const title = document.createElement('strong');

    title.textContent = label;

    const status = document.createElement('small');

    const isComplete = completed.includes(id);

    status.textContent = isComplete
      ? 'Complete ✓'
      : 'Information outstanding';

    status.style.color = isComplete
      ? '#008f83'
      : '#b45309';

    summary.append(title, status);

    p.append(summary);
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
      ' I confirm that the information and documents I have provided are accurate, that my professional references may be contacted for verification, and that I understand ToothScout must approve my application before I can undertake placements.'
    )
  );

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
  function render() {
    const panel = $('#panel');
    if(!panel) { toast('Wizard panel missing from wizard.html'); return; }
    panel.replaceChildren();
    if(state.submitted) {
      panel.append(el('h2','','Application submitted / Under review'),el('p','','Your application has been received. ToothScout will review it and contact you if further information is required.'));
    } else {
      const p=el('div','wizard-panel'); const f=el('div','fields');
      panel.append(el('h2','',TITLES[state.step]),p,f);
      renderStep(p,f);
    }
    const back=$('#back'), next=$('#next');
    if(back) { back.disabled=state.busy || state.step===0 || state.submitted; back.onclick=()=>navigate(state.step-1); }
    if(next) { next.disabled=state.busy || state.submitted; next.textContent=state.step===5?'Submit application':'Save & continue →'; next.onclick=state.step===5?submit:()=>navigate(state.step+1); }
    updateProgress();
  }
  async function navigate(next) {
    if(state.busy) return;
    clearTimeout(state.saveTimer);
    if(state.dirty || state.savePromise) { try { await saveDraft(); if(state.dirty) throw new Error('Unsaved changes remain'); } catch(e) { err('Unable to save before continuing',e); return; } }
    state.step=Math.max(0,Math.min(5,next)); render(); window.scrollTo({top:0,behavior:'smooth'});
  }
  async function saveBank() {
    if(state.busy) return;
    const values={}; document.querySelectorAll('#panel [data-bank]').forEach(input=>{values[input.dataset.bank]=input.value.trim();});
    if(!filled(values.holder)||!filled(values.name)||digits(values.sort).length!==6||digits(values.account).length!==8) { toast('Enter account holder, bank name, six-digit sort code and eight-digit account number.'); return; }
    state.busy=true;
    try { await rpc('bankSave',{holder:values.holder,name:values.name,sort:digits(values.sort),account:digits(values.account)}); const status=await rpc('bankStatus'); state.bankReady=readBankStatus(status); if(!state.bankReady) throw new Error('Bank save returned, but bank status did not confirm completion.'); toast('Payment details saved securely'); render(); }
    catch(e) { err('Bank details not confirmed as saved',e); }
    finally { state.busy=false; }
  }
  function readBankStatus(data) { const row=Array.isArray(data)?data[0]:data; return row===true || row?.saved===true || row?.has_bank_details===true || row?.ready===true || row?.bank_ready===true; }
  function readStatus(data) { const row=Array.isArray(data)?data[0]:data; return text(row?.status || row?.application_status || row?.onboarding_status).toLowerCase(); }
  async function refreshEvidence() {
    // Read-only query. Must match the existing evidence table's user linkage and RLS.
    const result=await state.client.from('ts_nurse_evidence').select('*').eq('nurse_id',state.user.id);
    if(result.error) throw result.error;
    state.evidence=arr(result.data);
  }
  async function submit() {
    if(state.busy||state.submitted) return;
    if(!$('#declaration')?.checked) {toast('Please accept the accuracy and reference-contact declaration.');return;}
    state.busy=true;
    try {
      if(state.dirty || state.savePromise) await saveDraft();
      if(state.dirty) throw new Error('Unsaved answers remain. Submission stopped.');
      await refreshEvidence();
      const bank=await rpc('bankStatus'); state.bankReady=readBankStatus(bank);
      if(!Object.values(sectionChecks()).every(Boolean)) { toast('Your application is incomplete. Please complete all five sections.'); return; }
      // A server-side transaction must validate references, evidence, and status.
      // The client cannot make an unverified submission function safe.
      const response=await rpc('submit');
      const resultStatus=readStatus(response);
      if(!['submitted','under_review','under review','pending_review'].includes(resultStatus)) throw new Error('Submission RPC did not return a confirmed submitted status. Check the application in Supabase before retrying.');
      state.submitted=true; state.status=resultStatus; render(); toast('Application submitted successfully');
    } catch(e) {err('Submission not confirmed',e);} finally {state.busy=false;}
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
      if(['submitted','under_review','under review','pending_review','rejected'].includes(state.status)) {state.submitted=true;render();return;}
      state.draft=parseDraft(result);
      // Prefill identity from authenticated user, but do not count unconfirmed defaults as answers.
      if(!filled(state.draft.email) && data.user.email) state.draft.email=data.user.email;
      try {await refreshEvidence();} catch(e) {err('Evidence could not be loaded',e);}
      try {state.bankReady=readBankStatus(await rpc('bankStatus'));} catch(e) {err('Bank status could not be verified',e);}
      render();
    } catch(e) {err('Unable to initialize onboarding',e);}
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
