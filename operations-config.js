// Fill these ONLY after checking your actual Supabase schema and existing admin auth code.
// The anon/publishable key is intended for browsers. NEVER paste a service_role or secret key here.
window.TS_OPS_CONFIG = {
  supabaseUrl: 'https://wmgqutgmejcqxlhwqxee.supabase.co',
  publishableKey: 'sb_publishable_ATusEJbCG7jshcx5gZOkwQ_nwncxktZ',
  profilesTable: 'ts_profiles',
  jobsTable: 'ts_jobs',
  // Adjust to actual column names after inspecting your existing schema.
  profileFields: ['id','full_name','role','phone','postcode','gdc_number','review'],
  jobFields: ['id','date','start_time','end_time','status','practice_id','nurse_id'],
  jobDateColumn: 'date'
};
