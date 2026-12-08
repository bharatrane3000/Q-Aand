import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Answer,
  Category,
  LeaderboardEntry,
  LeaderboardPeriod,
  LeaderboardScope,
  NotificationItem,
  Profile,
  Question,
  ReputationTransaction,
  Tag,
} from '@globalqa/shared';

export type FeedSort = 'latest' | 'popular' | 'unanswered' | 'solved' | 'trending';

export interface QuestionFeedOptions {
  sort?: FeedSort;
  categorySlug?: string;
  tagSlug?: string;
  search?: string;
  limit?: number;
  offset?: number;
  authorId?: string;
}

export async function fetchCategories(client: SupabaseClient, includeInactive = false): Promise<Category[]> {
  let query = client.from('categories').select('*').order('sort_order', { ascending: true });
  if (!includeInactive) {
    query = query.eq('is_active', true);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Category[];
}

export async function fetchQuestionsFeed(
  client: SupabaseClient,
  opts: QuestionFeedOptions = {}
): Promise<Question[]> {
  const { sort = 'latest', categorySlug, search, limit = 20, offset = 0, authorId } = opts;

  let categoryId: string | undefined;
  if (categorySlug && categorySlug !== 'all') {
    const { data: cat } = await client
      .from('categories')
      .select('id')
      .eq('slug', categorySlug)
      .maybeSingle();
    if (!cat) return [];
    categoryId = cat.id;
  }

  let query = client
    .from('questions')
    .select(
      `
      *,
      author:profiles!questions_author_id_fkey(*),
      category:categories!questions_category_id_fkey(*),
      question_tags(tag:tags(*))
    `
    )
    .neq('status', 'removed')
    .range(offset, offset + limit - 1);

  if (categoryId) query = query.eq('category_id', categoryId);
  if (authorId) query = query.eq('author_id', authorId);
  if (search && search.trim().length > 0) {
    const term = search.trim();
    query = query.or(`title.ilike.%${term}%,body.ilike.%${term}%`);
  }

  if (sort === 'unanswered') {
    query = query.eq('answers_count', 0).eq('status', 'open').order('created_at', { ascending: false });
  } else if (sort === 'solved') {
    query = query.eq('is_solved', true).order('solved_at', { ascending: false });
  } else if (sort === 'popular') {
    query = query.order('vote_score', { ascending: false }).order('answers_count', { ascending: false });
  } else if (sort === 'trending') {
    query = query.order('answers_count', { ascending: false }).order('views_count', { ascending: false });
  } else {
    query = query.order('created_at', { ascending: false });
  }

  const { data, error } = await query;
  if (error) throw error;

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const qt = (row.question_tags as Array<{ tag: Tag }> | undefined) ?? [];
    return {
      ...(row as unknown as Question),
      tags: qt.map((x) => x.tag).filter(Boolean),
    };
  });
}

export type AnswerSort = 'helpful' | 'votes' | 'latest';

export async function fetchQuestionDetail(
  client: SupabaseClient,
  questionIdOrSlug: string,
  answerSort: AnswerSort = 'helpful'
): Promise<{ question: Question | null; answers: Answer[] }> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    questionIdOrSlug
  );

  let qQuery = client
    .from('questions')
    .select(
      `
      *,
      author:profiles!questions_author_id_fkey(*),
      category:categories!questions_category_id_fkey(*),
      question_tags(tag:tags(*))
    `
    )
    .neq('status', 'removed');

  qQuery = isUuid ? qQuery.eq('id', questionIdOrSlug) : qQuery.eq('slug', questionIdOrSlug);

  const { data: qData, error: qError } = await qQuery.maybeSingle();
  if (qError) throw qError;
  if (!qData) return { question: null, answers: [] };

  const qt = ((qData as Record<string, unknown>).question_tags as Array<{ tag: Tag }> | undefined) ?? [];
  const question: Question = {
    ...(qData as unknown as Question),
    tags: qt.map((x) => x.tag).filter(Boolean),
  };

  let aQuery = client
    .from('answers')
    .select(
      `
      *,
      author:profiles!answers_author_id_fkey(*),
      comments:comments(*, author:profiles!comments_author_id_fkey(*))
    `
    )
    .eq('question_id', question.id)
    .eq('is_removed', false)
    .order('is_best_answer', { ascending: false });

  if (answerSort === 'latest') {
    aQuery = aQuery.order('created_at', { ascending: false });
  } else if (answerSort === 'votes') {
    aQuery = aQuery.order('vote_score', { ascending: false }).order('created_at', { ascending: true });
  } else {
    aQuery = aQuery
      .order('helpful_count', { ascending: false })
      .order('vote_score', { ascending: false })
      .order('created_at', { ascending: true });
  }

  const { data: aData, error: aError } = await aQuery;
  if (aError) throw aError;

  return {
    question,
    answers: (aData ?? []) as Answer[],
  };
}

export async function fetchLeaderboard(
  client: SupabaseClient,
  period: LeaderboardPeriod = 'all_time',
  scope: LeaderboardScope = 'global',
  scopeValue = 'all',
  limit = 50
): Promise<LeaderboardEntry[]> {
  const { data, error } = await client.rpc('get_leaderboard', {
    p_period: period,
    p_scope: scope,
    p_scope_value: scopeValue,
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []) as LeaderboardEntry[];
}

export async function fetchProfileByUsername(
  client: SupabaseClient,
  username: string
): Promise<{
  profile: Profile | null;
  badges: Array<{ id: string; award_reason: string; awarded_at: string; badge: Record<string, unknown> }>;
  reputationHistory: ReputationTransaction[];
}> {
  const { data: profile, error } = await client
    .from('profiles')
    .select('*')
    .eq('username', username)
    .maybeSingle();

  if (error) throw error;
  if (!profile) return { profile: null, badges: [], reputationHistory: [] };

  const [{ data: badges }, { data: rep }] = await Promise.all([
    client
      .from('user_badges')
      .select('id, award_reason, awarded_at, badge:badges(*)')
      .eq('user_id', profile.id)
      .order('awarded_at', { ascending: false }),
    client
      .from('reputation_transactions')
      .select('*')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  return {
    profile: profile as Profile,
    badges: (badges ?? []) as unknown as Array<{
      id: string;
      award_reason: string;
      awarded_at: string;
      badge: Record<string, unknown>;
    }>,
    reputationHistory: (rep ?? []) as ReputationTransaction[],
  };
}

export async function fetchNotifications(
  client: SupabaseClient,
  userId: string,
  limit = 40
): Promise<NotificationItem[]> {
  const { data, error } = await client
    .from('notifications')
    .select('*, actor:profiles!notifications_actor_id_fkey(*)')
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as NotificationItem[];
}
