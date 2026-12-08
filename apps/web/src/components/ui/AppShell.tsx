import React from 'react';
import { Sidebar } from '@/components/ui/Sidebar';

export function AppShell({
  children,
  rightRail,
}: {
  children: React.ReactNode;
  rightRail?: React.ReactNode;
}) {
  return (
    <div className="max-w-7xl mx-auto px-4 py-6 flex gap-6 items-start">
      <Sidebar />
      <div className="flex-1 min-w-0">{children}</div>
      {rightRail && (
        <aside className="hidden xl:block w-80 shrink-0 space-y-5 sticky top-20 self-start">
          {rightRail}
        </aside>
      )}
    </div>
  );
}
