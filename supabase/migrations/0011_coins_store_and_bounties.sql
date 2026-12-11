-- Migration 0011: Dual-Wallet Helper Coins, Reward Store, ID Card Skins, Custom Titles & Question Bounties

-- 1. Extend profiles with spendable coin wallet & equippable store cosmetics
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS coin_balance INTEGER NOT NULL DEFAULT 0 CHECK (coin_balance >= 0),
  ADD COLUMN IF NOT EXISTS equipped_card_skin TEXT,
  ADD COLUMN IF NOT EXISTS equipped_title TEXT NOT NULL DEFAULT '' CHECK (char_length(equipped_title) <= 60),
  ADD COLUMN IF NOT EXISTS profile_banner_theme TEXT NOT NULL DEFAULT 'default' CHECK (char_length(profile_banner_theme) <= 60);

-- 2. Extend questions with Helper Coin Bounty support
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS bounty_coins INTEGER NOT NULL DEFAULT 0 CHECK (bounty_coins >= 0),
  ADD COLUMN IF NOT EXISTS bounty_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS bounty_awarded_answer_id UUID REFERENCES public.answers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS bounty_awarded_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_questions_bounty_active
  ON public.questions (bounty_coins DESC, created_at DESC)
  WHERE bounty_coins > 0 AND status <> 'removed';

-- Backfill coins 1:1 for existing contributors who already earned reputation prior to 0011
UPDATE public.profiles
SET coin_balance = reputation_points
WHERE coin_balance = 0 AND reputation_points > 0;

-- 3. Store Catalog, Coin Ledger, Inventory & Redemption Queue Tables
CREATE TABLE IF NOT EXISTS public.store_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('card_skin', 'profile_title', 'banner_theme', 'certificate', 'coupon', 'merch', 'voucher')),
  price_coins INTEGER NOT NULL CHECK (price_coins >= 10),
  min_rank public.rank_level NOT NULL DEFAULT 'Bronze Helper',
  requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
  stock_remaining INTEGER CHECK (stock_remaining IS NULL OR stock_remaining >= 0),
  icon TEXT NOT NULL DEFAULT 'Sparkles',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.coin_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN (
    'earned_reputation',
    'upvote_revoked',
    'penalty_deduction',
    'spend_store',
    'bounty_lock',
    'bounty_reward',
    'bounty_refund',
    'admin_grant'
  )),
  coins_delta INTEGER NOT NULL CHECK (coins_delta <> 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  source_type TEXT NOT NULL DEFAULT 'system',
  source_id UUID,
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coin_transactions_user_created
  ON public.coin_transactions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.store_items(id) ON DELETE CASCADE,
  purchased_coins INTEGER NOT NULL CHECK (purchased_coins >= 0),
  purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_user_inventory_user
  ON public.user_inventory (user_id, purchased_at DESC);

CREATE TABLE IF NOT EXISTS public.store_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.store_items(id) ON DELETE RESTRICT,
  coins_spent INTEGER NOT NULL CHECK (coins_spent >= 1),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'fulfilled', 'rejected')),
  delivery_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  reward_code TEXT,
  reviewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewer_notes TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_redemptions_user_status
  ON public.store_redemptions (user_id, status, created_at DESC);

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['store_items', 'store_redemptions'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', tbl, tbl);
  END LOOP;
END $$;

-- 4. Seed rich default Reward Store catalog (digital instant perks + career certificates + vouchers/merch)
INSERT INTO public.store_items (
  slug, name, description, category, price_coins, min_rank, requires_approval, stock_remaining, icon, metadata, sort_order
) VALUES
  (
    'title-bug-hunter',
    'Bug Hunter Title',
    'Equip a glowing "Bug Hunter" flair tag beside your name across questions and answers.',
    'profile_title',
    50,
    'Bronze Helper',
    FALSE,
    NULL,
    'Bug',
    '{"title":"Bug Hunter","color":"#38bdf8"}'::jsonb,
    10
  ),
  (
    'title-code-architect',
    'Code Architect Title',
    'Showcase deep engineering clarity with the "Code Architect" contributor badge.',
    'profile_title',
    120,
    'Bronze Helper',
    FALSE,
    NULL,
    'Cpu',
    '{"title":"Code Architect","color":"#a855f7"}'::jsonb,
    20
  ),
  (
    'title-speed-solver',
    'Speed Solver Title',
    'Stand out in threads with the electric "Speed Solver" contributor flair.',
    'profile_title',
    200,
    'Silver Helper',
    FALSE,
    NULL,
    'Zap',
    '{"title":"Speed Solver","color":"#fbbf24"}'::jsonb,
    30
  ),
  (
    'banner-aurora-midnight',
    'Aurora Midnight Profile Theme',
    'Applies an atmospheric Aurora Midnight glowing border and hero gradient to your profile.',
    'banner_theme',
    150,
    'Bronze Helper',
    FALSE,
    NULL,
    'Sparkles',
    '{"theme":"aurora-midnight"}'::jsonb,
    40
  ),
  (
    'banner-solar-eclipse',
    'Solar Eclipse Profile Theme',
    'Applies an amber-crimson Solar Eclipse premium aura to your public profile header.',
    'banner_theme',
    300,
    'Silver Helper',
    FALSE,
    NULL,
    'Flame',
    '{"theme":"solar-eclipse"}'::jsonb,
    50
  ),
  (
    'skin-cyber-neon',
    'Cyber Neon Shield Skin',
    'Custom cyan & magenta neon circuit skin for your official Collector Shield ID Card.',
    'card_skin',
    250,
    'Silver Helper',
    FALSE,
    NULL,
    'Shield',
    '{"editionSuffix":"CYBER NEON","framePrimary":"#22d3ee","frameSecondary":"#db2777","frameHighlight":"#a5f3fc","glowColor":"rgba(34, 211, 238, 0.6)","surfaceTop":"#071a2b","surfaceBottom":"#050712","nameplateBg":"#091224"}'::jsonb,
    60
  ),
  (
    'skin-emerald-matrix',
    'Emerald Matrix Shield Skin',
    'Tactical emerald & gold-edge Shield ID Card skin for engineering specialists.',
    'card_skin',
    350,
    'Silver Helper',
    FALSE,
    NULL,
    'ShieldCheck',
    '{"editionSuffix":"EMERALD MATRIX","framePrimary":"#10b981","frameSecondary":"#047857","frameHighlight":"#6ee7b7","glowColor":"rgba(16, 185, 129, 0.58)","surfaceTop":"#072219","surfaceBottom":"#040b08","nameplateBg":"#071712"}'::jsonb,
    70
  ),
  (
    'skin-royal-dragon',
    'Royal Dragon Shield Skin',
    'Crimson & imperial gold armored frame for high-impact community solvers.',
    'card_skin',
    500,
    'Silver Helper',
    FALSE,
    NULL,
    'Crown',
    '{"editionSuffix":"ROYAL DRAGON","framePrimary":"#f43f5e","frameSecondary":"#b45309","frameHighlight":"#fde047","glowColor":"rgba(244, 63, 94, 0.6)","surfaceTop":"#280912","surfaceBottom":"#090407","nameplateBg":"#19070d"}'::jsonb,
    80
  ),
  (
    'skin-galaxy-holo',
    'Galaxy Holographic Shield Skin',
    'Ultra-rare cosmic violet & starlight diamond holographic skin for top leaders.',
    'card_skin',
    750,
    'Gold Helper',
    FALSE,
    NULL,
    'Gem',
    '{"editionSuffix":"GALAXY HOLO","framePrimary":"#818cf8","frameSecondary":"#c026d3","frameHighlight":"#f0abfc","glowColor":"rgba(168, 85, 247, 0.65)","surfaceTop":"#1b1038","surfaceBottom":"#05030e","nameplateBg":"#110826"}'::jsonb,
    90
  ),
  (
    'certificate-mastery',
    'Verified Contribution Certificate',
    'Instant serial-verified printable GlobalQA Mastery Certificate for resumes & LinkedIn.',
    'certificate',
    400,
    'Silver Helper',
    FALSE,
    NULL,
    'Award',
    '{"issuer":"GlobalQA Community Platform","format":"Printable Serial Certificate"}'::jsonb,
    100
  ),
  (
    'coupon-cloud-devtools',
    'Cloud & DevTools 30% Partner Coupon',
    'Admin-issued partner discount voucher for cloud hosting & learning platforms.',
    'coupon',
    600,
    'Silver Helper',
    TRUE,
    100,
    'Ticket',
    '{"partner":"GlobalQA Learning & Cloud Partners"}'::jsonb,
    110
  ),
  (
    'merch-globalqa-kit',
    'GlobalQA Sticker & T-Shirt Kit',
    'Official GlobalQA contributor sticker pack and merch request reviewed by admins.',
    'merch',
    1500,
    'Gold Helper',
    TRUE,
    50,
    'Gift',
    '{"shipping":"Collect shipping email/address in delivery note"}'::jsonb,
    120
  ),
  (
    'voucher-tech-gift',
    'Tech Gift Card Voucher ($10 / Rs.500)',
    'Admin-verified contributor reward voucher issued after anti-abuse reputation audit.',
    'voucher',
    2500,
    'Gold Helper',
    TRUE,
    25,
    'CreditCard',
    '{"denomination":"$10 / Rs.500 Digital Gift Voucher"}'::jsonb,
    130
  )
ON CONFLICT (slug) DO NOTHING;

-- 5. Strengthen privileged column protection triggers on profiles & questions
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND pg_trigger_depth() < 2 AND NOT public.is_admin() THEN
    NEW.reputation_points := OLD.reputation_points;
    NEW.rank_level := OLD.rank_level;
    NEW.contribution_tier := OLD.contribution_tier;
    NEW.verified_expert_since := OLD.verified_expert_since;
    NEW.questions_count := OLD.questions_count;
    NEW.answers_count := OLD.answers_count;
    NEW.best_answers_count := OLD.best_answers_count;
    NEW.helpful_contributions_count := OLD.helpful_contributions_count;
    NEW.followers_count := OLD.followers_count;
    NEW.following_count := OLD.following_count;
    NEW.coin_balance := OLD.coin_balance;
    NEW.equipped_card_skin := OLD.equipped_card_skin;
    NEW.equipped_title := OLD.equipped_title;
    NEW.profile_banner_theme := OLD.profile_banner_theme;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_question_bounty_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND pg_trigger_depth() < 2 AND NOT public.is_admin() THEN
    NEW.bounty_coins := OLD.bounty_coins;
    NEW.bounty_expires_at := OLD.bounty_expires_at;
    NEW.bounty_awarded_answer_id := OLD.bounty_awarded_answer_id;
    NEW.bounty_awarded_to := OLD.bounty_awarded_to;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_question_bounty_columns ON public.questions;
CREATE TRIGGER trg_protect_question_bounty_columns
  BEFORE UPDATE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.protect_question_bounty_columns();

-- 6. Atomic Server Coin Ledger & Reputation-to-Coins Sync Trigger
CREATE OR REPLACE FUNCTION public.apply_coin_event(
  p_user_id UUID,
  p_actor_id UUID,
  p_tx_type TEXT,
  p_coins_delta INTEGER,
  p_source_type TEXT DEFAULT 'system',
  p_source_id UUID DEFAULT NULL,
  p_reason TEXT DEFAULT ''
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_coins INTEGER;
  v_new_coins INTEGER;
  v_effective_delta INTEGER;
BEGIN
  IF COALESCE(p_coins_delta, 0) = 0 THEN
    SELECT coin_balance INTO v_current_coins FROM public.profiles WHERE id = p_user_id;
    RETURN COALESCE(v_current_coins, 0);
  END IF;

  SELECT coin_balance INTO v_current_coins
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF v_current_coins IS NULL THEN
    RAISE EXCEPTION 'Profile not found for coin update';
  END IF;

  IF p_coins_delta < 0 AND p_tx_type IN ('spend_store', 'bounty_lock') AND v_current_coins + p_coins_delta < 0 THEN
    RAISE EXCEPTION 'Insufficient Helper Coins (have %, need %)', v_current_coins, ABS(p_coins_delta);
  END IF;

  v_new_coins := GREATEST(0, v_current_coins + p_coins_delta);
  v_effective_delta := v_new_coins - v_current_coins;

  IF v_effective_delta = 0 THEN
    RETURN v_current_coins;
  END IF;

  UPDATE public.profiles
  SET coin_balance = v_new_coins
  WHERE id = p_user_id;

  INSERT INTO public.coin_transactions (
    user_id, actor_id, tx_type, coins_delta, balance_after, source_type, source_id, reason
  ) VALUES (
    p_user_id, p_actor_id, p_tx_type, v_effective_delta, v_new_coins, COALESCE(p_source_type, 'system'), p_source_id, COALESCE(p_reason, '')
  );

  RETURN v_new_coins;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_reputation_tx_coin_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_type TEXT;
BEGIN
  IF COALESCE(NEW.points_delta, 0) = 0 THEN
    RETURN NEW;
  END IF;

  IF NEW.points_delta > 0 THEN
    v_tx_type := 'earned_reputation';
  ELSIF NEW.event_type IN ('upvote_revoked', 'best_answer_revoked') THEN
    v_tx_type := 'upvote_revoked';
  ELSE
    v_tx_type := 'penalty_deduction';
  END IF;

  PERFORM public.apply_coin_event(
    NEW.user_id,
    NEW.actor_id,
    v_tx_type,
    NEW.points_delta,
    NEW.source_type,
    NEW.source_id,
    CASE
      WHEN NEW.points_delta > 0 THEN 'Earned coins: ' || COALESCE(NULLIF(NEW.reason, ''), NEW.event_type::text)
      ELSE 'Coin deduction: ' || COALESCE(NULLIF(NEW.reason, ''), NEW.event_type::text)
    END
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reputation_tx_coin_sync ON public.reputation_transactions;
CREATE TRIGGER trg_reputation_tx_coin_sync
  AFTER INSERT ON public.reputation_transactions
  FOR EACH ROW EXECUTE FUNCTION public.handle_reputation_tx_coin_sync();

-- 7. Purchase Store Item RPC (with Rank Gating, Anti-Abuse Check, Inventory & Auto-Equip)
CREATE OR REPLACE FUNCTION public.purchase_store_item(
  p_item_id UUID,
  p_delivery_details JSONB DEFAULT '{}'::jsonb,
  p_actor_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item RECORD;
  v_profile RECORD;
  v_account_status public.account_status;
  v_existing_inv UUID;
  v_recent_penalty UUID;
  v_new_balance INTEGER;
  v_redemption_id UUID;
  v_reward_code TEXT := NULL;
  v_redemption_status TEXT;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Forbidden: actor mismatch';
  END IF;

  SELECT account_status INTO v_account_status FROM public.users WHERE id = p_actor_id;
  IF v_account_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Active account required to redeem store items';
  END IF;

  SELECT * INTO v_item FROM public.store_items WHERE id = p_item_id FOR UPDATE;
  IF v_item.id IS NULL OR NOT v_item.is_active THEN
    RAISE EXCEPTION 'Store item is unavailable';
  END IF;

  IF v_item.stock_remaining IS NOT NULL AND v_item.stock_remaining <= 0 THEN
    RAISE EXCEPTION 'This reward is currently out of stock';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_actor_id FOR UPDATE;
  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF public.rank_order(v_profile.rank_level) < public.rank_order(v_item.min_rank) THEN
    RAISE EXCEPTION 'Requires at least % rank to unlock this item', v_item.min_rank::text;
  END IF;

  IF v_item.category IN ('card_skin', 'profile_title', 'banner_theme', 'certificate') THEN
    SELECT id INTO v_existing_inv
    FROM public.user_inventory
    WHERE user_id = p_actor_id AND item_id = p_item_id;
    IF v_existing_inv IS NOT NULL THEN
      RAISE EXCEPTION 'You already own this item';
    END IF;
  END IF;

  IF v_item.requires_approval THEN
    SELECT id INTO v_recent_penalty
    FROM public.reputation_transactions
    WHERE user_id = p_actor_id
      AND points_delta < 0
      AND event_type::text LIKE 'penalty_%'
      AND created_at > NOW() - INTERVAL '7 days'
    LIMIT 1;
    IF v_recent_penalty IS NOT NULL THEN
      RAISE EXCEPTION 'Vouchers & merch redemptions are temporarily locked for 7 days after a moderation penalty';
    END IF;
  END IF;

  v_new_balance := public.apply_coin_event(
    p_actor_id,
    p_actor_id,
    'spend_store',
    -v_item.price_coins,
    'store_item',
    v_item.id,
    'Purchased: ' || v_item.name
  );

  IF v_item.stock_remaining IS NOT NULL THEN
    UPDATE public.store_items
    SET stock_remaining = stock_remaining - 1
    WHERE id = v_item.id;
  END IF;

  IF v_item.category IN ('card_skin', 'profile_title', 'banner_theme', 'certificate') THEN
    INSERT INTO public.user_inventory (user_id, item_id, purchased_coins)
    VALUES (p_actor_id, v_item.id, v_item.price_coins)
    ON CONFLICT (user_id, item_id) DO NOTHING;
  END IF;

  -- Auto-equip cosmetic perks immediately upon purchase
  IF v_item.category = 'card_skin' THEN
    UPDATE public.profiles SET equipped_card_skin = v_item.slug WHERE id = p_actor_id;
  ELSIF v_item.category = 'profile_title' THEN
    UPDATE public.profiles
    SET equipped_title = COALESCE(NULLIF(v_item.metadata ->> 'title', ''), v_item.name)
    WHERE id = p_actor_id;
  ELSIF v_item.category = 'banner_theme' THEN
    UPDATE public.profiles
    SET profile_banner_theme = COALESCE(NULLIF(v_item.metadata ->> 'theme', ''), v_item.slug)
    WHERE id = p_actor_id;
  END IF;

  IF v_item.category IN ('certificate', 'coupon', 'merch', 'voucher') THEN
    IF v_item.category = 'certificate' THEN
      v_redemption_status := 'fulfilled';
      v_reward_code := 'CERT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    ELSE
      v_redemption_status := 'pending';
    END IF;

    INSERT INTO public.store_redemptions (
      user_id, item_id, coins_spent, status, delivery_details, reward_code
    ) VALUES (
      p_actor_id,
      v_item.id,
      v_item.price_coins,
      v_redemption_status,
      COALESCE(p_delivery_details, '{}'::jsonb),
      v_reward_code
    )
    RETURNING id INTO v_redemption_id;
  END IF;

  INSERT INTO public.notifications (
    recipient_id, type, title, body, entity_type, entity_id, link
  ) VALUES (
    p_actor_id,
    'announcement',
    CASE
      WHEN v_item.requires_approval THEN 'Redemption Submitted: ' || v_item.name
      ELSE 'Reward Unlocked: ' || v_item.name
    END,
    CASE
      WHEN v_item.requires_approval THEN 'Spent ' || v_item.price_coins || ' Helper Coins. Admin review & reward code dispatch is pending.'
      WHEN v_reward_code IS NOT NULL THEN 'Your Verified Contribution Certificate (' || v_reward_code || ') is ready in the Reward Store!'
      ELSE 'Unlocked with ' || v_item.price_coins || ' Helper Coins and equipped on your profile.'
    END,
    'store_item',
    v_item.id,
    '/store'
  );

  RETURN jsonb_build_object(
    'status', 'purchased',
    'item_slug', v_item.slug,
    'coin_balance', v_new_balance,
    'redemption_id', v_redemption_id,
    'reward_code', v_reward_code
  );
END;
$$;

-- 8. Equip / Unequip Owned Cosmetic Perks RPC
CREATE OR REPLACE FUNCTION public.equip_store_item(
  p_category TEXT,
  p_item_slug TEXT DEFAULT NULL,
  p_actor_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item RECORD;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Forbidden: actor mismatch';
  END IF;

  IF p_category NOT IN ('card_skin', 'profile_title', 'banner_theme') THEN
    RAISE EXCEPTION 'Unsupported cosmetic category';
  END IF;

  IF p_item_slug IS NULL OR trim(p_item_slug) = '' THEN
    IF p_category = 'card_skin' THEN
      UPDATE public.profiles SET equipped_card_skin = NULL WHERE id = p_actor_id;
    ELSIF p_category = 'profile_title' THEN
      UPDATE public.profiles SET equipped_title = '' WHERE id = p_actor_id;
    ELSIF p_category = 'banner_theme' THEN
      UPDATE public.profiles SET profile_banner_theme = 'default' WHERE id = p_actor_id;
    END IF;
    RETURN jsonb_build_object('status', 'unequipped', 'category', p_category);
  END IF;

  SELECT s.* INTO v_item
  FROM public.store_items s
  JOIN public.user_inventory inv ON inv.item_id = s.id
  WHERE inv.user_id = p_actor_id
    AND s.slug = p_item_slug
    AND s.category = p_category;

  IF v_item.id IS NULL THEN
    RAISE EXCEPTION 'You do not own this store item yet';
  END IF;

  IF p_category = 'card_skin' THEN
    UPDATE public.profiles SET equipped_card_skin = v_item.slug WHERE id = p_actor_id;
  ELSIF p_category = 'profile_title' THEN
    UPDATE public.profiles
    SET equipped_title = COALESCE(NULLIF(v_item.metadata ->> 'title', ''), v_item.name)
    WHERE id = p_actor_id;
  ELSIF p_category = 'banner_theme' THEN
    UPDATE public.profiles
    SET profile_banner_theme = COALESCE(NULLIF(v_item.metadata ->> 'theme', ''), v_item.slug)
    WHERE id = p_actor_id;
  END IF;

  RETURN jsonb_build_object('status', 'equipped', 'category', p_category, 'item_slug', v_item.slug);
END;
$$;

-- 9. Attach or Boost Question Bounty with Helper Coins
CREATE OR REPLACE FUNCTION public.add_question_bounty(
  p_question_id UUID,
  p_coins INTEGER,
  p_actor_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_question RECORD;
  v_new_balance INTEGER;
  v_total_bounty INTEGER;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Forbidden: actor mismatch';
  END IF;
  IF COALESCE(p_coins, 0) < 25 OR p_coins > 5000 THEN
    RAISE EXCEPTION 'Bounty amount must be between 25 and 5,000 Helper Coins';
  END IF;

  SELECT id, author_id, status, is_solved, bounty_coins, title
  INTO v_question
  FROM public.questions
  WHERE id = p_question_id
  FOR UPDATE;

  IF v_question.id IS NULL THEN
    RAISE EXCEPTION 'Question not found';
  END IF;
  IF v_question.author_id <> p_actor_id THEN
    RAISE EXCEPTION 'Only the question owner can add a coin bounty';
  END IF;
  IF v_question.status <> 'open' OR v_question.is_solved THEN
    RAISE EXCEPTION 'Bounties can only be added to open, unsolved questions';
  END IF;

  v_new_balance := public.apply_coin_event(
    p_actor_id,
    p_actor_id,
    'bounty_lock',
    -p_coins,
    'question_bounty',
    p_question_id,
    'Attached +' || p_coins || ' Coin bounty to "' || left(v_question.title, 70) || '"'
  );

  UPDATE public.questions
  SET
    bounty_coins = bounty_coins + p_coins,
    bounty_expires_at = NOW() + INTERVAL '14 days'
  WHERE id = p_question_id
  RETURNING bounty_coins INTO v_total_bounty;

  RETURN jsonb_build_object(
    'status', 'bounty_added',
    'bounty_coins', v_total_bounty,
    'coin_balance', v_new_balance
  );
END;
$$;

-- 10. Upgrade select_best_answer to atomically pay out any active Question Bounty to the winning author
CREATE OR REPLACE FUNCTION public.select_best_answer(
  p_question_id UUID,
  p_answer_id UUID,
  p_actor_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_question RECORD;
  v_answer RECORD;
  v_actor_role public.user_role;
  v_prev_answer RECORD;
  v_best_pts INTEGER;
  v_prev_net INTEGER;
  v_bounty_paid INTEGER := 0;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Forbidden: actor mismatch with authenticated session';
  END IF;

  SELECT role INTO v_actor_role FROM public.users WHERE id = p_actor_id;
  SELECT id, author_id, best_answer_id, title, bounty_coins, bounty_awarded_to
  INTO v_question
  FROM public.questions WHERE id = p_question_id FOR UPDATE;

  IF v_question.id IS NULL THEN
    RAISE EXCEPTION 'Question not found';
  END IF;

  IF v_question.author_id <> p_actor_id AND v_actor_role NOT IN ('moderator', 'admin') THEN
    RAISE EXCEPTION 'Only the question owner or a moderator can select the best answer';
  END IF;

  SELECT id, question_id, author_id, is_removed INTO v_answer
  FROM public.answers WHERE id = p_answer_id AND question_id = p_question_id;

  IF v_answer.id IS NULL OR v_answer.is_removed THEN
    RAISE EXCEPTION 'Answer not found for this question';
  END IF;

  IF v_question.best_answer_id = p_answer_id THEN
    RETURN jsonb_build_object('status', 'already_selected', 'best_answer_id', p_answer_id);
  END IF;

  v_best_pts := public.get_reputation_point_setting('best_answer_selected', 50);

  IF v_question.best_answer_id IS NOT NULL THEN
    SELECT id, author_id INTO v_prev_answer FROM public.answers WHERE id = v_question.best_answer_id;
    UPDATE public.answers SET is_best_answer = FALSE WHERE id = v_question.best_answer_id;
    IF v_prev_answer.author_id IS NOT NULL THEN
      UPDATE public.profiles
      SET best_answers_count = GREATEST(0, best_answers_count - 1)
      WHERE id = v_prev_answer.author_id;

      SELECT COALESCE(SUM(points_delta), 0) INTO v_prev_net
      FROM public.reputation_transactions
      WHERE user_id = v_prev_answer.author_id
        AND source_type = 'best_answer'
        AND source_id = v_prev_answer.id
        AND event_type IN ('best_answer_selected', 'best_answer_revoked');

      IF v_prev_net > 0 THEN
        PERFORM public.apply_reputation_event(
          v_prev_answer.author_id,
          p_actor_id,
          'best_answer_revoked',
          -v_prev_net,
          'best_answer',
          v_prev_answer.id,
          NULL,
          'Best answer changed by question owner'
        );
      END IF;
    END IF;
  END IF;

  UPDATE public.answers SET is_best_answer = TRUE WHERE id = p_answer_id;
  UPDATE public.questions
  SET
    best_answer_id = p_answer_id,
    is_solved = TRUE,
    status = CASE WHEN status = 'open' THEN 'solved' ELSE status END,
    solved_at = COALESCE(solved_at, NOW())
  WHERE id = p_question_id;

  IF v_answer.author_id <> v_question.author_id THEN
    UPDATE public.profiles
    SET
      best_answers_count = best_answers_count + 1,
      helpful_contributions_count = helpful_contributions_count + 1
    WHERE id = v_answer.author_id;

    PERFORM public.apply_reputation_event(
      v_answer.author_id,
      p_actor_id,
      'best_answer_selected',
      v_best_pts,
      'best_answer',
      p_answer_id,
      'best_answer_selected:' || p_answer_id::text,
      'Selected as best answer on "' || left(v_question.title, 80) || '"'
    );

    -- Pay out active bounty once upon solving
    IF COALESCE(v_question.bounty_coins, 0) > 0 AND v_question.bounty_awarded_to IS NULL THEN
      v_bounty_paid := v_question.bounty_coins;
      PERFORM public.apply_coin_event(
        v_answer.author_id,
        p_actor_id,
        'bounty_reward',
        v_bounty_paid,
        'question_bounty',
        p_question_id,
        'Won +' || v_bounty_paid || ' Coin Bounty on "' || left(v_question.title, 70) || '"'
      );
      UPDATE public.questions
      SET
        bounty_awarded_answer_id = p_answer_id,
        bounty_awarded_to = v_answer.author_id
      WHERE id = p_question_id;
    END IF;

    PERFORM public.award_badge_if_missing(v_answer.author_id, 'problem-solver', NULL, 'Received first Best Answer');

    INSERT INTO public.notifications (
      recipient_id, actor_id, type, title, body, entity_type, entity_id, link
    ) VALUES (
      v_answer.author_id,
      p_actor_id,
      'best_answer',
      'Your answer was selected as the Best Answer!',
      'You earned +' || v_best_pts || ' reputation' ||
        CASE WHEN v_bounty_paid > 0 THEN ' and +' || v_bounty_paid || ' Bounty Coins' ELSE '' END ||
        ' for solving "' || left(v_question.title, 80) || '"',
      'question',
      p_question_id,
      '/questions/' || p_question_id::text || '#answer-' || p_answer_id::text
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'selected',
    'best_answer_id', p_answer_id,
    'bounty_paid', v_bounty_paid
  );
END;
$$;

-- 11. Admin Store Redemption Review RPC (approves/issues reward code OR rejects & refunds coins)
CREATE OR REPLACE FUNCTION public.review_store_redemption(
  p_redemption_id UUID,
  p_status TEXT,
  p_reward_code TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT '',
  p_reviewer_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_red RECORD;
  v_item_name TEXT;
  v_reviewer_role public.user_role;
BEGIN
  IF p_reviewer_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT role INTO v_reviewer_role FROM public.users WHERE id = p_reviewer_id;
  IF v_reviewer_role NOT IN ('admin', 'moderator') THEN
    RAISE EXCEPTION 'Staff privileges required to review store redemptions';
  END IF;

  IF p_status NOT IN ('approved', 'fulfilled', 'rejected') THEN
    RAISE EXCEPTION 'Invalid redemption status';
  END IF;

  SELECT * INTO v_red FROM public.store_redemptions WHERE id = p_redemption_id FOR UPDATE;
  IF v_red.id IS NULL THEN
    RAISE EXCEPTION 'Redemption request not found';
  END IF;
  IF v_red.status IN ('fulfilled', 'rejected') THEN
    RAISE EXCEPTION 'This redemption request is already finalized';
  END IF;

  SELECT name INTO v_item_name FROM public.store_items WHERE id = v_red.item_id;

  UPDATE public.store_redemptions
  SET
    status = p_status,
    reward_code = COALESCE(NULLIF(trim(COALESCE(p_reward_code, '')), ''), reward_code),
    reviewer_notes = COALESCE(p_notes, ''),
    reviewer_id = p_reviewer_id,
    reviewed_at = NOW()
  WHERE id = p_redemption_id;

  IF p_status = 'rejected' THEN
    PERFORM public.apply_coin_event(
      v_red.user_id,
      p_reviewer_id,
      'bounty_refund',
      v_red.coins_spent,
      'store_redemption',
      v_red.id,
      'Refunded ' || v_red.coins_spent || ' Coins for rejected reward: ' || COALESCE(v_item_name, 'Store Item')
    );

    UPDATE public.store_items
    SET stock_remaining = CASE WHEN stock_remaining IS NOT NULL THEN stock_remaining + 1 ELSE NULL END
    WHERE id = v_red.item_id;
  END IF;

  INSERT INTO public.notifications (
    recipient_id, actor_id, type, title, body, entity_type, entity_id, link
  ) VALUES (
    v_red.user_id,
    p_reviewer_id,
    'announcement',
    CASE
      WHEN p_status = 'rejected' THEN 'Reward Redemption Refunded: ' || COALESCE(v_item_name, 'Item')
      ELSE 'Reward Redemption ' || initcap(p_status) || ': ' || COALESCE(v_item_name, 'Item')
    END,
    CASE
      WHEN p_status = 'rejected' THEN COALESCE(NULLIF(p_notes, ''), 'Request could not be fulfilled.') || ' Your ' || v_red.coins_spent || ' Helper Coins have been refunded.'
      WHEN NULLIF(trim(COALESCE(p_reward_code, '')), '') IS NOT NULL THEN 'Code / Voucher: ' || trim(p_reward_code) || COALESCE(NULLIF(' — ' || p_notes, ' — '), '')
      ELSE COALESCE(NULLIF(p_notes, ''), 'Your reward request has been updated to ' || p_status || '.')
    END,
    'store_redemption',
    v_red.id,
    '/store'
  );

  RETURN jsonb_build_object('status', p_status, 'redemption_id', p_redemption_id);
END;
$$;

-- 12. RLS Policies & Function Grants
ALTER TABLE public.store_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coin_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_items_select_public ON public.store_items;
CREATE POLICY store_items_select_public ON public.store_items
  FOR SELECT USING (is_active = TRUE OR public.is_staff());
DROP POLICY IF EXISTS store_items_manage_admin ON public.store_items;
CREATE POLICY store_items_manage_admin ON public.store_items
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS coin_transactions_select_own ON public.coin_transactions;
CREATE POLICY coin_transactions_select_own ON public.coin_transactions
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS user_inventory_select_own ON public.user_inventory;
CREATE POLICY user_inventory_select_own ON public.user_inventory
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS store_redemptions_select_own ON public.store_redemptions;
CREATE POLICY store_redemptions_select_own ON public.store_redemptions
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());

REVOKE ALL ON FUNCTION public.handle_reputation_tx_coin_sync() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_question_bounty_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_coin_event(uuid, uuid, text, integer, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_store_redemption(uuid, text, text, text, uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.purchase_store_item(uuid, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_store_item(uuid, jsonb, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.equip_store_item(text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.equip_store_item(text, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.add_question_bounty(uuid, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_question_bounty(uuid, integer, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.select_best_answer(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.select_best_answer(uuid, uuid, uuid) TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.apply_coin_event(uuid, uuid, text, integer, text, uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.purchase_store_item(uuid, jsonb, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.equip_store_item(text, text, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.add_question_bounty(uuid, integer, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.select_best_answer(uuid, uuid, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.review_store_redemption(uuid, text, text, text, uuid) TO service_role;
  END IF;
END $$;
