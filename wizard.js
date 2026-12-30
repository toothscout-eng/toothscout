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
