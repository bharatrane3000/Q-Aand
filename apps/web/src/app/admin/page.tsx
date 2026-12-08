import React from 'react';
import { redirect } from 'next/navigation';
import { getServerUserContext } from '@/lib/supabase/server';
import { AdminDashboardClient } from './AdminDashboardClient';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const { user, configured } = await getServerUserContext();

  if (!configured) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 card-surface my-8 p-6 text-center text-sm text-[var(--text-muted)]">
        Configure Supabase credentials and push database migrations before accessing the Admin Dashboard.
      </div>
    );
  }

  if (!user) redirect('/login?next=/admin');
  if (user.role !== 'admin' && user.role !== 'moderator') {
    redirect('/feed');
  }

  return <AdminDashboardClient currentRole={user.role} />;
}
