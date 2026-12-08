-- Optional Development Seed Script (Run ONLY in local/staging development)
-- Categories, badges, and platform_settings are already seeded by 0008_seed_defaults.sql.
-- To seed sample questions locally after creating a test user in Supabase Auth:
-- 1) Replace the UUID below with your real auth.users id, OR run after registering your first user.

DO $$
DECLARE
  v_first_user UUID;
  v_cat_prog UUID;
  v_cat_sci UUID;
  v_q1 UUID;
BEGIN
  SELECT id INTO v_first_user FROM public.users ORDER BY created_at ASC LIMIT 1;
  IF v_first_user IS NULL THEN
    RAISE NOTICE 'No users found yet. Register an account first, then optionally run seed.sql.';
    RETURN;
  END IF;

  SELECT id INTO v_cat_prog FROM public.categories WHERE slug = 'programming';
  SELECT id INTO v_cat_sci FROM public.categories WHERE slug = 'science';

  INSERT INTO public.questions (author_id, category_id, title, slug, body)
  VALUES (
    v_first_user,
    v_cat_prog,
    'Best practices for preventing SQL injection and vote manipulation in Supabase PostgreSQL?',
    'best-practices-supabase-security-seed',
    'We are building a global Q&A platform using Supabase PostgreSQL. How should we ensure users cannot tamper with reputation scores or vote for their own answers?'
  )
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_q1;

  IF v_q1 IS NOT NULL THEN
    INSERT INTO public.polls (author_id, category_id, prompt)
    VALUES (v_first_user, v_cat_prog, 'Which GlobalQA category do you contribute to most?')
    ON CONFLICT DO NOTHING;
  END IF;
END $$;
