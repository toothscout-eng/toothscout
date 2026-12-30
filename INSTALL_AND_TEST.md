# ToothScout Control Centre integrated operations upgrade

## What this release does

Integrates **Directory**, **Live Operations**, **Calendar**, **System Health**, and an Overview shortcut panel into the EXISTING admin.html/admin.js dashboard. Existing Action Centre, two-stage nurse onboarding, compliance review and styling remain in place. No SQL migrations or new database tables. All new views are read-only.

- Directory searches loaded nurse/practice profiles by name, email, phone, postcode and GDC number, with clickable full profile and call link when phone exists.
- Full profile shows recorded experience, education, rates, travel preferences, weekly availability, evidence/reference counts and linked shifts.
- Live Operations shows a selected day's shift records, names where linked, times, stored statuses and job cards.
- Calendar displays stored shifts by month; select a shift for its job card.
- Job cards show stored practice/nurse, location, rate, booking ID and linked timesheet status when the corresponding foreign keys are present.
- System Health checks authenticated Supabase database access and links to official provider status pages. The header indicator refreshes every 60 seconds while the page is open.

## Important limitations

**NOT a fully operational real-time control tower.** No independent uptime monitoring, outage email/SMS alerts, provider API aggregation, actual check-in/check-out, attendance verification, automatic tomorrow-readiness tasks, live event push, automatic emails, bank vault, payments, or GDPR certification. No new sensitive data collection. Existing booking tables may not have `job_id`, `nurse_id`, or `booking_id` columns. If so, the console will show unlinked records rather than inventing a match. The existing admin.js loads at most 1,000 rows per table; directory and calendar are not exhaustive beyond that limit. Some data-load errors are reported by the existing banner; an empty view must not be assumed to prove no work exists.

## Exact installation, development only

1. In GitHub `toothscout-eng/toothscout`, switch to **development**. Download a ZIP backup of the current development branch. Keep the live `main` branch untouched.
2. In the ZIP supplied here, locate four files: `admin.html`, `admin.js`, `ops-enhancement.js`, `ops-enhancement.css`.
3. Replace **only** `admin.html` and `admin.js` on development with the supplied versions. Add **only** the two `ops-enhancement.*` files. Do not upload `operations.css` from any old prototype, and do not modify `account.js`, `nurse-portal.js` or Supabase SQL.
4. Commit directly to development with message `Integrate read-only ToothScout operations console`.
5. In Cloudflare Pages, confirm a successful deployment of `toothscout-testing` from development. Visit `https://toothscout-testing.pages.dev/admin.html` and hard refresh (Ctrl+F5).
6. Confirm existing dark sidebar, Overview, Action Centre and Dental Nurses still work. Alina must still be shown as onboarding in progress, not automatically approved.
7. Test Directory: type `Alina`; open her full profile; verify phone and profile fields against stored test records.
8. Test Live Operations: choose a date with a known dummy shift, open its job card and verify date, hours, practice and status against Supabase. If no shift exists, empty display is expected.
9. Test Calendar: choose the month of that dummy shift and click its job card.
10. Test System Health: verify the database query time and note that other services explicitly remain unchecked.
11. Sign in as a nurse in a separate browser profile and attempt direct access to admin.html and Supabase tables. Verify server-side RLS blocks access. The admin page uses `ts_compliance_is_admin()` but other tables/storage policies must also be tested.
12. If anything fails, restore **only** the backed-up `admin.html` and `admin.js` in development and remove `ops-enhancement.js` and `ops-enhancement.css`. Redeploy. No database rollback is required because this package has no SQL.

## Security and launch acceptance still required

Complete `GDPR_READINESS_CHECKLIST.md` from your existing project. In particular: UK GDPR lawful basis and DPIA for health/DBS data, private storage and cross-user RLS tests, independent penetration review, real GDC checks, administrator MFA, contracts, retention and deletion, secure bank collection, and validated timesheet/payments. Do not call this GDPR-approved or production-ready.

## Next engineering stage

To make attendance, tomorrow-readiness, reminders and independent health alerts genuine, design and test explicit booking/check-in/timesheet lifecycle tables, event audit, a scheduled Cloudflare Worker or Supabase Edge Function, a transactional email provider and an external uptime monitor (e.g. Better Stack or UptimeRobot). Configure credentials only in server-side secrets, never browser JS. Review employment business/payment obligations before live shifts.
