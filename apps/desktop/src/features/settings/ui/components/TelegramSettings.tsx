import { CircleCheck, Send } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { useSaveTelegram, useSendTestNotification } from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';

export function TelegramSettings({ configured }: { configured: boolean }) {
  const save = useSaveTelegram();
  const test = useSendTestNotification();
  const [token, setToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [error, setError] = useState(false);

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token.trim() || !chatId.trim()) {
      setError(true);
      return;
    }
    save.mutate(
      { token: token.trim(), chatId: chatId.trim() },
      { onSuccess: () => toast.success(s.notifications.saved) },
    );
  };

  return (
    <div className="py-3.5">
      <p className="text-sm font-medium">{s.notifications.telegram}</p>
      <p className="mt-0.5 text-sm text-muted-foreground">{s.notifications.telegramHint}</p>
      {configured ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-status-ok-bg px-3 py-2.5 text-status-ok">
          <p className="flex items-center gap-2 text-sm">
            <CircleCheck className="size-4" aria-hidden />
            <span className="font-medium">{s.notifications.connected}</span>
            <span className="opacity-90">{s.notifications.connectedHint}</span>
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              test.mutate('telegram', { onSuccess: () => toast(s.notifications.testSent) })
            }
            disabled={test.isPending}
          >
            <Send />
            {s.notifications.test}
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-3 rounded-xl bg-muted/60 p-3">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            {s.notifications.telegramSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_12rem]">
            <div className="space-y-1.5">
              <Label htmlFor="tg-token">{s.notifications.token}</Label>
              <Input
                id="tg-token"
                type="password"
                autoComplete="off"
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  setError(false);
                }}
                className="bg-card"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tg-chat">{s.notifications.chatId}</Label>
              <Input
                id="tg-chat"
                inputMode="numeric"
                value={chatId}
                onChange={(e) => {
                  setChatId(e.target.value);
                  setError(false);
                }}
                className="bg-card"
              />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            {error ? (
              <p className="text-xs text-destructive">{s.notifications.missing}</p>
            ) : (
              <span />
            )}
            <Button type="submit" size="sm" disabled={save.isPending}>
              {s.notifications.connect}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
