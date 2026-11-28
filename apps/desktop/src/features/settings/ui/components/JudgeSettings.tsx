import { CircleCheck, Loader2, Sparkles } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LOCAL_JUDGE_ENDPOINT, type JudgeSetup } from '@/domain';
import { errorText } from '@/shared/i18n/strings';

import {
  useDisableJudge,
  useEnableJudge,
  useJudgeModels,
} from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';

const t = s.judge;

/** The optional AI judge (D22): off by default; a local Ollama first, any OpenAI-compatible endpoint works. */
export function JudgeSettings({ setup }: { setup: JudgeSetup }) {
  return (
    <div className="py-3.5">
      {setup.enabled && setup.model ? (
        <Enabled model={setup.model} endpoint={setup.endpoint ?? ''} />
      ) : (
        <SetupForm endpoint={setup.endpoint ?? LOCAL_JUDGE_ENDPOINT} />
      )}
    </div>
  );
}

function SetupForm({ endpoint: saved }: { endpoint: string }) {
  const list = useJudgeModels();
  const enable = useEnableJudge();
  const [endpoint, setEndpoint] = useState(saved);
  const [key, setKey] = useState('');
  const [model, setModel] = useState<string | null>(null);
  const models = list.data ?? null;

  const changed = () => {
    list.reset();
    enable.reset();
    setModel(null);
  };

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const chosen = model ?? models?.[0];
    if (!models) {
      list.mutate({ endpoint: endpoint.trim(), key });
    } else if (chosen) {
      enable.mutate(
        { endpoint: endpoint.trim(), model: chosen, key },
        { onSuccess: () => toast.success(t.enabledToast(chosen)) },
      );
    }
  };

  const error = list.error ?? enable.error;
  const busy = list.isPending || enable.isPending;
  const items = (models ?? []).map((m) => ({ value: m, label: m }));

  return (
    <form onSubmit={onSubmit} className="rounded-xl bg-muted/60 p-3">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <Sparkles className="size-4 text-primary" aria-hidden />
        {t.localTitle}
      </p>
      <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        {t.localSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="judge-endpoint">{t.endpoint}</Label>
          <Input
            id="judge-endpoint"
            spellCheck={false}
            autoComplete="off"
            value={endpoint}
            onChange={(e) => {
              setEndpoint(e.target.value);
              changed();
            }}
            className="bg-card"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="judge-key">{t.key}</Label>
          <Input
            id="judge-key"
            type="password"
            spellCheck={false}
            autoComplete="off"
            placeholder={t.keyPlaceholder}
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              changed();
            }}
            className="bg-card"
          />
        </div>
      </div>
      {models && models.length === 0 ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {t.noModels}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        {models && models.length > 0 ? (
          <div className="min-w-0 flex-1 basis-56 space-y-1.5">
            <Label htmlFor="judge-model">{t.model}</Label>
            <Select items={items} value={model ?? models[0]} onValueChange={(v) => setModel(v)}>
              <SelectTrigger id="judge-model" className="w-full bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        <Button type="submit" disabled={busy || (models !== null && models.length === 0)}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {list.isPending ? t.listing : enable.isPending ? t.enabling : models ? t.enable : t.list}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {errorText(error)}
        </p>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">{t.cloudHint}</p>
    </form>
  );
}

function Enabled({ model, endpoint }: { model: string; endpoint: string }) {
  const disable = useDisableJudge();
  const local = endpoint.includes('localhost') || endpoint.includes('127.0.0.1');

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-status-ok-bg px-3 py-2.5 text-status-ok">
      <div className="flex min-w-0 items-start gap-2">
        <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-medium">{t.enabled(model)}</p>
          <p className="text-sm break-all opacity-90">
            {local ? t.enabledLocal : t.enabledCloud(endpoint)}
          </p>
        </div>
      </div>
      <Button
        size="sm"
        variant="ghost"
        disabled={disable.isPending}
        onClick={() => disable.mutate(undefined, { onSuccess: () => toast(t.disabledToast) })}
      >
        {t.disable}
      </Button>
    </div>
  );
}
