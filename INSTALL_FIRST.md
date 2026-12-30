# ToothScout guided onboarding: development pilot

## What it does
- Responsive five-stage animated wizard with progress from sections saved to Supabase.
- Nurse-authenticated draft persistence and controlled submission via existing `ts_onboarding_submit` RPC.
- No nurse-selected rate fields. Professional and availability details collected in draft.
- Links to your existing secure evidence, compliance and reference forms. Does NOT upload documents or verify them.
- No National Insurance number or bank details collected here. Collect these only in an appropriately secured payment setup after employment/tax model is decided.

## Important integration limitations
This is a **development pilot**, not a completed replacement for all onboarding. Wizard draft answers live in `ts_onboarding_wizard_drafts`; they are **not automatically copied** into `ts_profiles`, `ts_nurse_preferences` or other existing professional tables. Consequently the current administrator directory and existing approval guard will not treat these draft fields as completed. Do not onboard a real nurse to placement solely from this wizard until mappings, RLS and final verification are tested. The percentage means **five steps saved**, not professional clearance. Submission currently checks step completion, not that uploaded documents or references were independently verified. Final approval remains controlled by existing guarded RPCs.

## Install in this order
1. Back up GitHub `development` and the Supabase database. Do not change `main`.
2. Review and run `01_wizard_drafts.sql` on the development Supabase project. It depends on `ts_profiles`, `ts_nurse_onboarding` and `ts_onboarding_get_or_create` from the previous migration.
3. Add `wizard.html`, `wizard.css`, `wizard.js` to GitHub `development`. Keep `supabase-config.js` unchanged.
4. After Cloudflare deploys, log in with a **fictional nurse test account**, then visit `/wizard.html` directly.
5. Fill stage 1, save, refresh: 20% should remain saved. Continue through stages; stage 4 links to existing secure evidence/reference forms.
6. Test submission only with a fictional account; confirm `ts_nurse_onboarding.state='submitted'` and review history.
7. Check second nurse cannot see first nurse's draft, and administrator cannot modify it directly.
8. **Do not change `account.js` redirect to `wizard.html` yet.** Do that only after the existing field mappings, compliance gate and secure document workflow are integrated and verified.

## Rollback
Remove the three new website files from development. Keep the SQL table and its data until you have a deliberate retention/deletion plan.

## Autosave edition
- This package replaces the earlier pilot. It saves form edits approximately 2 seconds after the last change, and displays **All changes saved** only after the Supabase RPC succeeds.
- The exact active stage is stored in the draft JSON as `_current_step`. On return, the wizard resumes that stage; completed-stage percentage is separate.
- **Save & continue** waits for the queued autosave and explicitly saves completed-stage progress before navigating.
- A browser leave warning appears if a change has not yet been confirmed saved. Browser closure/network loss can still lose the last unsaved edits; do not promise zero data loss.
- Test with a fictional nurse: type, wait for saved, refresh, sign out and sign in, use another browser, turn network off and confirm error. Test stage completion and final submission separately.
- This remains a development pilot: drafts do not populate the legacy nurse profile/compliance tables. Do not route real nurses here or collect sensitive documents, NI or banking details until the integration and RLS have been reviewed.
