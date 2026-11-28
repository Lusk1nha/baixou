import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  children?: ReactNode;
};

export function EmptyState({ icon: Icon, title, description, children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-5 flex size-12 items-center justify-center rounded-full border bg-muted/50 text-muted-foreground">
        <Icon className="size-5" aria-hidden />
      </div>
      <h2 className="text-lg font-medium tracking-tight">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>
      {children ? <div className="mt-6 w-full max-w-md">{children}</div> : null}
    </div>
  );
}
