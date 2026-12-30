// ============================================================
// STEP 2 - PROFESSIONAL PROFILE
// ============================================================

if (step === 1) {

  paragraph(
    p,
    'Tell practices what you can do. Your GDC registration will be checked separately.'
  );

  f.append(

    field(
      'GDC registration number',
      'gdc',
      'text',
      true
    ),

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

  // ----------------------------------------------------------
  // RECEPTION WORK PREFERENCE
  // ----------------------------------------------------------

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
