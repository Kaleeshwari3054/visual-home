-- Profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Profiles viewable by owner" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Projects
CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Untitled Project',
  thumbnail_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own projects" ON public.projects FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own projects" ON public.projects FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own projects" ON public.projects FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own projects" ON public.projects FOR DELETE USING (auth.uid() = user_id);
CREATE INDEX idx_projects_user ON public.projects(user_id, updated_at DESC);

-- Rooms
CREATE TABLE public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE UNIQUE,
  room_photo_url TEXT,
  width_ft NUMERIC NOT NULL DEFAULT 14,
  length_ft NUMERIC NOT NULL DEFAULT 12,
  orientation TEXT NOT NULL DEFAULT 'landscape',
  wall_color TEXT NOT NULL DEFAULT '#f5f1e8',
  flooring TEXT NOT NULL DEFAULT 'hardwood',
  lighting NUMERIC NOT NULL DEFAULT 0.7,
  scale NUMERIC NOT NULL DEFAULT 24,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own rooms" ON public.rooms FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Users insert own rooms" ON public.rooms FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Users update own rooms" ON public.rooms FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Users delete own rooms" ON public.rooms FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));

-- Furniture catalog (public read)
CREATE TABLE public.furniture_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  icon TEXT NOT NULL,
  default_width NUMERIC NOT NULL DEFAULT 60,
  default_height NUMERIC NOT NULL DEFAULT 60,
  default_color TEXT NOT NULL DEFAULT '#7c6cf3',
  color_variants JSONB NOT NULL DEFAULT '["#7c6cf3","#e85a3c","#10b981","#9ca3af","#d97706","#1f2937"]'::jsonb,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.furniture_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Catalog readable by everyone" ON public.furniture_catalog FOR SELECT USING (true);

-- Fetched products (per project)
CREATE TABLE public.fetched_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  product_name TEXT,
  image_url TEXT,
  price TEXT,
  brand TEXT,
  dimensions TEXT,
  source_site TEXT,
  raw_metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fetched_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own fetched" ON public.fetched_products FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Users insert own fetched" ON public.fetched_products FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Users delete own fetched" ON public.fetched_products FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE INDEX idx_fetched_project ON public.fetched_products(project_id, created_at DESC);

-- Placed items
CREATE TABLE public.placed_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  catalog_item_id UUID REFERENCES public.furniture_catalog(id) ON DELETE SET NULL,
  fetched_product_id UUID REFERENCES public.fetched_products(id) ON DELETE SET NULL,
  label TEXT,
  icon TEXT,
  x NUMERIC NOT NULL DEFAULT 100,
  y NUMERIC NOT NULL DEFAULT 100,
  width NUMERIC NOT NULL DEFAULT 80,
  height NUMERIC NOT NULL DEFAULT 80,
  rotation NUMERIC NOT NULL DEFAULT 0,
  color TEXT NOT NULL DEFAULT '#7c6cf3',
  z_index INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.placed_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own placed" ON public.placed_items FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Users insert own placed" ON public.placed_items FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Users update own placed" ON public.placed_items FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Users delete own placed" ON public.placed_items FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE INDEX idx_placed_project ON public.placed_items(project_id);

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER trg_projects_updated BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_rooms_updated BEFORE UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_placed_updated BEFORE UPDATE ON public.placed_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)));
  RETURN NEW;
END $$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Storage bucket for room photos
INSERT INTO storage.buckets (id, name, public) VALUES ('room-photos', 'room-photos', true);

CREATE POLICY "Room photos publicly readable" ON storage.objects FOR SELECT USING (bucket_id = 'room-photos');
CREATE POLICY "Users upload own room photos" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'room-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users update own room photos" ON storage.objects FOR UPDATE
  USING (bucket_id = 'room-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users delete own room photos" ON storage.objects FOR DELETE
  USING (bucket_id = 'room-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Seed catalog
INSERT INTO public.furniture_catalog (name, category, icon, default_width, default_height, default_color, sort_order) VALUES
  ('Sofa', 'sofa', '🛋️', 140, 60, '#7c6cf3', 1),
  ('Chair', 'chair', '🪑', 60, 60, '#d97706', 2),
  ('Coffee Table', 'coffee_table', '🪞', 90, 50, '#92400e', 3),
  ('Plant', 'plant', '🪴', 50, 50, '#10b981', 4),
  ('Floor Lamp', 'floor_lamp', '💡', 40, 40, '#fbbf24', 5),
  ('Bed', 'bed', '🛏️', 140, 100, '#a16207', 6),
  ('TV Unit', 'tv_unit', '📺', 120, 40, '#1f2937', 7),
  ('Curtains', 'curtains', '🪟', 100, 30, '#fb923c', 8),
  ('Wall Art', 'wall_art', '🖼️', 60, 50, '#7c6cf3', 9),
  ('Bookshelf', 'bookshelf', '📚', 80, 110, '#92400e', 10);