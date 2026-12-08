-- Migration 0007: Supabase Storage Buckets & Access Policies
-- Guarded cleanly so it executes on Supabase Storage and safely skips if storage schema is absent in isolated unit tests.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES
      ('avatars', 'avatars', TRUE, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
      ('question-attachments', 'question-attachments', TRUE, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'text/markdown']),
      ('answer-attachments', 'answer-attachments', TRUE, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'text/markdown']),
      ('expert-credentials', 'expert-credentials', FALSE, 10485760, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
    ON CONFLICT (id) DO UPDATE SET
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'objects') THEN
    DROP POLICY IF EXISTS storage_public_read_media ON storage.objects;
    CREATE POLICY storage_public_read_media ON storage.objects
      FOR SELECT USING (bucket_id IN ('avatars', 'question-attachments', 'answer-attachments'));

    DROP POLICY IF EXISTS storage_auth_upload_media ON storage.objects;
    CREATE POLICY storage_auth_upload_media ON storage.objects
      FOR INSERT WITH CHECK (
        auth.uid() IS NOT NULL
        AND bucket_id IN ('avatars', 'question-attachments', 'answer-attachments', 'expert-credentials')
        AND (storage.foldername(name))[1] = auth.uid()::text
      );

    DROP POLICY IF EXISTS storage_owner_delete_media ON storage.objects;
    CREATE POLICY storage_owner_delete_media ON storage.objects
      FOR DELETE USING (
        auth.uid() IS NOT NULL
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_staff()
        )
      );

    DROP POLICY IF EXISTS storage_credentials_owner_or_staff ON storage.objects;
    CREATE POLICY storage_credentials_owner_or_staff ON storage.objects
      FOR SELECT USING (
        bucket_id = 'expert-credentials'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_staff()
        )
      );
  END IF;
END $$;
