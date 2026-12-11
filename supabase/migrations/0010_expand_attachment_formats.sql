-- 0010_expand_attachment_formats.sql
-- Expands question-attachments and answer-attachments buckets to support all document,
-- archive, software, APK, and zipped folder uploads up to 50MB per attachment.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    UPDATE storage.buckets
    SET
      file_size_limit = 52428800,
      allowed_mime_types = NULL
    WHERE id IN ('question-attachments', 'answer-attachments');
  END IF;
END $$;
