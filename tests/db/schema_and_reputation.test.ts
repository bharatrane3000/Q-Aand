import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import fs from 'node:fs';
import path from 'node:path';

let db: PGlite;

const USER_ALICE = '11111111-1111-1111-1111-111111111111';
const USER_BOB = '22222222-2222-2222-2222-222222222222';
const USER_CAROL = '33333333-3333-3333-3333-333333333333';
const USER_ADMIN = '99999999-9999-9999-9999-999999999999';

async function setAuthUid(uid: string | null) {
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false)`, [uid ?? '']);
}

describe('PostgreSQL Schema, Reputation Engine, Ranks, Expert Verification & Leaderboards', () => {
  beforeAll(async () => {
    db = new PGlite({
      extensions: { pgcrypto, pg_trgm },
    });

    // Bootstrap minimal Supabase auth & storage mock primitives so migrations run verbatim
    await db.exec(`
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE TABLE IF NOT EXISTS auth.users (
        id UUID PRIMARY KEY,
        email TEXT UNIQUE,
        email_confirmed_at TIMESTAMPTZ,
        last_sign_in_at TIMESTAMPTZ,
        raw_user_meta_data JSONB DEFAULT '{}'::jsonb
      );
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID
      LANGUAGE sql STABLE AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID;
      $$;

      DO $$ BEGIN
        CREATE ROLE authenticated NOLOGIN;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        CREATE ROLE anon NOLOGIN;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    const migrationsDir = path.resolve(process.cwd(), 'supabase', 'migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await db.exec(sql);
    }

    // Seed auth users (triggers should create public.users & public.profiles automatically)
    await db.exec(`
      INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
        ('${USER_ALICE}', 'alice@example.com', NOW(), '{"username":"alice","display_name":"Alice Dev","country":"India","preferred_language":"en"}'::jsonb),
        ('${USER_BOB}', 'bob@example.com', NOW(), '{"username":"bob","display_name":"Bob Solver","country":"USA","preferred_language":"en"}'::jsonb),
        ('${USER_CAROL}', 'carol@example.com', NOW(), '{"username":"carol","display_name":"Carol Reviewer","country":"India","preferred_language":"hi"}'::jsonb),
        ('${USER_ADMIN}', 'admin@example.com', NOW(), '{"username":"sysadmin","display_name":"Platform Admin","country":"Global"}'::jsonb);
      UPDATE public.users SET role = 'admin' WHERE id = '${USER_ADMIN}';
    `);
  });

  afterAll(async () => {
    await db.close();
  });

  it('provisions all 15 categories, 9 badges, platform settings, and synced user profiles', async () => {
    const cats = await db.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM public.categories');
    expect(Number(cats.rows[0].count)).toBe(15);

    const badges = await db.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM public.badges');
    expect(Number(badges.rows[0].count)).toBe(9);

    const profiles = await db.query<{ id: string; username: string; rank_level: string; contribution_tier: string }>(
      'SELECT id, username, rank_level, contribution_tier FROM public.profiles ORDER BY username'
    );
    expect(profiles.rows).toHaveLength(4);
    expect(profiles.rows[0].rank_level).toBe('Bronze Helper');
    expect(profiles.rows[0].contribution_tier).toBe('normal_member');
  });

  it('prevents self-voting and duplicate upvote rewards, and awards +2/+10/+50/+3/+15 accurately', async () => {
    const catRes = await db.query<{ id: string }>("SELECT id FROM public.categories WHERE slug = 'programming'");
    const catId = catRes.rows[0].id;

    // Alice asks a question
    const qRes = await db.query<{ id: string }>(
      `INSERT INTO public.questions (author_id, category_id, title, slug, body)
       VALUES ($1, $2, 'How to prevent SQL injection in Postgres?', 'how-to-prevent-sql-injection-1',
       'I want to make sure all database queries in Node.js and PostgreSQL use safe parameterized inputs.')
       RETURNING id`,
      [USER_ALICE, catId]
    );
    const questionId = qRes.rows[0].id;

    // Bob submits an answer -> +2 reputation & First Light badge
    const aRes = await db.query<{ id: string }>(
      `INSERT INTO public.answers (question_id, author_id, body)
       VALUES ($1, $2, 'Always use parameterized queries ($1, $2) instead of string concatenation in SQL.')
       RETURNING id`,
      [questionId, USER_BOB]
    );
    const answerId = aRes.rows[0].id;

    let bobRep = await db.query<{ reputation_points: number }>('SELECT reputation_points FROM public.profiles WHERE id = $1', [USER_BOB]);
    expect(bobRep.rows[0].reputation_points).toBe(2);

    // Bob cannot vote on his own answer
    await expect(
      db.query(`INSERT INTO public.votes (user_id, target_type, target_id, value) VALUES ($1, 'answer', $2, 1)`, [USER_BOB, answerId])
    ).rejects.toThrow(/Self-voting/i);

    // Alice upvotes Bob's answer -> +10 reputation (total 12)
    await db.query(`INSERT INTO public.votes (user_id, target_type, target_id, value) VALUES ($1, 'answer', $2, 1)`, [USER_ALICE, answerId]);
    bobRep = await db.query<{ reputation_points: number }>('SELECT reputation_points FROM public.profiles WHERE id = $1', [USER_BOB]);
    expect(bobRep.rows[0].reputation_points).toBe(12);

    // Alice removes upvote and re-upvotes -> net should stay 12 (never +22!)
    await db.query(`DELETE FROM public.votes WHERE user_id = $1 AND target_type = 'answer' AND target_id = $2`, [USER_ALICE, answerId]);
    bobRep = await db.query<{ reputation_points: number }>('SELECT reputation_points FROM public.profiles WHERE id = $1', [USER_BOB]);
    expect(bobRep.rows[0].reputation_points).toBe(2);

    await db.query(`INSERT INTO public.votes (user_id, target_type, target_id, value) VALUES ($1, 'answer', $2, 1)`, [USER_ALICE, answerId]);
    bobRep = await db.query<{ reputation_points: number }>('SELECT reputation_points FROM public.profiles WHERE id = $1', [USER_BOB]);
    expect(bobRep.rows[0].reputation_points).toBe(12);

    // Alice selects Bob's answer as Best Answer -> +50 reputation (total 62), marks question solved
    await setAuthUid(USER_ALICE);
    await db.query(`SELECT public.select_best_answer($1, $2, $3)`, [questionId, answerId, USER_ALICE]);

    bobRep = await db.query<{ reputation_points: number }>('SELECT reputation_points FROM public.profiles WHERE id = $1', [USER_BOB]);
    expect(bobRep.rows[0].reputation_points).toBe(62);

    const qStatus = await db.query<{ is_solved: boolean; status: string }>('SELECT is_solved, status FROM public.questions WHERE id = $1', [questionId]);
    expect(qStatus.rows[0].is_solved).toBe(true);
    expect(qStatus.rows[0].status).toBe('solved');

    // Carol posts a comment on Bob's answer; Alice marks it helpful -> Carol gets +3
    const cRes = await db.query<{ id: string }>(
      `INSERT INTO public.comments (answer_id, question_id, author_id, body)
       VALUES ($1, $2, $3, 'Also remember to enforce strict schema validation with Zod.')
       RETURNING id`,
      [answerId, questionId, USER_CAROL]
    );
    const commentId = cRes.rows[0].id;

    await setAuthUid(USER_ALICE);
    await db.query(`SELECT public.mark_comment_helpful($1, $2)`, [commentId, USER_ALICE]);
    // Calling mark_comment_helpful again by another user should NOT duplicate +3
    await setAuthUid(USER_BOB);
    await db.query(`SELECT public.mark_comment_helpful($1, $2)`, [commentId, USER_BOB]);

    const carolRep = await db.query<{ reputation_points: number }>('SELECT reputation_points FROM public.profiles WHERE id = $1', [USER_CAROL]);
    expect(carolRep.rows[0].reputation_points).toBe(3);

    // Admin awards Verified Helpful Bonus on Bob's answer -> +15 (total 77), deduplicated!
    await setAuthUid(USER_ADMIN);
    await db.query(`SELECT public.award_verified_helpful_bonus($1, $2)`, [answerId, USER_ADMIN]);
    bobRep = await db.query<{ reputation_points: number }>('SELECT reputation_points FROM public.profiles WHERE id = $1', [USER_BOB]);
    expect(bobRep.rows[0].reputation_points).toBe(77);
  });

  it('upgrades ranks automatically and never auto-promotes high-reputation users to verified_expert', async () => {
    // Award Bob +450 pts -> 527 total -> Silver Helper & experienced_contributor, NOT verified_expert!
    await db.query(
      `SELECT public.apply_reputation_event($1, $2, 'admin_adjustment', 450, 'admin', $2, 'test-rank-silver', 'Community recognition')`,
      [USER_BOB, USER_ADMIN]
    );

    let bob = await db.query<{ reputation_points: number; rank_level: string; contribution_tier: string }>(
      'SELECT reputation_points, rank_level, contribution_tier FROM public.profiles WHERE id = $1',
      [USER_BOB]
    );
    expect(bob.rows[0].reputation_points).toBe(527);
    expect(bob.rows[0].rank_level).toBe('Silver Helper');
    expect(bob.rows[0].contribution_tier).toBe('experienced_contributor');

    // Award +9500 -> 10,027 total -> Legend Helper, still NOT verified_expert!
    await db.query(
      `SELECT public.apply_reputation_event($1, $2, 'admin_adjustment', 9500, 'admin', $2, 'test-rank-legend', 'Milestone')`,
      [USER_BOB, USER_ADMIN]
    );
    bob = await db.query<{ reputation_points: number; rank_level: string; contribution_tier: string }>(
      'SELECT reputation_points, rank_level, contribution_tier FROM public.profiles WHERE id = $1',
      [USER_BOB]
    );
    expect(bob.rows[0].rank_level).toBe('Legend Helper');
    expect(bob.rows[0].contribution_tier).toBe('experienced_contributor');

    // Rank upgrade notification should have been generated
    const notifs = await db.query<{ type: string; title: string }>(
      "SELECT type, title FROM public.notifications WHERE recipient_id = $1 AND type = 'rank_upgrade'",
      [USER_BOB]
    );
    expect(notifs.rows.length).toBeGreaterThanOrEqual(2);
  });

  it('supports expert verification review workflow and leaderboard queries/snapshots', async () => {
    const catRes = await db.query<{ id: string }>("SELECT id FROM public.categories WHERE slug = 'programming'");
    const catId = catRes.rows[0].id;

    // Carol applies for Verified Expert
    const appRes = await db.query<{ id: string }>(
      `INSERT INTO public.expert_applications (user_id, category_id, full_legal_name, headline, credentials_summary, years_experience)
       VALUES ($1, $2, 'Carol Reviewer', 'Senior Security Engineer', '10+ years securing PostgreSQL & cloud web systems in production.', 10)
       RETURNING id`,
      [USER_CAROL, catId]
    );
    const appId = appRes.rows[0].id;

    // Non-admin cannot approve
    await setAuthUid(USER_CAROL);
    await expect(
      db.query(`SELECT public.review_expert_application($1, 'approved', 'self approve', $2)`, [appId, USER_CAROL])
    ).rejects.toThrow(/administrators or moderators/i);

    // Admin approves
    await setAuthUid(USER_ADMIN);
    await db.query(`SELECT public.review_expert_application($1, 'approved', 'Verified credentials', $2)`, [appId, USER_ADMIN]);

    const carol = await db.query<{ contribution_tier: string }>(
      'SELECT contribution_tier FROM public.profiles WHERE id = $1',
      [USER_CAROL]
    );
    expect(carol.rows[0].contribution_tier).toBe('verified_expert');

    // Query Global, Weekly, Experts, Country, and Problem Solvers leaderboards
    const globalLb = await db.query<{ user_id: string }>(`SELECT user_id FROM public.get_leaderboard('all_time', 'global', 'all', 10)`);
    expect(globalLb.rows[0].user_id).toBe(USER_BOB);

    const expertsLb = await db.query<{ user_id: string }>(`SELECT user_id FROM public.get_leaderboard('all_time', 'experts', 'all', 10)`);
    expect(expertsLb.rows.map((r) => r.user_id)).toContain(USER_CAROL);
    expect(expertsLb.rows.map((r) => r.user_id)).not.toContain(USER_BOB);

    const indiaLb = await db.query<{ user_id: string }>(`SELECT user_id FROM public.get_leaderboard('all_time', 'country', 'India', 10)`);
    expect(indiaLb.rows.length).toBeGreaterThanOrEqual(2);

    // Refresh weekly snapshot
    const snapCount = await db.query<{ refresh_leaderboard_snapshots: number }>(`SELECT public.refresh_leaderboard_snapshots('weekly')`);
    expect(snapCount.rows[0].refresh_leaderboard_snapshots).toBeGreaterThanOrEqual(2);

    // Similar question suggestion test
    const similar = await db.query<{ title: string }>(`SELECT title FROM public.suggest_similar_questions('prevent sql injection postgres', 5)`);
    expect(similar.rows.length).toBeGreaterThanOrEqual(1);
  });

  it('enforces blocking in private messages and single-vote polls', async () => {
    // Alice blocks Carol
    await db.query(`INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES ($1, $2)`, [USER_ALICE, USER_CAROL]);

    // Carol cannot send message to Alice
    await expect(
      db.query(`INSERT INTO public.messages (sender_id, recipient_id, body) VALUES ($1, $2, 'Hello!')`, [USER_CAROL, USER_ALICE])
    ).rejects.toThrow(/blocked/i);

    // Poll test
    const pollRes = await db.query<{ id: string }>(
      `INSERT INTO public.polls (author_id, prompt) VALUES ($1, 'Preferred backend language?') RETURNING id`,
      [USER_ADMIN]
    );
    const pollId = pollRes.rows[0].id;
    const optRes = await db.query<{ id: string }>(
      `INSERT INTO public.poll_options (poll_id, label, sort_order) VALUES ($1, 'TypeScript', 1), ($1, 'Python', 2) RETURNING id`,
      [pollId]
    );
    const opt1 = optRes.rows[0].id;

    await setAuthUid(USER_ALICE);
    await db.query(`SELECT public.cast_poll_vote($1, $2, $3)`, [pollId, opt1, USER_ALICE]);
    await expect(db.query(`SELECT public.cast_poll_vote($1, $2, $3)`, [pollId, opt1, USER_ALICE])).rejects.toThrow(/already voted/i);
  });

  it('blocks direct client reputation tampering and applies penalties cleanly without negative balance', async () => {
    // Switch role to 'authenticated' with Alice's UID and verify protect_profile_privileged_columns strips forged reputation/tier edits
    await db.exec(`GRANT USAGE ON SCHEMA public TO authenticated; GRANT SELECT, UPDATE ON public.profiles TO authenticated;`);
    await setAuthUid(USER_ALICE);
    await db.exec(`SET LOCAL ROLE authenticated; UPDATE public.profiles SET reputation_points = 999999, contribution_tier = 'verified_expert', bio = 'Updated safely' WHERE id = '${USER_ALICE}'; RESET ROLE;`);

    const alice = await db.query<{ reputation_points: number; contribution_tier: string; bio: string }>(
      'SELECT reputation_points, contribution_tier, bio FROM public.profiles WHERE id = $1',
      [USER_ALICE]
    );
    expect(alice.rows[0].reputation_points).toBe(0);
    expect(alice.rows[0].contribution_tier).toBe('normal_member');
    expect(alice.rows[0].bio).toBe('Updated safely');

    // Penalty deduction floors at 0 and records audit transaction
    await db.query(
      `SELECT public.apply_reputation_event($1, $2, 'penalty_spam', -50, 'moderation', $2, 'penalty-test-1', 'Confirmed spam test')`,
      [USER_ALICE, USER_ADMIN]
    );
    const aliceAfter = await db.query<{ reputation_points: number }>('SELECT reputation_points FROM public.profiles WHERE id = $1', [USER_ALICE]);
    expect(aliceAfter.rows[0].reputation_points).toBe(0);

    const txRes = await db.query<{ event_type: string; points_delta: number }>(
      `SELECT event_type, points_delta FROM public.reputation_transactions WHERE dedupe_key = 'penalty-test-1'`
    );
    expect(txRes.rows[0].event_type).toBe('penalty_spam');
    expect(txRes.rows[0].points_delta).toBe(-50);
  });

  it('enforces PostgREST profile FKs and blocks authenticated RPC abuse & actor impersonation', async () => {
    // 1. Verify PostgREST-named FKs directly point to public.profiles(id)
    const fks = await db.query<{ conname: string; target_table: string }>(
      `SELECT c.conname, c.confrelid::regclass::text AS target_table
       FROM pg_constraint c
       WHERE c.conname IN (
         'questions_author_id_fkey',
         'answers_author_id_fkey',
         'comments_author_id_fkey',
         'notifications_actor_id_fkey',
         'messages_sender_id_fkey',
         'messages_recipient_id_fkey'
       )
       ORDER BY c.conname`
    );
    expect(fks.rows).toHaveLength(6);
    for (const fk of fks.rows) {
      expect(fk.target_table).toBe('profiles');
    }

    // 2. Verify authenticated role cannot invoke apply_reputation_event directly
    await setAuthUid(USER_ALICE);
    await expect(
      db.exec(
        `SET LOCAL ROLE authenticated; SELECT public.apply_reputation_event('${USER_ALICE}', '${USER_ALICE}', 'admin_adjustment', 9999, 'hack', '${USER_ALICE}', NULL, 'forged'); RESET ROLE;`
      )
    ).rejects.toThrow(/permission denied/i);

    // 3. Verify authenticated user cannot impersonate another actor in select_best_answer
    const q = await db.query<{ id: string }>('SELECT id FROM public.questions LIMIT 1');
    const a = await db.query<{ id: string }>('SELECT id FROM public.answers LIMIT 1');
    await setAuthUid(USER_CAROL);
    await expect(
      db.query(`SELECT public.select_best_answer($1, $2, $3)`, [q.rows[0].id, a.rows[0].id, USER_ALICE])
    ).rejects.toThrow(/mismatch/i);
  });

  it('syncs Helper Coins 1:1 with reputation, enforces Store purchases without lowering rank, pays Question Bounties, and refunds rejected redemptions', async () => {
    // 1. Verify direct coin_balance/skin spoofing is blocked cleanly
    await setAuthUid(USER_CAROL);
    await db.exec(
      `SET LOCAL ROLE authenticated; UPDATE public.profiles SET coin_balance = 99999, equipped_card_skin = 'skin-royal-dragon' WHERE id = '${USER_CAROL}'; RESET ROLE;`
    );
    let carol = await db.query<{
      coin_balance: number;
      reputation_points: number;
      equipped_card_skin: string | null;
      rank_level: string;
    }>('SELECT coin_balance, reputation_points, equipped_card_skin, rank_level FROM public.profiles WHERE id = $1', [
      USER_CAROL,
    ]);
    expect(carol.rows[0].coin_balance).toBe(3);
    expect(carol.rows[0].equipped_card_skin).toBeNull();

    // 2. Grant 600 reputation -> Carol reaches Silver Helper (603) and earns +600 Helper Coins automatically (603)
    await setAuthUid(null);
    await db.query(
      `SELECT public.apply_reputation_event($1, $2, 'admin_adjustment', 600, 'test', $2, 'coins-sync-carol', 'Grant silver threshold')`,
      [USER_CAROL, USER_ADMIN]
    );
    carol = await db.query(
      'SELECT coin_balance, reputation_points, equipped_card_skin, rank_level FROM public.profiles WHERE id = $1',
      [USER_CAROL]
    );
    expect(carol.rows[0].rank_level).toBe('Silver Helper');
    expect(carol.rows[0].reputation_points).toBe(603);
    expect(carol.rows[0].coin_balance).toBe(603);

    // 3. Carol buys Cyber Neon Shield Skin (250 Coins, Silver+ required) -> Rank stays Silver (603 rep), Coins drop to 353!
    const skinItem = await db.query<{ id: string }>(
      `SELECT id FROM public.store_items WHERE slug = 'skin-cyber-neon'`
    );
    await setAuthUid(USER_CAROL);
    await db.query(`SELECT public.purchase_store_item($1, '{}'::jsonb, $2)`, [
      skinItem.rows[0].id,
      USER_CAROL,
    ]);
    carol = await db.query(
      'SELECT coin_balance, reputation_points, equipped_card_skin, rank_level FROM public.profiles WHERE id = $1',
      [USER_CAROL]
    );
    expect(carol.rows[0].coin_balance).toBe(353);
    expect(carol.rows[0].reputation_points).toBe(603);
    expect(carol.rows[0].rank_level).toBe('Silver Helper');
    expect(carol.rows[0].equipped_card_skin).toBe('skin-cyber-neon');

    // 4. Alice cannot purchase a Silver+ coupon both because Bronze rank and recent spam penalty
    const couponItem = await db.query<{ id: string }>(
      `SELECT id FROM public.store_items WHERE slug = 'coupon-cloud-devtools'`
    );
    await setAuthUid(USER_ALICE);
    await expect(
      db.query(`SELECT public.purchase_store_item($1, '{}'::jsonb, $2)`, [
        couponItem.rows[0].id,
        USER_ALICE,
      ])
    ).rejects.toThrow(/Silver Helper/i);

    // 5. Carol attaches a +100 Coin Bounty on an open question and Bob wins it via select_best_answer
    const cat = await db.query<{ id: string }>(
      `SELECT id FROM public.categories WHERE slug = 'programming'`
    );
    await setAuthUid(USER_CAROL);
    const bountyQ = await db.query<{ id: string }>(
      `INSERT INTO public.questions (author_id, category_id, title, slug, body)
       VALUES ($1, $2, 'Need clean PostgreSQL atomic wallet design with bounty?', 'bounty-wallet-q-test',
       'How do we pay bounties atomically when a Best Answer gets selected in PostgreSQL?')
       RETURNING id`,
      [USER_CAROL, cat.rows[0].id]
    );
    const bqId = bountyQ.rows[0].id;
    await db.query(`SELECT public.add_question_bounty($1, 100, $2)`, [bqId, USER_CAROL]);

    carol = await db.query(
      'SELECT coin_balance, reputation_points, equipped_card_skin, rank_level FROM public.profiles WHERE id = $1',
      [USER_CAROL]
    );
    expect(carol.rows[0].coin_balance).toBe(253);

    await setAuthUid(USER_BOB);
    const bobBefore = await db.query<{ coin_balance: number }>(
      'SELECT coin_balance FROM public.profiles WHERE id = $1',
      [USER_BOB]
    );
    const bobAns = await db.query<{ id: string }>(
      `INSERT INTO public.answers (question_id, author_id, body)
       VALUES ($1, $2, 'Use FOR UPDATE row locking inside a SECURITY DEFINER function triggered by best answer.')
       RETURNING id`,
      [bqId, USER_BOB]
    );

    await setAuthUid(USER_CAROL);
    await db.query(`SELECT public.select_best_answer($1, $2, $3)`, [
      bqId,
      bobAns.rows[0].id,
      USER_CAROL,
    ]);

    const bobAfter = await db.query<{ coin_balance: number }>(
      'SELECT coin_balance FROM public.profiles WHERE id = $1',
      [USER_BOB]
    );
    // +2 (answer submitted) + 50 (best answer rep->coin) + 100 (bounty reward) = +152 coins!
    expect(bobAfter.rows[0].coin_balance - bobBefore.rows[0].coin_balance).toBe(152);

    // 6. Redemption rejection refunds coins back to Bob
    await setAuthUid(USER_BOB);
    const redRes = await db.query<{ purchase_store_item: { redemption_id: string } }>(
      `SELECT public.purchase_store_item($1, '{}'::jsonb, $2)`,
      [couponItem.rows[0].id, USER_BOB]
    );
    const redemptionId = redRes.rows[0].purchase_store_item.redemption_id;
    const bobAfterBuy = await db.query<{ coin_balance: number }>(
      'SELECT coin_balance FROM public.profiles WHERE id = $1',
      [USER_BOB]
    );
    expect(bobAfterBuy.rows[0].coin_balance).toBe(bobAfter.rows[0].coin_balance - 600);

    await setAuthUid(null);
    await db.query(
      `SELECT public.review_store_redemption($1, 'rejected', NULL, 'Out of regional codes', $2)`,
      [redemptionId, USER_ADMIN]
    );
    const bobAfterRefund = await db.query<{ coin_balance: number }>(
      'SELECT coin_balance FROM public.profiles WHERE id = $1',
      [USER_BOB]
    );
    expect(bobAfterRefund.rows[0].coin_balance).toBe(bobAfter.rows[0].coin_balance);
  });
});
