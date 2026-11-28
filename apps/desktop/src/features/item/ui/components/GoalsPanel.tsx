import { BellRing, PackageCheck, Plus, Target, TrendingDown, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { formatMoney } from '@/shared/format/format';
import { type AlertRule, type Money, parseMoney } from '@/domain';

import { useUpdateRules } from '../../application/item-queries';
import { itemStrings as s } from '../../strings';

const icons: Record<AlertRule['kind'], LucideIcon> = {
  below_target: Target,
  drop_percent: TrendingDown,
  new_low: BellRing,
  back_in_stock: PackageCheck,
};

function ruleLabel(rule: AlertRule): string {
  switch (rule.kind) {
    case 'below_target':
      return s.goals.below_target;
    case 'drop_percent':
      return s.goals.drop_percent(rule.percent, rule.windowDays);
    case 'new_low':
      return s.goals.new_low;
    case 'back_in_stock':
      return s.goals.back_in_stock;
  }
}

type GoalsPanelProps = { itemId: string; rules: AlertRule[]; price: Money | null };

export function GoalsPanel({ itemId, rules, price }: GoalsPanelProps) {
  const update = useUpdateRules();
  const [draft, setDraft] = useState(rules);
  const [targetText, setTargetText] = useState(() => {
    const target = rules.find((r) => r.kind === 'below_target');
    return target?.kind === 'below_target' ? formatMoney(target.target) : '';
  });

  const targetValue = parseMoney(targetText);
  const hasTarget = draft.some((r) => r.kind === 'below_target');
  const targetInvalid = hasTarget && targetValue === null;
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(rules) ||
    (hasTarget &&
      targetValue !==
        (rules.find((r) => r.kind === 'below_target') as { target?: Money } | undefined)?.target);

  const toggle = (id: string, enabled: boolean) =>
    setDraft((list) => list.map((r) => (r.id === id ? { ...r, enabled } : r)));

  const addTarget = () => {
    const suggested = price === null ? 0 : Math.floor((price * 0.9) / 1000) * 1000 - 10;
    setDraft((list) => [
      { id: `target-${Date.now()}`, kind: 'below_target', enabled: true, target: suggested },
      ...list,
    ]);
    setTargetText(suggested ? formatMoney(suggested) : '');
  };

  const save = () => {
    if (targetInvalid) return;
    const next = draft.map((r) =>
      r.kind === 'below_target' && targetValue !== null ? { ...r, target: targetValue } : r,
    );
    update.mutate({ id: itemId, rules: next }, { onSuccess: () => toast.success(s.goals.saved) });
  };

  return (
    <section className="rounded-3xl border bg-card p-5 shadow-card">
      <h2 className="font-medium">{s.goals.title}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{s.goals.description}</p>
      <ul className="mt-4 divide-y">
        {draft.map((rule) => {
          const Icon = icons[rule.kind];
          return (
            <li key={rule.id} className="flex items-center gap-3 py-3">
              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm">{ruleLabel(rule)}</p>
                {rule.kind === 'below_target' ? (
                  <div className="mt-1.5">
                    <Input
                      inputMode="decimal"
                      aria-label={s.goals.targetLabel}
                      aria-invalid={targetInvalid}
                      value={targetText}
                      onChange={(e) => setTargetText(e.target.value)}
                      className="h-8 w-40 tabular-nums"
                    />
                    {targetInvalid ? (
                      <p className="mt-1 text-xs text-destructive">{s.goals.invalid}</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <Switch
                checked={rule.enabled}
                onCheckedChange={(checked) => toggle(rule.id, checked)}
                aria-label={ruleLabel(rule)}
              />
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {!hasTarget ? (
          <Button variant="ghost" size="sm" onClick={addTarget}>
            <Plus />
            {s.goals.addTarget}
          </Button>
        ) : (
          <span />
        )}
        {dirty ? (
          <Button size="sm" onClick={save} disabled={update.isPending || targetInvalid}>
            {s.goals.save}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
