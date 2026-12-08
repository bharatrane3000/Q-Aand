-- Migration 0008: Default Categories, Badges & Configurable Platform Settings

-- 15 Core Global Categories
INSERT INTO public.categories (name, slug, description, icon, color, sort_order) VALUES
  ('Technology', 'technology', 'Hardware, cloud systems, consumer tech, gadgets, and emerging innovations.', 'Cpu', '#38bdf8', 1),
  ('Programming', 'programming', 'Software engineering, algorithms, web/mobile frameworks, debugging, and databases.', 'Code2', '#6366f1', 2),
  ('Gaming', 'gaming', 'PC & console gaming, game design, esports, optimization, and troubleshooting.', 'Gamepad2', '#a855f7', 3),
  ('Education', 'education', 'Study techniques, academic subjects, exams, scholarships, and lifelong learning.', 'GraduationCap', '#22c55e', 4),
  ('Science', 'science', 'Physics, chemistry, biology, astronomy, earth sciences, and research.', 'Atom', '#06b6d4', 5),
  ('Business', 'business', 'Entrepreneurship, management, strategy, marketing, and operations.', 'Briefcase', '#f97316', 6),
  ('Health', 'health', 'Wellness, nutrition, fitness, mental health, and medical information.', 'HeartPulse', '#ef4444', 7),
  ('Finance', 'finance', 'Personal finance, investing, taxes, budgeting, and global markets.', 'Landmark', '#10b981', 8),
  ('Engineering', 'engineering', 'Mechanical, civil, electrical, aerospace, and industrial engineering.', 'Wrench', '#eab308', 9),
  ('Art and Design', 'art-and-design', 'UI/UX, graphic design, illustration, photography, architecture, and creativity.', 'Palette', '#ec4899', 10),
  ('Environment', 'environment', 'Climate science, sustainability, renewable energy, conservation, and ecology.', 'Leaf', '#16a34a', 11),
  ('Law', 'law', 'Legal concepts, contracts, intellectual property, rights, and compliance.', 'Scale', '#64748b', 12),
  ('Career', 'career', 'Resumes, interviews, career transitions, leadership, and workplace growth.', 'TrendingUp', '#8b5cf6', 13),
  ('Sports', 'sports', 'Athletics, training, coaching, rules, sports analytics, and global competitions.', 'Trophy', '#f59e0b', 14),
  ('General Questions', 'general-questions', 'Everyday curiosity, culture, travel, productivity, and open-world topics.', 'Globe', '#94a3b8', 15)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  color = EXCLUDED.color,
  sort_order = EXCLUDED.sort_order;

-- Default Badges
INSERT INTO public.badges (slug, name, description, icon, color, tier, criteria_type, criteria_threshold) VALUES
  ('first-answer', 'First Light', 'Submitted your very first helpful answer to the community.', 'Sparkles', '#38bdf8', 'bronze', 'answers_count', 1),
  ('problem-solver', 'Problem Solver', 'Earned your first Best Answer selection from a question author.', 'CheckCircle2', '#22c55e', 'bronze', 'best_answers_count', 1),
  ('prolific-contributor', 'Prolific Contributor', 'Submitted 25 answers helping people around the world.', 'MessageSquarePlus', '#818cf8', 'silver', 'answers_count', 25),
  ('silver-helper', 'Silver Helper', 'Reached 500 reputation points through genuine contributions.', 'Shield', '#cbd5e1', 'silver', 'reputation_points', 500),
  ('gold-helper', 'Gold Helper', 'Reached 1,500 reputation points and earned Gold status.', 'Award', '#fbbf24', 'gold', 'reputation_points', 1500),
  ('diamond-helper', 'Diamond Helper', 'Reached 5,000 reputation points as a pillar of knowledge.', 'Gem', '#38bdf8', 'diamond', 'reputation_points', 5000),
  ('legend-helper', 'Legend Helper', 'Reached 10,000+ reputation points among the global elite.', 'Crown', '#f43f5e', 'legend', 'reputation_points', 10000),
  ('verified-expert-badge', 'Verified Expert', 'Credentials independently reviewed and verified by platform moderators.', 'BadgeCheck', '#10b981', 'special', 'manual', 0),
  ('community-pillar', 'Community Pillar', 'Recognized by administrators for extraordinary stewardship.', 'HeartHandshake', '#ec4899', 'special', 'manual', 0)
ON CONFLICT (slug) DO NOTHING;

-- Default Platform Settings (configurable from Admin Dashboard)
INSERT INTO public.platform_settings (key, value, description) VALUES
  (
    'reputation_points',
    '{
      "answer_submitted": 2,
      "upvote_received": 10,
      "best_answer_selected": 50,
      "helpful_comment": 3,
      "verified_helpful_bonus": 15,
      "penalty_spam": -50,
      "penalty_fake_votes": -100,
      "penalty_self_vote": -25,
      "penalty_vote_manipulation": -150,
      "penalty_duplicate_abuse": -30,
      "penalty_malicious": -500
    }'::jsonb,
    'Configurable reputation point awards and moderation penalties.'
  ),
  (
    'rate_limits',
    '{
      "questions_per_hour": 10,
      "answers_per_hour": 30,
      "comments_per_hour": 60,
      "messages_per_minute": 20
    }'::jsonb,
    'Fair-use anti-spam limits enforced on the server.'
  ),
  (
    'ai_features',
    '{
      "enabled": true,
      "improve_question": true,
      "suggest_tags": true,
      "duplicate_detection": true,
      "summarize_discussion": true,
      "translation_assist": true
    }'::jsonb,
    'Optional AI assistance module toggles. AI output is always labeled and never shown as verified human expertise.'
  ),
  (
    'platform_info',
    '{
      "name": "GlobalQA",
      "tagline": "One World. Unlimited Questions. Unlimited Answers.",
      "maintenance_mode": false,
      "require_email_verification": true
    }'::jsonb,
    'Global platform identity and operational flags.'
  )
ON CONFLICT (key) DO NOTHING;

-- Optional Realtime publication setup for Supabase
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
    EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.answers;
    EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.questions;
    EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;
