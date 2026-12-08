import React from 'react';
import { notFound } from 'next/navigation';
import { fetchProfileByUsername, fetchQuestionsFeed } from '@globalqa/supabase';
import {
  createServerSupabaseClient,
  getServerUserContext,
  isServerSupabaseConfigured,
} from '@/lib/supabase/server';
import { AppShell } from '@/components/ui/AppShell';
import { ProfileClient } from './ProfileClient';

export const dynamic = 'force-dynamic';

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;

  if (!isServerSupabaseConfigured()) {
    return (
      <AppShell>
        <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
          Configure Supabase credentials to view profiles.
        </div>
      </AppShell>
    );
  }

  const supabase = await createServerSupabaseClient();
  const { user } = await getServerUserContext();
  const { profile, badges, reputationHistory } = await fetchProfileByUsername(
    supabase,
    username
  );

  if (!profile) notFound();

  const questions = await fetchQuestionsFeed(supabase, {
    authorId: profile.id,
    limit: 20,
  });

  let initialFollowing = false;
  let initialBlocked = false;
  if (user && user.id !== profile.id) {
    const [{ data: f }, { data: b }] = await Promise.all([
      supabase
        .from('follows')
        .select('follower_id')
        .eq('follower_id', user.id)
        .eq('following_id', profile.id)
        .maybeSingle(),
      supabase
        .from('user_blocks')
        .select('blocker_id')
        .eq('blocker_id', user.id)
        .eq('blocked_id', profile.id)
        .maybeSingle(),
    ]);
    initialFollowing = Boolean(f);
    initialBlocked = Boolean(b);
  }

  return (
    <AppShell>
      <ProfileClient
        profile={profile}
        badges={badges}
        reputationHistory={reputationHistory}
        questions={questions}
        initialFollowing={initialFollowing}
        initialBlocked={initialBlocked}
      />
    </AppShell>
  );
}
