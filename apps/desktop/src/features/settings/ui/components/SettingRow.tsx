import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import { sectionId } from './section-id';

type SettingRowProps = { title: string; hint?: string; children: ReactNode; htmlFor?: string };

export function SettingRow({ title, hint, children, htmlFor }: SettingRowProps) {
  return (
    <div className="flex flex-col items-start gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div className="min-w-0 sm:max-w-md">
        <label htmlFor={htmlFor} className="text-sm font-medium">
          {title}
        </label>
        {hint ? <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="max-w-full shrink-0">{children}</div>
    </div>
  );
}

export function SettingsSection({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <Card id={sectionId(title)} className="scroll-mt-20 gap-0 tile rounded-2xl py-0 ring-0">
      <CardHeader className="flex flex-row items-start gap-3 border-b px-5 py-4">
        {Icon ? (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
            <Icon className="size-[18px]" aria-hidden />
          </span>
        ) : null}
        <div className="min-w-0">
          <CardTitle className="text-base">
            <h2>{title}</h2>
          </CardTitle>
          {description ? (
            <CardDescription className="mt-1 max-w-prose">{description}</CardDescription>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="divide-y px-5">{children}</CardContent>
    </Card>
  );
}
