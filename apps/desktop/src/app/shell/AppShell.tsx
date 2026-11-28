import { Outlet, useRouterState } from '@tanstack/react-router';
import { motion } from 'motion/react';

import { ease } from '@/shared/ui/ease';

import { CommandPalette } from './CommandPalette';
import { Topbar } from './Topbar';
import { UpdateBanner } from './UpdateBanner';

export function AppShell() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  // The list is a workbench that fills the window and scrolls inside its panels; other screens scroll as pages.
  const workbench = path === '/';

  return (
    <div className="relative h-dvh overflow-hidden">
      <div className="ambient-fade absolute inset-0 ambient" aria-hidden />
      <div className="relative flex h-full flex-col">
        <Topbar />
        <UpdateBanner />
        <main
          className={
            workbench ? 'min-h-0 min-w-0 flex-1' : 'min-h-0 min-w-0 flex-1 overflow-y-auto'
          }
        >
          <motion.div
            key={workbench ? 'workbench' : (path.split('/')[1] ?? '')}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease }}
            className={
              workbench
                ? 'h-full'
                : 'mx-auto w-full max-w-5xl px-4 pt-6 pb-28 sm:px-8 md:pt-8 md:pb-12'
            }
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
      <CommandPalette />
    </div>
  );
}
