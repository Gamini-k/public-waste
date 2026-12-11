BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('complaint-images', 'complaint-images', false, 10485760, ARRAY['image/jpeg','image/png','image/webp','image/heic','image/heif']::text[]),
  ('collection-before-images', 'collection-before-images', false, 10485760, ARRAY['image/jpeg','image/png','image/webp','image/heic','image/heif']::text[]),
  ('collection-after-images', 'collection-after-images', false, 10485760, ARRAY['image/jpeg','image/png','image/webp','image/heic','image/heif']::text[])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY phase14_complaint_images_read ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'complaint-images' AND pwm_private.can_read_evidence(name));
CREATE POLICY phase14_before_images_read ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'collection-before-images' AND pwm_private.can_read_evidence(name));
CREATE POLICY phase14_after_images_read ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'collection-after-images' AND pwm_private.can_read_evidence(name));

CREATE POLICY phase14_complaint_images_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'complaint-images' AND pwm_private.can_upload_citizen_evidence(name));
CREATE POLICY phase14_before_images_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'collection-before-images' AND pwm_private.can_upload_worker_evidence(name));
CREATE POLICY phase14_after_images_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'collection-after-images' AND pwm_private.can_upload_worker_evidence(name));

CREATE POLICY phase14_complaint_images_delete ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'complaint-images' AND pwm_private.can_read_evidence(name));
CREATE POLICY phase14_before_images_delete ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'collection-before-images' AND pwm_private.can_read_evidence(name));
CREATE POLICY phase14_after_images_delete ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'collection-after-images' AND pwm_private.can_read_evidence(name));

COMMIT;
