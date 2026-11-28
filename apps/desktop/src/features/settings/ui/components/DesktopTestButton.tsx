import { BellRing } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

import { useSendTestNotification } from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';

/** Sends a sample desktop notification, so the user sees what an alert looks like and that the OS allows it. */
export function DesktopTestButton() {
  const test = useSendTestNotification();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={test.isPending}
      onClick={() =>
        test.mutate('desktop', { onSuccess: () => toast(s.notifications.desktopTestSent) })
      }
    >
      <BellRing />
      {s.notifications.desktopTest}
    </Button>
  );
}
