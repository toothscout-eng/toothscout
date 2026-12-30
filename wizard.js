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
