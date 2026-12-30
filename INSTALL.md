Optional, separate ToothScout nurse self-description page.
1. In Supabase SQL Editor, review and run 01_optional_identity.sql. This creates a private table with owner-only RLS.
2. In GitHub development branch, add identity.html and identity.js in the same directory as supabase-config.js and styles.css.
3. Deploy and test https://toothscout-testing.pages.dev/identity.html with a fictional nurse account.
4. To offer this page, link to identity.html from a nurse-only profile/settings area. Do not make it mandatory or count it toward onboarding progress.
5. Do not expose this table through practice-facing APIs, admin directory exports or matching logic. Review privacy notice and retention policy before real use.
6. This is a separate page, not embedded in the wizard; no existing wizard or account files need replacement.
