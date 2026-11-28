import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { MotionConfig } from 'motion/react';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';

import { toast } from 'sonner';

import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { GatewayProvider } from './providers/GatewayProvider';
import { errorText } from '@/shared/i18n/strings';
import { syncPalette } from '@/shared/state/palette';
import { syncTheme } from '@/shared/state/theme';

import { LiveUpdates } from './providers/LiveUpdates';
import { router } from './router';

const Passthrough = ({ children }: { children: ReactNode }) => children;

/** `gate` wraps the screens (the welcome flow); it sits inside the providers because its steps use settings. */
export function App({
  gate: Gate = Passthrough,
}: {
  gate?: ComponentType<{ children: ReactNode }>;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
        // Every failed action says what happened in plain words; screens handle failed reads themselves.
        // (`meta.inlineError`: the screen shows the error next to the field instead).
        mutationCache: new MutationCache({
          onError: (error, _vars, _context, mutation) => {
            if (mutation.meta?.inlineError !== true) toast.error(errorText(error));
          },
        }),
      }),
  );

  useEffect(() => syncTheme(), []);
  useEffect(() => syncPalette(), []);

  return (
    <GatewayProvider>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <TooltipProvider>
            <LiveUpdates />
            <Gate>
              <RouterProvider router={router} />
            </Gate>
            <Toaster position="bottom-right" />
          </TooltipProvider>
        </MotionConfig>
      </QueryClientProvider>
    </GatewayProvider>
  );
}
