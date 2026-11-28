import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

import { settingsStrings as s } from '../../strings';

const t = s.judge.guide;

/** A terminal command the person copies with one click. */
function Command({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    // If the system refuses the clipboard, the text is still selectable.
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-card py-1 pr-1 pl-3">
      <code className="min-w-0 flex-1 overflow-x-auto font-mono text-xs whitespace-nowrap">
        {text}
      </code>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={t.copy(text)}
        onClick={copy}
        className={cn(copied && 'text-status-ok')}
      >
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
      >
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-sm font-medium">{title}</p>
        {children}
      </div>
    </li>
  );
}

/** The three steps to get a local AI running, with the commands to copy (docs/SOURCES.md, "Where AI helps"). */
export function JudgeGuide() {
  return (
    <ol className="mt-3 space-y-4">
      <Step n={1} title={t.installTitle}>
        <Tabs defaultValue="arch">
          <TabsList>
            {t.systems.map((system) => (
              <TabsTrigger key={system.id} value={system.id}>
                {system.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {t.systems.map((system) => (
            <TabsContent key={system.id} value={system.id} className="space-y-1.5">
              <p className="text-xs text-muted-foreground">{system.note}</p>
              {system.commands.map((command) => (
                <Command key={command} text={command} />
              ))}
            </TabsContent>
          ))}
        </Tabs>
      </Step>
      <Step n={2} title={t.pullTitle}>
        <Command text={t.pullCommand} />
        <p className="text-xs text-muted-foreground">{t.pullNote}</p>
      </Step>
      <Step n={3} title={t.turnOnTitle}>
        <p className="text-xs text-muted-foreground">{t.turnOnNote}</p>
      </Step>
    </ol>
  );
}
