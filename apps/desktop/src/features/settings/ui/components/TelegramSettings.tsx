import { CircleCheck, Loader2, Send } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { TelegramSetup } from '@/domain';
import { errorText } from '@/shared/i18n/strings';

import {
  useConnectTelegram,
  useDisconnectTelegram,
  useFindTelegramChat,
  useSendTestNotification,
} from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';

const t = s.notifications;

/** Guided setup in two steps (paste the token, write to the bot), then the connected card. */
export function TelegramSettings({ setup }: { setup: TelegramSetup }) {
  return (
    <div className="py-3.5">
      <p className="text-sm font-medium">{t.telegram}</p>
      <p className="mt-0.5 text-sm text-muted-foreground">{t.telegramHint}</p>
      {setup.bot && setup.chat ? (
        <Connected bot={setup.bot} chat={setup.chat} />
      ) : setup.bot ? (
        <Waiting bot={setup.bot} />
      ) : (
        <TokenStep />
      )}
    </div>
  );
}

function StepLabel({ n }: { n: number }) {
  return <p className="text-xs font-medium text-muted-foreground">{t.step(n)}</p>;
}

function InlineError({ id, text }: { id: string; text: string | null }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" className="mt-2 text-xs text-destructive">
      {text}
    </p>
  );
}

function TokenStep() {
  const connect = useConnectTelegram();
  const [token, setToken] = useState('');
  const [missing, setMissing] = useState(false);

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token.trim()) {
      setMissing(true);
      return;
    }
    connect.mutate(token.trim());
  };

  const error = missing ? t.missing : connect.error ? errorText(connect.error) : null;

  return (
    <form onSubmit={onSubmit} className="mt-3 rounded-xl bg-muted/60 p-3">
      <StepLabel n={1} />
      <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        {t.telegramSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="mt-3 space-y-1.5">
        <Label htmlFor="tg-token">{t.token}</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="tg-token"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="123456789:AAH…"
            value={token}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'tg-error' : undefined}
            onChange={(e) => {
              setToken(e.target.value);
              setMissing(false);
              connect.reset();
            }}
            className="min-w-0 flex-1 basis-56 bg-card"
          />
          <Button type="submit" disabled={connect.isPending}>
            {connect.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {connect.isPending ? t.connecting : t.connect}
          </Button>
        </div>
      </div>
      <InlineError id="tg-error" text={error} />
    </form>
  );
}

function Waiting({ bot }: { bot: string }) {
  const find = useFindTelegramChat();
  const disconnect = useDisconnectTelegram();

  return (
    <div className="mt-3 rounded-xl bg-muted/60 p-3">
      <StepLabel n={2} />
      <p className="mt-1.5 text-sm font-medium">{t.waitingTitle(bot)}</p>
      <p className="mt-0.5 text-sm text-muted-foreground">{t.waitingHint}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          autoFocus
          disabled={find.isPending}
          onClick={() => find.mutate(undefined, { onSuccess: () => toast.success(t.saved) })}
        >
          {find.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {find.isPending ? t.finding : t.found}
        </Button>
        <Button
          variant="ghost"
          disabled={disconnect.isPending}
          onClick={() => disconnect.mutate(undefined)}
        >
          {t.changeToken}
        </Button>
      </div>
      <InlineError id="tg-find-error" text={find.error ? errorText(find.error) : null} />
    </div>
  );
}

function Connected({ bot, chat }: { bot: string; chat: string }) {
  const test = useSendTestNotification();
  const disconnect = useDisconnectTelegram();

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-status-ok-bg px-3 py-2.5 text-status-ok">
      <div className="flex min-w-0 items-start gap-2">
        <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-medium">{t.connected(chat)}</p>
          <p className="text-sm opacity-90">{t.connectedVia(bot)}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => test.mutate('telegram', { onSuccess: () => toast(t.testSent) })}
          disabled={test.isPending}
        >
          {test.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Send />}
          {t.test}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={disconnect.isPending}
          onClick={() => disconnect.mutate(undefined, { onSuccess: () => toast(t.disconnected) })}
        >
          {t.disconnect}
        </Button>
      </div>
    </div>
  );
}
