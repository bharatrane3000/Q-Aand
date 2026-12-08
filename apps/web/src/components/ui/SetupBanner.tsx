import React from 'react';
import { AlertTriangle } from 'lucide-react';

export function SetupBanner() {
  return (
    <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs">
      <div className="max-w-7xl mx-auto flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>
          <strong>Supabase environment not configured yet:</strong> Copy{' '}
          <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-black/30">.env.example</code> to{' '}
          <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-black/30">apps/web/.env.local</code>, add your
          free-tier Supabase URL &amp; keys, and push{' '}
          <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-black/30">supabase/migrations/*.sql</code>.
        </span>
      </div>
    </div>
  );
}
