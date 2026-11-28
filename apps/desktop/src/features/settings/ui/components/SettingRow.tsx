import type { ReactNode } from 'react';

import { sectionId } from './section-id';

type SettingRowProps = { title: string; hint?: string; children: ReactNode; htmlFor?: string };

export function SettingRow({ title, hint, children, htmlFor }: SettingRowProps) {
  return (
    <div className="flex flex-col items-start gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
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
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={sectionId(title)} className="scroll-mt-6 tile px-5 pt-5 pb-2">
      <h2 className="font-medium">{title}</h2>
      {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      <div className="mt-2 divide-y">{children}</div>
    </section>
  );
}
