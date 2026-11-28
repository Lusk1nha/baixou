import { Outlet, useRouterState } from '@tanstack/react-router';
import { motion } from 'motion/react';

import { ease } from '@/shared/ui/ease';

import { CommandPalette } from './CommandPalette';
import { Navbar } from './Navbar';

export function AppShell() {
  // Top-level section, so moving between items of the list does not replay the page entrance.
  const section = useRouterState({ select: (s) => s.location.pathname.split('/')[1] ?? '' });

  return (
    <div className="relative h-dvh overflow-hidden">
      <div className="ambient-fade absolute inset-0 ambient" aria-hidden />
      <div className="relative flex h-full flex-col">
        <Navbar />
        <main className="min-h-0 flex-1 overflow-y-auto">
          <motion.div
            key={section}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease }}
            className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 sm:px-8 md:pt-8 md:pb-12"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
      <CommandPalette />
    </div>
  );
}
