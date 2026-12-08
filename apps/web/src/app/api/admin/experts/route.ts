import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/admin-auth';
import { dispatchPushNotification } from '@/lib/push';

export async function GET() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;

    const { data, error } = await guard.adminClient
      .from('expert_applications')
      .select(
        '*, applicant:profiles!expert_applications_user_id_fkey(*), category:categories!expert_applications_category_id_fkey(*)'
      )
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ applications: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to list applications' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;

    const { applicationId, decision, notes = '' } = (await request.json()) as {
      applicationId: string;
      decision: 'approved' | 'rejected' | 'needs_more_info' | 'under_review';
      notes?: string;
    };

    const { data, error } = await guard.adminClient.rpc('review_expert_application', {
      p_application_id: applicationId,
      p_decision: decision,
      p_notes: notes,
      p_reviewer_id: guard.actorId,
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const { data: app } = await guard.adminClient
      .from('expert_applications')
      .select('user_id, headline')
      .eq('id', applicationId)
      .maybeSingle();

    if (app) {
      await dispatchPushNotification({
        recipientUserId: app.user_id,
        title: `Expert Verification: ${decision.replace('_', ' ')}`,
        body:
          decision === 'approved'
            ? `Congratulations! You are now a Verified Expert (${app.headline}).`
            : notes || 'Your expert verification status has been updated.',
      });
    }

    return NextResponse.json({ result: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to review expert application' },
      { status: 500 }
    );
  }
}
