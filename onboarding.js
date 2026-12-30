import {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
} from './supabase-config.js';

(async () => {
  'use strict';

  const $ = id => document.getElementById(id);

  const notice = (text, bad = false) => {
    const element = $('notice');

    element.textContent = text;
    element.className = 'notice' + (bad ? ' error' : '');
  };

  // Supabase configuration
  const url = SUPABASE_URL;
  const key = SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    notice('Supabase configuration is missing.', true);
    return;
  }

  if (!window.supabase) {
    notice('Supabase library could not be loaded.', true);
    return;
  }

  const db = window.supabase.createClient(url, key);

  // Check authenticated user
  const {
    data: { user },
    error: authError
  } = await db.auth.getUser();

  if (authError || !user) {
    window.location.replace('account.html');
    return;
  }

  // Retrieve nurse profile
  const {
    data: profile,
    error: profileError
  } = await db
    .from('ts_profiles')
    .select('role,review')
    .eq('id', user.id)
    .single();

  if (profileError || profile?.role !== 'nurse') {
    notice('This page is available to nurse accounts only.', true);
    return;
  }

  // Existing ToothScout onboarding sections
  const sections = [
    [
      'profile',
      'Profile and rates',
      'nurse-portal.html'
    ],
    [
      'availability',
      'Weekly availability',
      'nurse-portal.html'
    ],
    [
      'dates',
      'Date exceptions',
      'nurse-portal.html'
    ],
    [
      'experience',
      'Experience and education',
      'nurse-portal.html'
    ],
    [
      'references',
      'Professional references',
      'references.html'
    ],
    [
      'evidence',
      'Qualifications and evidence',
      'evidence.html'
    ],
    [
      'compliance',
      'Compliance and declarations',
      'compliance.html'
    ]
  ];

  let state;

  // Display onboarding status and sections
  function render() {

    const names = {
      draft: 'Not submitted',
      submitted: 'Submitted, awaiting review',
      under_review: 'Under ToothScout review',
      changes_required: 'Changes required',
      approved: 'Approved'
    };

    $('status').textContent =
      names[state.state] || state.state;

    $('status').className =
      'badge ' +
      (
        state.state === 'approved'
          ? 'good'
          : state.state === 'changes_required'
          ? 'danger'
          : state.state === 'submitted' ||
            state.state === 'under_review'
          ? 'warn'
          : ''
      );

    let statusMessage = '';

    switch (state.state) {

      case 'draft':
        statusMessage =
          'Complete your onboarding sections and submit your application when ready.';
        break;

      case 'submitted':
        statusMessage =
          'Your application has been submitted and is awaiting ToothScout review.';
        break;

      case 'under_review':
        statusMessage =
          'ToothScout is currently reviewing your application.';
        break;

      case 'changes_required':
        statusMessage =
          state.review_note ||
          'Please correct the highlighted sections and resubmit.';
        break;

      case 'approved':
        statusMessage =
          'Your application is approved. You can now access the full nurse portal.';
        break;

      default:
        statusMessage =
          'Your application status is being updated.';
    }

    $('statusDetail').textContent = statusMessage;

    // Display onboarding sections
    $('sections').replaceChildren();

    for (const [id, label, href] of sections) {

      const card = document.createElement('div');
      card.className = 'stage';

      const heading = document.createElement('strong');
      heading.textContent = label;

      card.append(heading);

      // Highlight sections requiring correction
      if (state.changes_sections?.includes(id)) {

        const warning = document.createElement('p');

        warning.textContent = 'Changes requested';
        warning.className = 'badge danger';

        card.append(warning);
      }

      const link = document.createElement('a');

      link.href = href;
      link.className = 'btn secondary';
      link.textContent = 'Open section';

      card.append(link);

      $('sections').append(card);
    }

    // Show submission button only when appropriate
    $('submitCard').classList.toggle(
      'hidden',
      !['draft', 'changes_required'].includes(state.state)
    );

    // Approved nurses can access the full portal
    if (state.state === 'approved') {

      const portalLink = document.createElement('a');

      portalLink.href = 'nurse-portal.html';
      portalLink.className = 'btn';
      portalLink.textContent = 'Open full nurse portal';

      $('statusDetail').append(' ', portalLink);
    }
  }

  // Load current onboarding status and history
  async function refresh() {

    const {
      data,
      error
    } = await db.rpc('ts_onboarding_get_or_create');

    if (error) {
      notice(error.message, true);
      return;
    }

    state = data;

    render();

    const historyResult = await db
      .from('ts_nurse_onboarding_events')
      .select('event_type,created_at,note')
      .eq('nurse_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30);

    $('history').replaceChildren();

    if (historyResult.error) {
      notice(historyResult.error.message, true);
      return;
    }

    if (!historyResult.data.length) {

      const item = document.createElement('li');

      item.textContent =
        'No application activity recorded yet.';

      $('history').append(item);
    }

    for (const event of historyResult.data) {

      const item = document.createElement('li');

      const date =
        new Date(event.created_at).toLocaleString();

      const eventName =
        event.event_type.replaceAll('_', ' ');

      item.textContent =
        `${date} · ${eventName}` +
        (event.note ? ` · ${event.note}` : '');

      $('history').append(item);
    }
  }

  // Submit application for administrator review
  $('submit').addEventListener('click', async () => {

    if (!$('confirm').checked) {

      notice(
        'Please confirm your application is ready before submitting.',
        true
      );

      return;
    }

    const confirmed = window.confirm(
      'Submit your application to ToothScout for review?'
    );

    if (!confirmed) return;

    $('submit').disabled = true;

    const {
      error
    } = await db.rpc('ts_onboarding_submit');

    $('submit').disabled = false;

    if (error) {

      notice(error.message, true);

    } else {

      notice(
        'Your application has been submitted successfully.'
      );

      await refresh();
    }
  });

  // Initial page load
  await refresh();

})();
