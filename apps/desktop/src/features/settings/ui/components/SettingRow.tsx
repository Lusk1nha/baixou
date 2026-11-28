import type { ReactNode } from 'react';

import { sectionId } from './section-id';

type SettingRowProps = { title: string; hint?: string; children: ReactNode; htmlFor?: string };

export function SettingRow({ title, hint, children, htmlFor }: SettingRowProps) {
  return (
    <div className="flex items-center justify-between gap-6 py-3.5">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="text-sm font-medium">
          {title}
        </label>
        {hint ? <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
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
