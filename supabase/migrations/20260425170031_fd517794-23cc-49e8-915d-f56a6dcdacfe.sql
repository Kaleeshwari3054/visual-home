-- Fix mutable search_path on set_updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- Restrict room-photos SELECT to owner only (public URLs still resolve via the storage CDN
-- because the bucket itself is public; this only stops directory listing of others' files).
DROP POLICY IF EXISTS "Room photos publicly readable" ON storage.objects;
CREATE POLICY "Users list own room photos" ON storage.objects FOR SELECT
  USING (bucket_id = 'room-photos' AND auth.uid()::text = (storage.foldername(name))[1]);