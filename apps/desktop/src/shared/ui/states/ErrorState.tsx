import { CloudAlert, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { strings } from '@/shared/i18n/strings';

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center" role="alert">
      <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-status-bad-bg text-status-bad">
        <CloudAlert className="size-5" aria-hidden />
      </div>
      <h2 className="text-lg font-medium tracking-tight">{strings.common.errorTitle}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{strings.common.errorBody}</p>
      <Button variant="outline" className="mt-5" onClick={onRetry}>
        <RefreshCw />
        {strings.common.retry}
      </Button>
    </div>
  );
}
