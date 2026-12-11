import { NextResponse } from 'next/server';
import {
  createAdminClient,
  createServerSupabaseClient,
  hasServiceRoleKeyConfigured,
} from './supabase/server';

export async function requireStaff(requireFullAdmin = false): Promise<
  | {
      ok: true;
      actorId: string;
      role: 'admin' | 'moderator';
      hasServiceRole: boolean;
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

  const hasServiceRole = hasServiceRoleKeyConfigured();

  return {
    ok: true,
    actorId: user.id,
    role,
    hasServiceRole,
    // Fall back to the verified staff session client (protected by is_staff/is_admin RLS)
    // when SUPABASE_SERVICE_ROLE_KEY is not configured yet on Vercel.
    adminClient: hasServiceRole
      ? createAdminClient()
      : (supabase as unknown as ReturnType<typeof createAdminClient>),
  };
}
