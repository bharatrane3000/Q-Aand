import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/admin-auth';

export async function GET() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;
    const { adminClient } = guard;

    const [{ data: reports }, { data: appeals }, { data: questions }, { data: answers }, { data: announcements }] =
      await Promise.all([
        adminClient
          .from('reports')
          .select('*, reporter:profiles!reports_reporter_id_fkey(username, display_name)')
          .order('created_at', { ascending: false })
          .limit(60),
        adminClient
          .from('appeals')
          .select('*, appellant:profiles!appeals_user_id_fkey(username, display_name)')
          .order('created_at', { ascending: false })
          .limit(40),
        adminClient
          .from('questions')
          .select('id, title, status, answers_count, created_at, author:profiles!questions_author_id_fkey(username)')
          .order('created_at', { ascending: false })
          .limit(50),
        adminClient
          .from('answers')
          .select('id, question_id, body, is_removed, vote_score, created_at, author:profiles!answers_author_id_fkey(username)')
          .order('created_at', { ascending: false })
          .limit(50),
        adminClient
          .from('announcements')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(20),
      ]);

    return NextResponse.json({
      reports: reports ?? [],
      appeals: appeals ?? [],
      questions: questions ?? [],
      answers: answers ?? [],
      announcements: announcements ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load moderation queue' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;
    const { adminClient, actorId } = guard;

    const body = await request.json();
    const { action } = body as { action: string };

    if (action === 'resolve_report') {
      const { reportId, status, resolutionNotes = '' } = body as {
        reportId: string;
        status: 'reviewing' | 'resolved_action_taken' | 'dismissed';
        resolutionNotes?: string;
      };
      const { error } = await adminClient
        .from('reports')
        .update({
          status,
          resolved_by: actorId,
          resolution_notes: resolutionNotes,
          resolved_at: new Date().toISOString(),
        })
        .eq('id', reportId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: `report_${status}`,
        target_type: 'report',
        target_id: reportId,
        reason: resolutionNotes,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'moderate_content') {
      const { targetType, targetId, remove, reason = 'Policy moderation' } = body as {
        targetType: 'question' | 'answer' | 'comment';
        targetId: string;
        remove: boolean;
        reason?: string;
      };

      if (targetType === 'question') {
        await adminClient
          .from('questions')
          .update({ status: remove ? 'removed' : 'open' })
          .eq('id', targetId);
      } else if (targetType === 'answer') {
        await adminClient
          .from('answers')
          .update({ is_removed: remove })
          .eq('id', targetId);
      } else if (targetType === 'comment') {
        await adminClient
          .from('comments')
          .update({ is_removed: remove })
          .eq('id', targetId);
      }

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: remove ? `remove_${targetType}` : `restore_${targetType}`,
        target_type: targetType,
        target_id: targetId,
        reason,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'review_appeal') {
      const { appealId, decision, notes = '' } = body as {
        appealId: string;
        decision: 'approved' | 'rejected';
        notes?: string;
      };
      const { data: appeal, error } = await adminClient
        .from('appeals')
        .update({
          status: decision,
          reviewer_id: actorId,
          reviewer_notes: notes,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', appealId)
        .select()
        .single();
      if (error || !appeal) return NextResponse.json({ error: error?.message ?? 'Not found' }, { status: 400 });

      if (decision === 'approved') {
        await adminClient
          .from('users')
          .update({ account_status: 'active', suspension_reason: null, suspended_until: null })
          .eq('id', appeal.user_id);
      }

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: `appeal_${decision}`,
        target_type: 'appeal',
        target_id: appealId,
        reason: notes,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'create_announcement') {
      const { title, body: msgBody, severity = 'info' } = body as {
        title: string;
        body: string;
        severity?: 'info' | 'warning' | 'success';
      };
      const { error } = await adminClient.from('announcements').insert({
        author_id: actorId,
        title,
        body: msgBody,
        severity,
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: 'announcement_published',
        target_type: 'announcement',
        reason: title,
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Invalid moderation action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Moderation failed' },
      { status: 500 }
    );
  }
}
