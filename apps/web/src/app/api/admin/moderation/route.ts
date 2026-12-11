import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/admin-auth';

export async function GET() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;
    const { adminClient } = guard;

    const [
      { data: reports },
      { data: appeals },
      { data: questions },
      { data: answers },
      { data: comments },
      { data: announcements },
    ] = await Promise.all([
      adminClient
        .from('reports')
        .select('*, reporter:profiles!reports_reporter_id_fkey(username, display_name)')
        .order('created_at', { ascending: false })
        .limit(80),
      adminClient
        .from('appeals')
        .select('*, appellant:profiles!appeals_user_id_fkey(username, display_name)')
        .order('created_at', { ascending: false })
        .limit(50),
      adminClient
        .from('questions')
        .select('id, title, status, is_solved, answers_count, vote_score, created_at, author:profiles!questions_author_id_fkey(username)')
        .order('created_at', { ascending: false })
        .limit(80),
      adminClient
        .from('answers')
        .select('id, question_id, body, is_removed, is_best_answer, helpful_count, vote_score, created_at, author:profiles!answers_author_id_fkey(username)')
        .order('created_at', { ascending: false })
        .limit(80),
      adminClient
        .from('comments')
        .select('id, answer_id, question_id, body, is_removed, is_helpful, created_at, author:profiles!comments_author_id_fkey(username)')
        .order('created_at', { ascending: false })
        .limit(80),
      adminClient
        .from('announcements')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    return NextResponse.json({
      reports: reports ?? [],
      appeals: appeals ?? [],
      questions: questions ?? [],
      answers: answers ?? [],
      comments: comments ?? [],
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
          resolved_at: status === 'reviewing' ? null : new Date().toISOString(),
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

      let updateErr: { message: string } | null = null;
      if (targetType === 'question') {
        const { error } = await adminClient
          .from('questions')
          .update({ status: remove ? 'removed' : 'open' })
          .eq('id', targetId);
        updateErr = error;
      } else if (targetType === 'answer') {
        const { error } = await adminClient
          .from('answers')
          .update({ is_removed: remove })
          .eq('id', targetId);
        updateErr = error;
      } else if (targetType === 'comment') {
        const { error } = await adminClient
          .from('comments')
          .update({ is_removed: remove })
          .eq('id', targetId);
        updateErr = error;
      }
      if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 400 });

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: remove ? `remove_${targetType}` : `restore_${targetType}`,
        target_type: targetType,
        target_id: targetId,
        reason,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'toggle_question_status') {
      const { questionId, status, reason = 'Staff status update' } = body as {
        questionId: string;
        status: 'open' | 'closed';
        reason?: string;
      };
      const { error } = await adminClient
        .from('questions')
        .update({
          status,
          closed_reason: status === 'closed' ? reason : null,
          closed_by: status === 'closed' ? actorId : null,
          closed_at: status === 'closed' ? new Date().toISOString() : null,
        })
        .eq('id', questionId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: `question_${status}`,
        target_type: 'question',
        target_id: questionId,
        reason,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'mark_answer_helpful') {
      const { answerId } = body as { answerId: string };
      const { data, error } = await adminClient.rpc('award_verified_helpful_bonus', {
        p_answer_id: answerId,
        p_marker_id: actorId,
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: Boolean(data) });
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

    if (action === 'toggle_announcement') {
      const { announcementId, isActive } = body as { announcementId: string; isActive: boolean };
      const { error } = await adminClient
        .from('announcements')
        .update({ is_active: isActive })
        .eq('id', announcementId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: isActive ? 'announcement_activated' : 'announcement_archived',
        target_type: 'announcement',
        target_id: announcementId,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'delete_announcement') {
      const { announcementId } = body as { announcementId: string };
      const { error } = await adminClient
        .from('announcements')
        .delete()
        .eq('id', announcementId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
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
