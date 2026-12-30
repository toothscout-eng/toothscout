# ToothScout GDPR and security go-live gate
This is a working checklist, NOT a certification or a statement that compliance is achieved.

## Governance
- [ ] Identify the actual legal entity and named data controller, contact address, and ICO registration/fee position.
- [ ] Confirm ToothScout employment agency vs employment business model; review Conduct Regulations, worker terms, KID, pay and tax treatment with UK adviser.
- [ ] Map each processing activity: purpose, categories, recipients, retention, lawful basis under UK GDPR Article 6; separately document Article 9 condition for health data and Article 10/DPA 2018 condition for criminal-offence data.
- [ ] Complete DPIA screening and DPIA before collecting health/DBS information or using AI screening, document risks, mitigations, residual risk and approval.
- [ ] Publish truthful privacy notices for nurses, referees and practices; establish contact channel for subject access, correction, objection and deletion requests.
- [ ] Review processor agreements and international transfers for Supabase, Cloudflare, email and any payment provider; check actual hosting regions and subprocessors.
- [ ] Set record retention/deletion schedules by category; implement actual deletion and backup-retention controls.

## Security acceptance tests (record evidence of each)
- [ ] MFA on administrator and provider consoles, least-privilege admin access, offboarding procedure.
- [ ] Check every public table, RPC and Storage bucket RLS using anonymous, nurse A, nurse B and admin sessions; confirm no cross-account read/write.
- [ ] Confirm evidence bucket private; test signed URLs expire and cannot be created by unauthorised users.
- [ ] Test document MIME validation and malware scanning/quarantine before real uploads; limit size, deny executables and block public URL access.
- [ ] Verify audit records for approval, rejection, evidence access, bank detail access and payment status changes.
- [ ] Document backup/recovery drills, breach response, logging/monitoring, incident notification responsibilities.
- [ ] Commission independent penetration testing/security review before live collection of sensitive records.

## Nurse and payment workflow acceptance
- [ ] Two professional references collected with transparency to referees, contacted and independently verified.
- [ ] GDC registration checked against official GDC register and documented; indemnity and required evidence reviewed.
- [ ] DBS/right-to-work/occupational health handling designed with minimal collection and appropriate legal conditions; do not indiscriminately retain full certificates.
- [ ] Approved timesheets validated against bookings and agreed rates; payment due dates based on signed terms; manual bank transfer confirmation reconciled to actual bank records.
- [ ] Use a dedicated secure bank-detail collection service or controlled encrypted vault with MFA, limited access and access logs. Do not place full account numbers in standard profiles, email, GitHub or spreadsheets shared widely.
- [ ] Automated reminders run from scheduler, send through verified email service, handle retries and failures, and are tested with expiring dummy evidence.
- [ ] End-to-end tests: registration -> email verification -> profile -> two references -> evidence -> admin verification -> approval -> booking -> timesheet -> manual payout -> receipt.

## Sources for legal review
ICO recruitment guidance: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/employment/recruitment-and-selection/
ICO DPIA guidance: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/data-protection-impact-assessments-dpias/
GOV.UK KID: https://www.gov.uk/government/publications/providing-a-key-information-document-for-agency-workers-guidance-for-employment-businesses
Supabase Storage RLS: https://supabase.com/docs/guides/storage/security/access-control
