import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabaseClient } from './supabase/server';

export async function requireStaff(requireFullAdmin = false): Promise<
  | {
      ok: true;
      actorId: string;
      role: 'admin' | 'moderator';
      adminClient: ReturnType<typeof createAdminClient>;
    }
  | { ok: false; response: NextResponse }
> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }

  const { data: userRecord } = await supabase
    .from('users')
    .select('role, account_status')
    .eq('id', user.id)
    .maybeSingle();

  if (!userRecord || userRecord.account_status !== 'active') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Active account required' }, { status: 403 }),
    };
  }

  const role = userRecord.role;
  if (requireFullAdmin && role !== 'admin') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Administrator privileges required' }, { status: 403 }),
    };
  }
  if (role !== 'admin' && role !== 'moderator') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Moderator or administrator privileges required' }, { status: 403 }),
    };
  }

  return {
    ok: true,
    actorId: user.id,
    role,
    adminClient: createAdminClient(),
  };
}
