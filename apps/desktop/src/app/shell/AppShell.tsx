import { Outlet } from '@tanstack/react-router';

import { CommandPalette } from './CommandPalette';
import { Sidebar } from './Sidebar';

export function AppShell() {
  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-4 pt-6 pb-24 sm:px-10 md:py-8">
          <Outlet />
        </div>
      </main>
      <CommandPalette />
    </div>
  );
}
