'use client';

import { Toaster as Sonner, type ToasterProps } from 'sonner';

import { useThemeStore } from '@/shared/state/theme';
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from 'lucide-react';

const Toaster = ({ ...props }: ToasterProps) => {
  // Adapted: reads our theme store instead of next-themes.
  const theme = useThemeStore((state) => state.theme);

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
        } as React.CSSProperties
      }
      // Above the phone's bottom bar.
      mobileOffset={{ bottom: 72, left: 12, right: 12 }}
      toastOptions={{
        classNames: {
          toast: 'cn-toast !shadow-lg',
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
