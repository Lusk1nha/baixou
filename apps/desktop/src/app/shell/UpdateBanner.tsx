import { Download } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { strings } from '@/shared/i18n/strings';
import { useUpdateNotice } from '@/shared/application/use-update-notice';

/** A newer release exists: a card right under the topbar, on every screen, until downloaded or dismissed. */
export function UpdateBanner() {
  const { update, download, dismiss } = useUpdateNotice();
  if (!update) return null;
  return (
    <div className="shrink-0 px-4 pt-3 md:px-6">
      <Alert className="px-4 py-3">
        <Download className="text-primary" aria-hidden />
        <AlertTitle className="font-medium">{strings.update.title(update.latest)}</AlertTitle>
        <AlertDescription>{strings.update.body(update.current)}</AlertDescription>
        <div className="col-start-2 mt-2 flex flex-wrap gap-2">
          <Button size="sm" className="max-md:h-11 max-md:px-4" onClick={download}>
            {strings.update.download}
          </Button>
          <Button size="sm" variant="outline" className="max-md:h-11 max-md:px-4" onClick={dismiss}>
            {strings.update.later}
          </Button>
        </div>
      </Alert>
    </div>
  );
}
