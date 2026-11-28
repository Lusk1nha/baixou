import { CloudAlert, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { strings } from '@/shared/i18n/strings';

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <Empty className="py-14" role="alert">
      <EmptyHeader>
        <EmptyMedia
          variant="icon"
          className="size-12 rounded-full bg-status-bad-bg text-status-bad"
        >
          <CloudAlert className="size-5" aria-hidden />
        </EmptyMedia>
        <EmptyTitle className="text-lg font-medium tracking-tight">
          {strings.common.errorTitle}
        </EmptyTitle>
        <EmptyDescription>{strings.common.errorBody}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" onClick={onRetry}>
          <RefreshCw />
          {strings.common.retry}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
