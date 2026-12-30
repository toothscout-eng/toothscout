import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

import {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
} from './supabase-config.js';

const $ = id => document.getElementById(id);

const hide = (id, on) => {
  const element = $(id);
  if (element) element.classList.toggle('ts-hide', !on);
};

const msg = (text, error = false) => {
  const element = $('message');
  if (!element) return;

  element.textContent = text;
  element.classList.toggle('ts-error', error);
};

const safe = value =>
  String(value ?? '').replace(
    /[&<>"']/g,
    character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[character])
  );

// ============================================================
// SUPABASE CONFIGURATION
// ============================================================

if (
  !SUPABASE_URL ||
  !SUPABASE_URL.startsWith('https://') ||
  !SUPABASE_PUBLISHABLE_KEY ||
  SUPABASE_PUBLISHABLE_KEY.startsWith('REPLACE_')
) {
  msg(
    'Supabase configuration is missing. Please contact ToothScout support.',
    true
  );

  throw new Error('Supabase configuration missing');
}

// ============================================================
// INITIALISE SUPABASE
// ============================================================

const db = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

let user = null;
let profile = null;
let recovering = false;

// ============================================================
// DATABASE FUNCTION HELPER
// ============================================================

const rpc = async (name, args) => {
  const { data, error } = await db.rpc(name, args);

  if (error) throw error;

  return data;
};

// ============================================================
// RETRIEVE OR CREATE ACCOUNT PROFILE
// ============================================================

async function ensureProfile() {

  let { data, error } = await db
    .from('ts_profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) throw error;

  if (!data) {

    const metadata = user.user_metadata || {};

    if (!['nurse', 'practice'].includes(metadata.ts_role)) {
      throw new Error(
        'No account profile found. Please contact ToothScout support.'
      );
    }

    await rpc('ts_signup_profile', {
      p_role: metadata.ts_role,
      p_name: metadata.ts_name,
      p_org: metadata.ts_org || null,
      p_phone: metadata.ts_phone || null,
      p_postcode: metadata.ts_postcode || null
    });

    const result = await db
      .from('ts_profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (result.error) throw result.error;

    data = result.data;
  }

  profile = data;
}

// ============================================================
// ACCOUNT REFRESH AND AUTOMATIC ROUTING
// ============================================================

async function refresh() {

  if (recovering) return;

  try {

    const {
      data: { session },
      error
    } = await db.auth.getSession();

    if (error) throw error;

    user = session?.user ?? null;

    hide('auth-area', !user);
    hide('dashboard', !!user);
    hide('reset-area', false);

    if (!user) {
      msg('Register or sign in to continue.');
      return;
    }

    await ensureProfile();

    // ========================================================
    // ADMINISTRATOR ROUTING
    // ========================================================

    if (
      profile.role === 'admin' &&
      profile.review === 'approved'
    ) {
      window.location.replace('admin.html');
      return;
    }

    // ========================================================
    // NURSE ROUTING
    // ========================================================

    // Approved nurses enter their existing nurse portal.
    //
    // Nurses awaiting approval automatically enter
    // the new ToothScout onboarding application.
    //
    // No separate login is required.
    //
    // The existing Supabase authentication session
    // remains available across pages.

// ========================================================
// NURSE ROUTING - TOOTHSCOUT INTERACTIVE ONBOARDING
// ========================================================

if (profile.role === 'nurse') {

  // Approved nurses access their existing nurse portal.

  if (profile.review === 'approved') {

    window.location.replace(
      'nurse-portal.html'
    );

  } else {

    // New, pending and unapproved nurses access
    // the original interactive onboarding wizard.

    window.location.replace(
      'wizard.html'
    );

  }

  return;
}

    // ========================================================
    // DENTAL PRACTICE
    // ========================================================

    $('welcome').textContent =
      'Hello, ' + (profile.full_name || 'ToothScout member');

    $('badge').textContent =
      profile.role + ' • ' + profile.review;

    if (profile.review === 'approved') {

      msg('Your account is approved.');

    } else {

      msg(
        'Your account is awaiting ToothScout review. You can sign in, but cannot publish shifts until approved.'
      );

    }

    await renderWork();

  } catch (error) {

    msg(error.message, true);

  }
}

// ============================================================
// HTML HELPERS
// ============================================================

const button = (text, action, id) =>
  `<button type="button" class="btn"
    data-action="${action}"
    data-id="${safe(id)}">${safe(text)}</button>`;

const card = body =>
  `<article class="ts-card">${body}</article>`;

// ============================================================
// EXISTING ACCOUNT OPERATIONS
// ============================================================

async function renderWork() {

  let html = '';

  // ========================================================
  // PRACTICE OPERATIONS
  // ========================================================

  if (profile.role === 'practice') {

    html = '<h3>Post a shift</h3>';

    if (profile.review === 'approved') {

      html += `
        <form id="job" class="ts-card">

          <div class="ts-grid">

            <label>
              Shift title
              <input name="title" required minlength="3">
            </label>

            <label>
              Location
              <input name="location" required>
            </label>

            <label>
              Date
              <input name="date" type="date" required>
            </label>

            <label>
              Start
              <input name="start" type="time" required>
            </label>

            <label>
              Finish
              <input name="end" type="time" required>
            </label>

            <label>
              Hourly rate (£)
              <input
                name="rate"
                type="number"
                step="0.01"
                min="1"
                max="999"
                required
              >
            </label>

          </div>

          <label>
            Skills, systems and requirements
            <textarea name="requirements"></textarea>
          </label>

          <button class="btn" type="submit">
            Submit for ToothScout approval
          </button>

        </form>
      `;
    }

    const { data: jobs, error } = await db
      .from('ts_jobs')
      .select('*')
      .eq('practice_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    html += '<h3>My shifts</h3>';

    if (!jobs.length) {
      html += '<p>No shifts yet.</p>';
    }

    for (const job of jobs) {

      const { data: applications, error: appError } =
        await db
          .from('ts_applications')
          .select('*')
          .eq('job_id', job.id);

      if (appError) throw appError;

      html += card(
        `<b>${safe(job.title)}</b>
        • ${safe(job.shift_date)}
        • ${safe(job.location)}
        <span class="ts-pill">${safe(job.status)}</span>` +

        applications.map(application => `
          <p>
            Candidate reference
            ${safe(application.nurse_id.slice(0, 8))}
            • ${safe(application.status)}

            ${
              application.status === 'proposed'
                ? button(
                    'Select this candidate',
                    'select',
                    application.id
                  )
                : ''
            }
          </p>
        `).join('')
      );
    }
  }

  // ========================================================
  // NURSE OPERATIONS
  // ========================================================

  else if (profile.role === 'nurse') {

    const { data: jobs, error } = await db
      .from('ts_jobs')
      .select('*')
      .eq('status', 'published')
      .gte(
        'shift_date',
        new Date().toISOString().slice(0, 10)
      )
      .order('shift_date');

    if (error) throw error;

    const { data: applications, error: appError } =
      await db
        .from('ts_applications')
        .select('*')
        .eq('nurse_id', user.id);

    if (appError) throw appError;

    const applied = new Map(
      applications.map(application => [
        application.job_id,
        application.status
      ])
    );

    html = '<h3>Available shifts</h3>';

    if (!jobs.length) {
      html += '<p>No published shifts at present.</p>';
    }

    for (const job of jobs) {

      html += card(`
        <b>${safe(job.title)}</b>

        <p>
          ${safe(job.shift_date)}
          • ${safe(job.starts)}–${safe(job.ends)}
          • ${safe(job.location)}
          • £${safe(job.rate)}/hour
        </p>

        <p>${safe(job.requirements)}</p>

        ${
          applied.has(job.id)
            ? `<span class="ts-pill">
                ${safe(applied.get(job.id))}
              </span>`
            : profile.review === 'approved'
              ? button('Express interest', 'apply', job.id)
              : '<span class="ts-muted">Approval required</span>'
        }
      `);
    }
  }

  // ========================================================
  // ADMINISTRATOR OPERATIONS
  // ========================================================

  else if (profile.role === 'admin') {

    const [profiles, jobs, applications] =
      await Promise.all([

        db.from('ts_profiles')
          .select('*')
          .order('created_at', { ascending: false }),

        db.from('ts_jobs')
          .select('*')
          .order('created_at', { ascending: false }),

        db.from('ts_applications')
          .select('*')
          .order('created_at', { ascending: false })

      ]);

    for (const result of [profiles, jobs, applications]) {
      if (result.error) throw result.error;
    }

    html = '<h3>Account approvals</h3>';

    html += profiles.data
      .filter(p => p.role !== 'admin')
      .map(p => card(`
        <b>${safe(p.full_name)}</b>
        • ${safe(p.organisation || p.role)}
        • ${safe(p.review)}

        ${
          p.review === 'pending'
            ? button('Approve', 'approve', p.id) +
              button('Reject', 'reject', p.id)
            : ''
        }
      `))
      .join('');

    html += '<h3>Jobs</h3>';

    html += jobs.data.map(job => card(`
      <b>${safe(job.title)}</b>
      • ${safe(job.shift_date)}
      • ${safe(job.status)}

      ${
        job.status === 'pending'
          ? button('Publish', 'publish', job.id)
          : ''
      }

      ${
        job.status === 'published' &&
        applications.data.some(
          a => a.job_id === job.id &&
               a.status === 'selected'
        )
          ? button('Confirm booking', 'confirm', job.id)
          : ''
      }
    `)).join('');

    html += '<h3>Expressions of interest</h3>';

    html += applications.data.map(a => card(`
      Job ${safe(a.job_id.slice(0, 8))}
      • Nurse ${safe(a.nurse_id.slice(0, 8))}
      • ${safe(a.status)}

      ${
        a.status === 'interested'
          ? button(
              'Propose to practice',
              'propose',
              a.id
            )
          : ''
      }
    `)).join('');
  }

  $('work').innerHTML = html;
}

// ============================================================
// FORM SUBMISSION HELPER
// ============================================================

const submit = async (form, handler) => {

  const button = form.querySelector(
    'button[type=submit],button:not([type])'
  );

  if (button) button.disabled = true;

  try {

    await handler(new FormData(form));

  } catch (error) {

    msg(error.message, true);

  } finally {

    if (button) button.disabled = false;

  }
};

// ============================================================
// REGISTRATION
// ============================================================

$('register').addEventListener('submit', event => {

  event.preventDefault();

  submit(event.currentTarget, async form => {

    const { error } = await db.auth.signUp({

      email: form.get('email'),
      password: form.get('password'),

      options: {

        emailRedirectTo:
          new URL('account.html', location.href).href,

        data: {
          ts_role: form.get('role'),
          ts_name: form.get('name'),
          ts_org: form.get('org'),
          ts_phone: form.get('phone'),
          ts_postcode: form.get('postcode')
        }
      }
    });

    if (error) throw error;

    msg(
      'Check your email for the confirmation link. After confirmation, sign in to begin onboarding.'
    );
  });
});

// ============================================================
// LOGIN
// ============================================================

$('login').addEventListener('submit', event => {

  event.preventDefault();

  submit(event.currentTarget, async form => {

    const { error } =
      await db.auth.signInWithPassword({

        email: form.get('email'),
        password: form.get('password')
      });

    if (error) throw error;

    await refresh();
  });
});

// ============================================================
// FORGOTTEN PASSWORD
// ============================================================

$('forgot').addEventListener('click', async () => {

  const email =
    $('login').elements.email.value;

  if (!email) {

    msg('Enter your email in the login form first.', true);
    return;

  }

  const { error } =
    await db.auth.resetPasswordForEmail(
      email,
      {
        redirectTo:
          new URL('account.html', location.href).href
      }
    );

  msg(
    error
      ? error.message
      : 'If the email is registered, a reset link will be sent.',
    !!error
  );
});

// ============================================================
// RESET PASSWORD
// ============================================================

$('reset').addEventListener('submit', event => {

  event.preventDefault();

  submit(event.currentTarget, async form => {

    const { error } =
      await db.auth.updateUser({
        password: form.get('password')
      });

    if (error) throw error;

    recovering = false;

    msg('Password updated.');

    hide('reset-area', false);

    await refresh();
  });
});

// ============================================================
// SIGN OUT
// ============================================================

$('logout').addEventListener('click', async () => {

  await db.auth.signOut();

  await refresh();
});

// ============================================================
// PRACTICE SHIFT SUBMISSION
// ============================================================

$('work').addEventListener('submit', event => {

  if (event.target.id !== 'job') return;

  event.preventDefault();

  submit(event.target, async form => {

    await rpc('ts_post_job', {

      p_title: form.get('title'),
      p_location: form.get('location'),
      p_date: form.get('date'),
      p_start: form.get('start'),
      p_end: form.get('end'),
      p_rate: Number(form.get('rate')),
      p_requirements: form.get('requirements')
    });

    msg('Shift submitted for ToothScout review.');

    await renderWork();
  });
});

// ============================================================
// OPERATIONAL ACTIONS
// ============================================================

$('work').addEventListener('click', async event => {

  const button = event.target.closest(
    'button[data-action]'
  );

  if (!button) return;

  button.disabled = true;

  try {

    const id = button.dataset.id;

    const calls = {

      apply: [
        'ts_apply',
        { p_job: id }
      ],

      select: [
        'ts_practice_select',
        { p_application: id }
      ],

      approve: [
        'ts_admin_review',
        {
          p_user: id,
          p_review: 'approved'
        }
      ],

      reject: [
        'ts_admin_review',
        {
          p_user: id,
          p_review: 'rejected'
        }
      ],

      publish: [
        'ts_admin_publish',
        { p_job: id }
      ],

      propose: [
        'ts_admin_propose',
        { p_application: id }
      ],

      confirm: [
        'ts_admin_confirm',
        { p_job: id }
      ]
    };

    const [functionName, args] =
      calls[button.dataset.action];

    await rpc(functionName, args);

    msg(
      'Action recorded. ToothScout remains responsible for final booking confirmation.'
    );

    await renderWork();

  } catch (error) {

    msg(error.message, true);

  } finally {

    button.disabled = false;
  }
});

// ============================================================
// PASSWORD RECOVERY EVENT
// ============================================================

db.auth.onAuthStateChange(event => {

  if (event === 'PASSWORD_RECOVERY') {

    recovering = true;

    hide('auth-area', false);
    hide('dashboard', false);
    hide('reset-area', true);

    msg('Enter your new password.');
  }
});

// ============================================================
// INITIALISE
// ============================================================

await refresh();
