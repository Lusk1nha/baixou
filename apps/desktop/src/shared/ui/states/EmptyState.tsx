import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';

type EmptyStateProps = {
  icon: LucideIcon;
  /** Mascot picture shown instead of the icon, where there is room for it. */
  art?: string;
  title: string;
  description: string;
  children?: ReactNode;
};

export function EmptyState({ icon: Icon, art, title, description, children }: EmptyStateProps) {
  return (
    <Empty className="py-14">
      <EmptyHeader>
        {art ? (
          <img src={art} alt="" className="mb-3 h-40 w-auto select-none" draggable={false} />
        ) : (
          <EmptyMedia variant="icon" className="size-12 rounded-full border">
            <Icon className="size-5" aria-hidden />
          </EmptyMedia>
        )}
        <EmptyTitle className="text-lg font-medium tracking-tight">{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {children ? <EmptyContent className="max-w-md">{children}</EmptyContent> : null}
    </Empty>
  );
}
