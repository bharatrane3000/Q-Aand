import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '../node_modules/@electric-sql/pglite/dist/index.js';
import { pgcrypto } from '../node_modules/@electric-sql/pglite/dist/contrib/pgcrypto.js';
import { pg_trgm } from '../node_modules/@electric-sql/pglite/dist/contrib/pg_trgm.js';

const ROOT = process.cwd();
const PGDATA_DIR = path.join(ROOT, 'data', 'pgdata');
const OUT_SQL = path.join(ROOT, 'supabase', 'import_predeploy_local_data.sql');

function sqlJsonb(val) {
  const json = JSON.stringify(val ?? []).replace(/'/g, "''");
  return `'${json}'::jsonb`;
}

function sqlLit(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (val instanceof Date) return `'${val.toISOString()}'::timestamptz`;
  if (Array.isArray(val)) {
    // Postgres text[]
    if (val.length === 0) return `'{}'::text[]`;
    const items = val.map((item) => `"${String(item).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
    return `'${`{${items.join(',')}}`.replace(/'/g, "''")}'::text[]`;
  }
  if (typeof val === 'object') {
    const json = JSON.stringify(val).replace(/'/g, "''");
    return `'${json}'::jsonb`;
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlUuid(val) {
  return val ? `'${String(val)}'::uuid` : 'NULL';
}

function sqlTs(val) {
  if (!val) return 'NULL';
  const iso = val instanceof Date ? val.toISOString() : String(val);
  return `'${iso.replace(/'/g, "''")}'::timestamptz`;
}

function mapUserExpr(oldId) {
  if (!oldId) return 'NULL';
  return `COALESCE((SELECT new_id FROM pg_temp.import_user_map WHERE old_id = ${sqlUuid(oldId)}), ${sqlUuid(oldId)})`;
}

async function main() {
  if (!fs.existsSync(PGDATA_DIR)) {
    throw new Error(`Missing local database directory: ${PGDATA_DIR}`);
  }

  const db = new PGlite(PGDATA_DIR, { extensions: { pgcrypto, pg_trgm } });
  await db.waitReady;

  const authUsers = (await db.query('SELECT id, email, email_confirmed_at, last_sign_in_at, raw_user_meta_data, created_at FROM auth.users ORDER BY created_at ASC')).rows;
  const publicUsers = (await db.query('SELECT * FROM public.users ORDER BY created_at ASC')).rows;
  const profiles = (await db.query('SELECT * FROM public.profiles ORDER BY created_at ASC')).rows;
  const questions = (await db.query(`
    SELECT q.*, c.slug AS category_slug
    FROM public.questions q
    JOIN public.categories c ON c.id = q.category_id
    ORDER BY q.created_at ASC
  `)).rows;
  const answers = (await db.query('SELECT * FROM public.answers ORDER BY created_at ASC')).rows;
  const comments = (await db.query('SELECT * FROM public.comments ORDER BY created_at ASC')).rows;
  const votes = (await db.query('SELECT * FROM public.votes ORDER BY created_at ASC')).rows;
  const follows = (await db.query('SELECT * FROM public.follows ORDER BY created_at ASC')).rows;
  const savedQuestions = (await db.query('SELECT * FROM public.saved_questions ORDER BY created_at ASC')).rows;
  const messages = (await db.query('SELECT * FROM public.messages ORDER BY created_at ASC')).rows;
  const expertApps = (await db.query(`
    SELECT ea.*, c.slug AS category_slug
    FROM public.expert_applications ea
    LEFT JOIN public.categories c ON c.id = ea.category_id
    ORDER BY ea.created_at ASC
  `)).rows;
  const repTxs = (await db.query('SELECT * FROM public.reputation_transactions ORDER BY created_at ASC')).rows;
  const coinTxs = (await db.query('SELECT * FROM public.coin_transactions ORDER BY created_at ASC')).rows;
  const userBadges = (await db.query(`
    SELECT ub.*, b.slug AS badge_slug
    FROM public.user_badges ub
    JOIN public.badges b ON b.id = ub.badge_id
    ORDER BY ub.awarded_at ASC
  `)).rows;
  const userInventory = (await db.query(`
    SELECT ui.*, si.slug AS item_slug
    FROM public.user_inventory ui
    JOIN public.store_items si ON si.id = ui.item_id
    ORDER BY ui.purchased_at ASC
  `)).rows;
  const announcements = (await db.query('SELECT * FROM public.announcements ORDER BY created_at ASC')).rows;
  const notifications = (await db.query('SELECT * FROM public.notifications ORDER BY created_at ASC')).rows;
  const snapshots = (await db.query('SELECT * FROM public.leaderboard_snapshots ORDER BY snapshot_at ASC')).rows;
  const modLogs = (await db.query('SELECT * FROM public.moderation_logs ORDER BY created_at ASC')).rows;

  const publicUserById = new Map(publicUsers.map((u) => [u.id, u]));
  const profileById = new Map(profiles.map((p) => [p.id, p]));

  const lines = [];
  lines.push('-- =============================================================================');
  lines.push('-- GlobalQA Pre-Deployment Local Data Import -> Supabase Cloud');
  lines.push(`-- Generated from data/pgdata (${authUsers.length} users, ${questions.length} questions, ${answers.length} answers)`);
  lines.push('-- NOTE: Run supabase/migrations/0011_coins_store_and_bounties.sql FIRST.');
  lines.push('-- Safe & idempotent: maps existing Supabase accounts by email and preserves UUIDs.');
  lines.push('-- Newly created friend accounts get temporary password: GlobalQA@2026');
  lines.push('-- =============================================================================');
  lines.push('');
  lines.push('BEGIN;');
  lines.push('');
  lines.push('-- Temporarily disable custom app triggers to prevent duplicate point/coin/notification triggers');
  lines.push('ALTER TABLE public.profiles DISABLE TRIGGER trg_protect_profile_privileged_columns;');
  lines.push('ALTER TABLE public.profiles DISABLE TRIGGER trg_profiles_reputation_before;');
  lines.push('ALTER TABLE public.profiles DISABLE TRIGGER trg_profiles_rank_upgrade_after;');
  lines.push('ALTER TABLE public.questions DISABLE TRIGGER trg_questions_before_insert;');
  lines.push('ALTER TABLE public.questions DISABLE TRIGGER trg_questions_counters;');
  lines.push('ALTER TABLE public.answers DISABLE TRIGGER trg_answers_before_insert;');
  lines.push('ALTER TABLE public.answers DISABLE TRIGGER trg_answers_after_insert;');
  lines.push('ALTER TABLE public.answers DISABLE TRIGGER trg_answers_after_delete;');
  lines.push('ALTER TABLE public.votes DISABLE TRIGGER trg_votes_before_write;');
  lines.push('ALTER TABLE public.votes DISABLE TRIGGER trg_votes_after_write;');
  lines.push('ALTER TABLE public.follows DISABLE TRIGGER trg_follows_changes;');
  lines.push('ALTER TABLE public.messages DISABLE TRIGGER trg_messages_before_insert;');
  lines.push('ALTER TABLE public.messages DISABLE TRIGGER trg_messages_after_insert;');
  lines.push('ALTER TABLE public.reputation_transactions DISABLE TRIGGER trg_reputation_tx_coin_sync;');
  lines.push('');
  lines.push('CREATE TEMP TABLE import_user_map (');
  lines.push('  old_id UUID PRIMARY KEY,');
  lines.push('  new_id UUID NOT NULL,');
  lines.push('  email TEXT NOT NULL,');
  lines.push('  existed_in_cloud BOOLEAN NOT NULL DEFAULT FALSE');
  lines.push(') ON COMMIT DROP;');
  lines.push('');
  lines.push('DO $$');
  lines.push('DECLARE');
  lines.push('  v_target_id UUID;');
  lines.push('  v_existed BOOLEAN;');
  lines.push('  v_has_identities BOOLEAN := (to_regclass(\'auth.identities\') IS NOT NULL);');
  lines.push('BEGIN');
  lines.push('  SET LOCAL search_path = public, extensions;');
  lines.push('');

  // 1. Users + Profiles
  for (const au of authUsers) {
    const pu = publicUserById.get(au.id) ?? {};
    const pr = profileById.get(au.id) ?? {};
    const safeAvatar =
      pr.avatar_url && !String(pr.avatar_url).startsWith('/api/local/')
        ? sqlLit(pr.avatar_url)
        : 'NULL';

    lines.push(`  -- User: ${au.email} (${pr.username ?? 'member'})`);
    lines.push(`  SELECT id INTO v_target_id FROM auth.users WHERE lower(email) = lower(${sqlLit(au.email)}) LIMIT 1;`);
    lines.push('  IF v_target_id IS NOT NULL THEN');
    lines.push('    v_existed := TRUE;');
    lines.push('    UPDATE auth.users');
    lines.push(`    SET email_confirmed_at = COALESCE(email_confirmed_at, ${sqlTs(au.email_confirmed_at ?? au.created_at)}),`);
    lines.push(`        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || ${sqlLit(au.raw_user_meta_data ?? {})}`);
    lines.push('    WHERE id = v_target_id;');
    lines.push('  ELSE');
    lines.push('    v_existed := FALSE;');
    lines.push(`    v_target_id := ${sqlUuid(au.id)};`);
    lines.push('    INSERT INTO auth.users (');
    lines.push('      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,');
    lines.push('      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,');
    lines.push('      confirmation_token, email_change, email_change_token_new, recovery_token');
    lines.push('    ) VALUES (');
    lines.push(`      '00000000-0000-0000-0000-000000000000'::uuid, v_target_id, 'authenticated', 'authenticated',`);
    lines.push(`      ${sqlLit(au.email)}, crypt('GlobalQA@2026', gen_salt('bf')), ${sqlTs(au.email_confirmed_at ?? au.created_at)},`);
    lines.push(`      '{"provider":"email","providers":["email"]}'::jsonb, ${sqlLit(au.raw_user_meta_data ?? {})},`);
    lines.push(`      ${sqlTs(au.created_at)}, NOW(), '', '', '', ''`);
    lines.push('    );');
    lines.push('  END IF;');
    lines.push('');
    lines.push('  IF v_has_identities THEN');
    lines.push('    INSERT INTO auth.identities (');
    lines.push('      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at');
    lines.push('    ) SELECT');
    lines.push('      gen_random_uuid(), v_target_id,');
    lines.push(`      jsonb_build_object('sub', v_target_id::text, 'email', ${sqlLit(au.email)}, 'email_verified', true, 'phone_verified', false),`);
    lines.push(`      'email', v_target_id::text, ${sqlTs(au.last_sign_in_at ?? au.created_at)}, ${sqlTs(au.created_at)}, NOW()`);
    lines.push("    WHERE NOT EXISTS (SELECT 1 FROM auth.identities WHERE user_id = v_target_id AND provider = 'email');");
    lines.push('  END IF;');
    lines.push('');
    lines.push(`  INSERT INTO pg_temp.import_user_map (old_id, new_id, email, existed_in_cloud)`);
    lines.push(`  VALUES (${sqlUuid(au.id)}, v_target_id, ${sqlLit(au.email)}, v_existed)`);
    lines.push('  ON CONFLICT (old_id) DO UPDATE SET new_id = EXCLUDED.new_id, existed_in_cloud = EXCLUDED.existed_in_cloud;');
    lines.push('');
    lines.push('  INSERT INTO public.users (id, email, role, account_status, email_verified, suspended_until, suspension_reason, last_sign_in_at, created_at, updated_at)');
    lines.push(`  VALUES (v_target_id, ${sqlLit(pu.email ?? au.email)}, ${sqlLit(pu.role ?? 'user')}::public.user_role, ${sqlLit(pu.account_status ?? 'active')}::public.account_status, TRUE, ${sqlTs(pu.suspended_until)}, ${sqlLit(pu.suspension_reason)}, ${sqlTs(pu.last_sign_in_at)}, ${sqlTs(pu.created_at ?? au.created_at)}, ${sqlTs(pu.updated_at ?? au.created_at)})`);
    lines.push('  ON CONFLICT (id) DO UPDATE SET');
    lines.push('    role = CASE WHEN EXCLUDED.role = \'admin\' OR public.users.role = \'admin\' THEN \'admin\'::public.user_role ELSE EXCLUDED.role END,');
    lines.push('    account_status = EXCLUDED.account_status,');
    lines.push('    email_verified = TRUE,');
    lines.push('    updated_at = NOW();');
    lines.push('');
    lines.push('  INSERT INTO public.profiles (');
    lines.push('    id, username, display_name, avatar_url, bio, country, preferred_language,');
    lines.push('    reputation_points, rank_level, contribution_tier, verified_expert_since, expert_headline,');
    lines.push('    questions_count, answers_count, best_answers_count, helpful_contributions_count,');
    lines.push('    followers_count, following_count, category_expertise, created_at, updated_at,');
    lines.push('    coin_balance, equipped_card_skin, equipped_title, profile_banner_theme');
    lines.push('  ) VALUES (');
    lines.push(`    v_target_id, ${sqlLit(pr.username)}, ${sqlLit(pr.display_name)}, ${safeAvatar}, ${sqlLit(pr.bio ?? '')}, ${sqlLit(pr.country ?? '')}, ${sqlLit(pr.preferred_language ?? 'en')},`);
    lines.push(`    ${sqlLit(pr.reputation_points ?? 0)}, ${sqlLit(pr.rank_level ?? 'Bronze Helper')}::public.rank_level, ${sqlLit(pr.contribution_tier ?? 'normal_member')}::public.contribution_tier, ${sqlTs(pr.verified_expert_since)}, ${sqlLit(pr.expert_headline ?? '')},`);
    lines.push(`    ${sqlLit(pr.questions_count ?? 0)}, ${sqlLit(pr.answers_count ?? 0)}, ${sqlLit(pr.best_answers_count ?? 0)}, ${sqlLit(pr.helpful_contributions_count ?? 0)},`);
    lines.push(`    ${sqlLit(pr.followers_count ?? 0)}, ${sqlLit(pr.following_count ?? 0)}, ${sqlLit(pr.category_expertise ?? [])}, ${sqlTs(pr.created_at ?? au.created_at)}, ${sqlTs(pr.updated_at ?? au.created_at)},`);
    lines.push(`    ${sqlLit(pr.coin_balance ?? 0)}, ${sqlLit(pr.equipped_card_skin)}, ${sqlLit(pr.equipped_title ?? '')}, ${sqlLit(pr.profile_banner_theme ?? 'default')}`);
    lines.push('  )');
    lines.push('  ON CONFLICT (id) DO UPDATE SET');
    lines.push('    display_name = COALESCE(NULLIF(EXCLUDED.display_name, \'\'), public.profiles.display_name),');
    lines.push('    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),');
    lines.push('    bio = CASE WHEN public.profiles.bio = \'\' THEN EXCLUDED.bio ELSE public.profiles.bio END,');
    lines.push('    country = CASE WHEN public.profiles.country = \'\' THEN EXCLUDED.country ELSE public.profiles.country END,');
    lines.push('    reputation_points = GREATEST(public.profiles.reputation_points, EXCLUDED.reputation_points),');
    lines.push('    rank_level = public.calculate_rank_level(GREATEST(public.profiles.reputation_points, EXCLUDED.reputation_points)),');
    lines.push('    contribution_tier = CASE WHEN EXCLUDED.contribution_tier = \'verified_expert\' OR public.profiles.contribution_tier = \'verified_expert\' THEN \'verified_expert\'::public.contribution_tier ELSE EXCLUDED.contribution_tier END,');
    lines.push('    verified_expert_since = COALESCE(public.profiles.verified_expert_since, EXCLUDED.verified_expert_since),');
    lines.push('    expert_headline = COALESCE(NULLIF(EXCLUDED.expert_headline, \'\'), public.profiles.expert_headline),');
    lines.push('    questions_count = GREATEST(public.profiles.questions_count, EXCLUDED.questions_count),');
    lines.push('    answers_count = GREATEST(public.profiles.answers_count, EXCLUDED.answers_count),');
    lines.push('    best_answers_count = GREATEST(public.profiles.best_answers_count, EXCLUDED.best_answers_count),');
    lines.push('    helpful_contributions_count = GREATEST(public.profiles.helpful_contributions_count, EXCLUDED.helpful_contributions_count),');
    lines.push('    followers_count = GREATEST(public.profiles.followers_count, EXCLUDED.followers_count),');
    lines.push('    following_count = GREATEST(public.profiles.following_count, EXCLUDED.following_count),');
    lines.push('    coin_balance = GREATEST(public.profiles.coin_balance, EXCLUDED.coin_balance),');
    lines.push('    equipped_card_skin = COALESCE(EXCLUDED.equipped_card_skin, public.profiles.equipped_card_skin),');
    lines.push('    equipped_title = COALESCE(NULLIF(EXCLUDED.equipped_title, \'\'), public.profiles.equipped_title),');
    lines.push('    profile_banner_theme = CASE WHEN EXCLUDED.profile_banner_theme <> \'default\' THEN EXCLUDED.profile_banner_theme ELSE public.profiles.profile_banner_theme END,');
    lines.push('    updated_at = NOW();');
    lines.push('');
  }

  // 2. Questions (insert without best_answer_id first)
  lines.push('  -- Questions');
  for (const q of questions) {
    lines.push('  INSERT INTO public.questions (');
    lines.push('    id, author_id, category_id, title, slug, body, attachments, status, is_solved, best_answer_id,');
    lines.push('    views_count, upvotes_count, downvotes_count, vote_score, answers_count, saves_count,');
    lines.push('    language_code, is_ai_assisted, closed_reason, closed_by, closed_at, solved_at, created_at, updated_at,');
    lines.push('    bounty_coins, bounty_expires_at, bounty_awarded_answer_id, bounty_awarded_to');
    lines.push('  ) VALUES (');
    lines.push(`    ${sqlUuid(q.id)}, ${mapUserExpr(q.author_id)},`);
    lines.push(`    (SELECT id FROM public.categories WHERE slug = ${sqlLit(q.category_slug)} LIMIT 1),`);
    lines.push(`    ${sqlLit(q.title)}, ${sqlLit(q.slug)}, ${sqlLit(q.body)}, ${sqlJsonb(q.attachments ?? [])}, ${sqlLit(q.status)}::public.question_status, ${sqlLit(q.is_solved)}, NULL,`);
    lines.push(`    ${sqlLit(q.views_count)}, ${sqlLit(q.upvotes_count)}, ${sqlLit(q.downvotes_count)}, ${sqlLit(q.vote_score)}, ${sqlLit(q.answers_count)}, ${sqlLit(q.saves_count)},`);
    lines.push(`    ${sqlLit(q.language_code)}, ${sqlLit(q.is_ai_assisted)}, ${sqlLit(q.closed_reason)}, ${mapUserExpr(q.closed_by)}, ${sqlTs(q.closed_at)}, ${sqlTs(q.solved_at)}, ${sqlTs(q.created_at)}, ${sqlTs(q.updated_at)},`);
    lines.push(`    ${sqlLit(q.bounty_coins ?? 0)}, ${sqlTs(q.bounty_expires_at)}, NULL, ${mapUserExpr(q.bounty_awarded_to)}`);
    lines.push('  ) ON CONFLICT (id) DO NOTHING;');
  }
  lines.push('');

  // 3. Answers
  lines.push('  -- Answers');
  for (const a of answers) {
    lines.push('  INSERT INTO public.answers (');
    lines.push('    id, question_id, author_id, body, code_snippets, attachments, is_best_answer, is_removed,');
    lines.push('    upvotes_count, downvotes_count, vote_score, helpful_count, comments_count, language_code, is_ai_generated, created_at, updated_at');
    lines.push('  ) VALUES (');
    lines.push(`    ${sqlUuid(a.id)}, ${sqlUuid(a.question_id)}, ${mapUserExpr(a.author_id)}, ${sqlLit(a.body)}, ${sqlJsonb(a.code_snippets ?? [])}, ${sqlJsonb(a.attachments ?? [])}, ${sqlLit(a.is_best_answer)}, ${sqlLit(a.is_removed)},`);
    lines.push(`    ${sqlLit(a.upvotes_count)}, ${sqlLit(a.downvotes_count)}, ${sqlLit(a.vote_score)}, ${sqlLit(a.helpful_count)}, ${sqlLit(a.comments_count)}, ${sqlLit(a.language_code)}, ${sqlLit(a.is_ai_generated)}, ${sqlTs(a.created_at)}, ${sqlTs(a.updated_at)}`);
    lines.push('  ) ON CONFLICT (id) DO NOTHING;');
  }
  lines.push('');

  // 4. Link best_answer_id back onto questions
  for (const q of questions) {
    if (q.best_answer_id) {
      lines.push(`  UPDATE public.questions SET best_answer_id = ${sqlUuid(q.best_answer_id)}, bounty_awarded_answer_id = ${sqlUuid(q.bounty_awarded_answer_id)} WHERE id = ${sqlUuid(q.id)} AND best_answer_id IS NULL;`);
    }
  }
  lines.push('');

  // 5. Comments / Votes / Follows / Saved Questions
  if (comments.length > 0) {
    lines.push('  -- Comments');
    for (const c of comments) {
      lines.push(`  INSERT INTO public.comments (id, answer_id, question_id, parent_comment_id, author_id, body, upvotes_count, is_helpful, is_removed, created_at, updated_at) VALUES (${sqlUuid(c.id)}, ${sqlUuid(c.answer_id)}, ${sqlUuid(c.question_id)}, ${sqlUuid(c.parent_comment_id)}, ${mapUserExpr(c.author_id)}, ${sqlLit(c.body)}, ${sqlLit(c.upvotes_count)}, ${sqlLit(c.is_helpful)}, ${sqlLit(c.is_removed)}, ${sqlTs(c.created_at)}, ${sqlTs(c.updated_at)}) ON CONFLICT (id) DO NOTHING;`);
    }
    lines.push('');
  }

  lines.push('  -- Votes');
  for (const v of votes) {
    lines.push(`  INSERT INTO public.votes (id, user_id, target_type, target_id, value, created_at, updated_at) VALUES (${sqlUuid(v.id)}, ${mapUserExpr(v.user_id)}, ${sqlLit(v.target_type)}::public.vote_target_type, ${sqlUuid(v.target_id)}, ${sqlLit(v.value)}, ${sqlTs(v.created_at)}, ${sqlTs(v.updated_at)}) ON CONFLICT DO NOTHING;`);
  }
  lines.push('');

  lines.push('  -- Follows');
  for (const f of follows) {
    lines.push(`  INSERT INTO public.follows (follower_id, following_id, created_at) VALUES (${mapUserExpr(f.follower_id)}, ${mapUserExpr(f.following_id)}, ${sqlTs(f.created_at)}) ON CONFLICT DO NOTHING;`);
  }
  lines.push('');

  if (savedQuestions.length > 0) {
    lines.push('  -- Saved Questions');
    for (const sq of savedQuestions) {
      lines.push(`  INSERT INTO public.saved_questions (user_id, question_id, created_at) VALUES (${mapUserExpr(sq.user_id)}, ${sqlUuid(sq.question_id)}, ${sqlTs(sq.created_at)}) ON CONFLICT DO NOTHING;`);
    }
    lines.push('');
  }

  // 6. Messages
  lines.push('  -- Private Messages');
  for (const m of messages) {
      lines.push(`  INSERT INTO public.messages (id, sender_id, recipient_id, body, attachments, is_read, read_at, deleted_by_sender, deleted_by_recipient, created_at) VALUES (${sqlUuid(m.id)}, ${mapUserExpr(m.sender_id)}, ${mapUserExpr(m.recipient_id)}, ${sqlLit(m.body)}, ${sqlJsonb(m.attachments ?? [])}, ${sqlLit(m.is_read)}, ${sqlTs(m.read_at)}, ${sqlLit(m.deleted_by_sender)}, ${sqlLit(m.deleted_by_recipient)}, ${sqlTs(m.created_at)}) ON CONFLICT (id) DO NOTHING;`);
  }
  lines.push('');

  // 7. Expert Applications
  lines.push('  -- Expert Applications');
  for (const ea of expertApps) {
    const catExpr = ea.category_slug
      ? `(SELECT id FROM public.categories WHERE slug = ${sqlLit(ea.category_slug)} LIMIT 1)`
      : 'NULL';
    lines.push(`  INSERT INTO public.expert_applications (id, user_id, category_id, full_legal_name, headline, credentials_summary, years_experience, proof_urls, supporting_links, status, reviewer_id, reviewer_notes, reviewed_at, created_at, updated_at) VALUES (${sqlUuid(ea.id)}, ${mapUserExpr(ea.user_id)}, ${catExpr}, ${sqlLit(ea.full_legal_name)}, ${sqlLit(ea.headline)}, ${sqlLit(ea.credentials_summary)}, ${sqlLit(ea.years_experience)}, ${sqlJsonb(ea.proof_urls ?? [])}, ${sqlLit(ea.supporting_links ?? [])}, ${sqlLit(ea.status)}::public.expert_application_status, ${mapUserExpr(ea.reviewer_id)}, ${sqlLit(ea.reviewer_notes ?? '')}, ${sqlTs(ea.reviewed_at)}, ${sqlTs(ea.created_at)}, ${sqlTs(ea.updated_at)}) ON CONFLICT (id) DO NOTHING;`);
  }
  lines.push('');

  // 8. Reputation & Coin Transactions
  lines.push('  -- Reputation Transactions');
  for (const rt of repTxs) {
    const sourceIdExpr =
      rt.source_type === 'admin_moderation' && rt.source_id
        ? mapUserExpr(rt.source_id)
        : sqlUuid(rt.source_id);
    lines.push(`  INSERT INTO public.reputation_transactions (id, user_id, actor_id, event_type, points_delta, balance_after, source_type, source_id, dedupe_key, reason, created_at) VALUES (${sqlUuid(rt.id)}, ${mapUserExpr(rt.user_id)}, ${mapUserExpr(rt.actor_id)}, ${sqlLit(rt.event_type)}::public.reputation_event_type, ${sqlLit(rt.points_delta)}, ${sqlLit(rt.balance_after)}, ${sqlLit(rt.source_type)}, ${sourceIdExpr}, ${sqlLit(rt.dedupe_key)}, ${sqlLit(rt.reason)}, ${sqlTs(rt.created_at)}) ON CONFLICT DO NOTHING;`);
  }
  lines.push('');

  lines.push('  -- Coin Transactions');
  for (const ct of coinTxs) {
    lines.push(`  INSERT INTO public.coin_transactions (id, user_id, actor_id, tx_type, coins_delta, balance_after, source_type, source_id, reason, created_at) VALUES (${sqlUuid(ct.id)}, ${mapUserExpr(ct.user_id)}, ${mapUserExpr(ct.actor_id)}, ${sqlLit(ct.tx_type)}, ${sqlLit(ct.coins_delta)}, ${sqlLit(ct.balance_after)}, ${sqlLit(ct.source_type)}, ${sqlUuid(ct.source_id)}, ${sqlLit(ct.reason)}, ${sqlTs(ct.created_at)}) ON CONFLICT (id) DO NOTHING;`);
  }
  lines.push('');

  // 9. Badges & Store Inventory
  lines.push('  -- User Badges');
  for (const ub of userBadges) {
    lines.push(`  INSERT INTO public.user_badges (id, user_id, badge_id, awarded_by, award_reason, awarded_at) SELECT ${sqlUuid(ub.id)}, ${mapUserExpr(ub.user_id)}, b.id, ${mapUserExpr(ub.awarded_by)}, ${sqlLit(ub.award_reason)}, ${sqlTs(ub.awarded_at)} FROM public.badges b WHERE b.slug = ${sqlLit(ub.badge_slug)} ON CONFLICT DO NOTHING;`);
  }
  lines.push('');

  lines.push('  -- User Inventory');
  for (const ui of userInventory) {
    lines.push(`  INSERT INTO public.user_inventory (id, user_id, item_id, purchased_coins, purchased_at) SELECT ${sqlUuid(ui.id)}, ${mapUserExpr(ui.user_id)}, si.id, ${sqlLit(ui.purchased_coins)}, ${sqlTs(ui.purchased_at)} FROM public.store_items si WHERE si.slug = ${sqlLit(ui.item_slug)} ON CONFLICT DO NOTHING;`);
  }
  lines.push('');

  // 10. Announcements, Notifications, Snapshots, Moderation Logs
  lines.push('  -- Announcements');
  for (const an of announcements) {
    lines.push(`  INSERT INTO public.announcements (id, author_id, title, body, severity, is_active, expires_at, created_at) VALUES (${sqlUuid(an.id)}, ${mapUserExpr(an.author_id)}, ${sqlLit(an.title)}, ${sqlLit(an.body)}, ${sqlLit(an.severity)}, ${sqlLit(an.is_active)}, ${sqlTs(an.expires_at)}, ${sqlTs(an.created_at)}) ON CONFLICT (id) DO NOTHING;`);
  }
  lines.push('');

  lines.push('  -- Notifications');
  for (const n of notifications) {
    const entityIdExpr = n.entity_type === 'user' || n.entity_type === 'profile' ? mapUserExpr(n.entity_id) : sqlUuid(n.entity_id);
    lines.push(`  INSERT INTO public.notifications (id, recipient_id, actor_id, type, title, body, entity_type, entity_id, link, metadata, is_read, read_at, created_at) VALUES (${sqlUuid(n.id)}, ${mapUserExpr(n.recipient_id)}, ${mapUserExpr(n.actor_id)}, ${sqlLit(n.type)}::public.notification_type, ${sqlLit(n.title)}, ${sqlLit(n.body)}, ${sqlLit(n.entity_type)}, ${entityIdExpr}, ${sqlLit(n.link)}, ${sqlLit(n.metadata ?? {})}, ${sqlLit(n.is_read)}, ${sqlTs(n.read_at)}, ${sqlTs(n.created_at)}) ON CONFLICT (id) DO NOTHING;`);
  }
  lines.push('');

  lines.push('  -- Leaderboard Snapshots');
  for (const ls of snapshots) {
    lines.push(`  INSERT INTO public.leaderboard_snapshots (id, period_type, period_key, scope_type, scope_value, user_id, rank_position, points, answers_count, best_answers_count, snapshot_at) VALUES (${sqlUuid(ls.id)}, ${sqlLit(ls.period_type)}::public.leaderboard_period_type, ${sqlLit(ls.period_key)}, ${sqlLit(ls.scope_type)}::public.leaderboard_scope_type, ${sqlLit(ls.scope_value)}, ${mapUserExpr(ls.user_id)}, ${sqlLit(ls.rank_position)}, ${sqlLit(ls.points)}, ${sqlLit(ls.answers_count)}, ${sqlLit(ls.best_answers_count)}, ${sqlTs(ls.snapshot_at)}) ON CONFLICT DO NOTHING;`);
  }
  lines.push('');

  lines.push('  -- Moderation Logs');
  for (const ml of modLogs) {
    const targetExpr = ml.target_type === 'user' || ml.target_type === 'profile' ? mapUserExpr(ml.target_id) : sqlUuid(ml.target_id);
    lines.push(`  INSERT INTO public.moderation_logs (id, actor_id, action, target_type, target_id, reason, metadata, created_at) VALUES (${sqlUuid(ml.id)}, ${mapUserExpr(ml.actor_id)}, ${sqlLit(ml.action)}, ${sqlLit(ml.target_type)}, ${targetExpr}, ${sqlLit(ml.reason)}, ${sqlLit(ml.metadata ?? {})}, ${sqlTs(ml.created_at)}) ON CONFLICT (id) DO NOTHING;`);
  }
  lines.push('');

  lines.push('  -- Refresh leaderboard snapshots after import');
  lines.push('  PERFORM public.refresh_leaderboard_snapshots();');
  lines.push('END $$;');
  lines.push('');
  lines.push('-- Re-enable custom app triggers');
  lines.push('ALTER TABLE public.profiles ENABLE TRIGGER trg_protect_profile_privileged_columns;');
  lines.push('ALTER TABLE public.profiles ENABLE TRIGGER trg_profiles_reputation_before;');
  lines.push('ALTER TABLE public.profiles ENABLE TRIGGER trg_profiles_rank_upgrade_after;');
  lines.push('ALTER TABLE public.questions ENABLE TRIGGER trg_questions_before_insert;');
  lines.push('ALTER TABLE public.questions ENABLE TRIGGER trg_questions_counters;');
  lines.push('ALTER TABLE public.answers ENABLE TRIGGER trg_answers_before_insert;');
  lines.push('ALTER TABLE public.answers ENABLE TRIGGER trg_answers_after_insert;');
  lines.push('ALTER TABLE public.answers ENABLE TRIGGER trg_answers_after_delete;');
  lines.push('ALTER TABLE public.votes ENABLE TRIGGER trg_votes_before_write;');
  lines.push('ALTER TABLE public.votes ENABLE TRIGGER trg_votes_after_write;');
  lines.push('ALTER TABLE public.follows ENABLE TRIGGER trg_follows_changes;');
  lines.push('ALTER TABLE public.messages ENABLE TRIGGER trg_messages_before_insert;');
  lines.push('ALTER TABLE public.messages ENABLE TRIGGER trg_messages_after_insert;');
  lines.push('ALTER TABLE public.reputation_transactions ENABLE TRIGGER trg_reputation_tx_coin_sync;');
  lines.push('');
  lines.push('COMMIT;');

  fs.writeFileSync(OUT_SQL, lines.join('\n') + '\n', 'utf8');
  console.log(`Generated ${OUT_SQL} (${lines.length} lines)`);
  await db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
