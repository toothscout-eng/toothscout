-- ToothScout admin evidence integration. Review on development database first.
-- Requires existing ts_profiles, ts_nurse_evidence, storage bucket ts-nurse-evidence.
-- Does not make the bucket public or grant access to ordinary nurses.
CREATE OR REPLACE FUNCTION public.ts_evidence_is_approved_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (SELECT 1 FROM public.ts_profiles p WHERE p.id=auth.uid() AND p.role::text='admin' AND p.review::text='approved');
$$;
REVOKE ALL ON FUNCTION public.ts_evidence_is_approved_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ts_evidence_is_approved_admin() TO authenticated;

ALTER TABLE public.ts_nurse_evidence ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ts_evidence_admin_read ON public.ts_nurse_evidence;
CREATE POLICY ts_evidence_admin_read ON public.ts_nurse_evidence FOR SELECT TO authenticated
USING (public.ts_evidence_is_approved_admin());

-- Storage SELECT permits secure signed URL creation; INSERT permits admin upload.
-- Existing nurse storage policies remain intact.
DROP POLICY IF EXISTS ts_admin_evidence_storage_read ON storage.objects;
CREATE POLICY ts_admin_evidence_storage_read ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='ts-nurse-evidence' AND public.ts_evidence_is_approved_admin());
DROP POLICY IF EXISTS ts_admin_evidence_storage_insert ON storage.objects;
CREATE POLICY ts_admin_evidence_storage_insert ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id='ts-nurse-evidence' AND public.ts_evidence_is_approved_admin());

CREATE OR REPLACE FUNCTION public.ts_admin_evidence_review(p_evidence uuid,p_status text,p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NOT public.ts_evidence_is_approved_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 IF p_status NOT IN ('verified','rejected') THEN RAISE EXCEPTION 'Invalid review status'; END IF;
 IF p_status='rejected' AND length(trim(coalesce(p_note,'')))<5 THEN RAISE EXCEPTION 'Explain why resubmission is required'; END IF;
 UPDATE public.ts_nurse_evidence SET status=p_status,review_note=nullif(trim(p_note),''),reviewed_by=auth.uid(),reviewed_at=now()
 WHERE id=p_evidence;
 IF NOT FOUND THEN RAISE EXCEPTION 'Evidence not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.ts_admin_evidence_review(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ts_admin_evidence_review(uuid,text,text) TO authenticated;

-- Internal administrator provenance, not exposed through nurse-facing review_note.
CREATE TABLE IF NOT EXISTS public.ts_admin_evidence_upload_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 nurse_id uuid NOT NULL,
 object_path text NOT NULL,
 uploaded_by uuid NOT NULL,
 source_note text NOT NULL,
 uploaded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ts_admin_evidence_upload_audit ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.ts_admin_evidence_add(p_nurse uuid,p_kind text,p_path text,p_filename text,p_expiry date,p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NOT public.ts_evidence_is_approved_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.ts_profiles WHERE id=p_nurse AND role::text='nurse') THEN RAISE EXCEPTION 'Nurse not found'; END IF;
 IF p_kind NOT IN ('gdc','identity','proof_of_address','rtw','dbs','indemnity','hepb','bls','safeguarding','qualification','cv') THEN RAISE EXCEPTION 'Invalid document category'; END IF;
 IF p_path NOT LIKE p_nurse::text || '/admin-%' OR position('..' in p_path)>0 THEN RAISE EXCEPTION 'Invalid storage path'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='ts-nurse-evidence' AND name=p_path) THEN RAISE EXCEPTION 'Uploaded object not found'; END IF;
 IF length(trim(coalesce(p_note,'')))<5 THEN RAISE EXCEPTION 'Internal source note required'; END IF;
 INSERT INTO public.ts_nurse_evidence(nurse_id,kind,object_path,original_name,issued_on,expires_on,status,review_note)
 VALUES(p_nurse,p_kind,p_path,p_filename,null,p_expiry,'pending',null);
 INSERT INTO public.ts_admin_evidence_upload_audit(nurse_id,object_path,uploaded_by,source_note)
 VALUES(p_nurse,p_path,auth.uid(),trim(p_note));
END $$;
REVOKE ALL ON FUNCTION public.ts_admin_evidence_add(uuid,text,text,text,date,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ts_admin_evidence_add(uuid,text,text,text,date,text) TO authenticated;
