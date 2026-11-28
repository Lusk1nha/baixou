import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { formatBytes } from '@/shared/format/format';
import { toast } from 'sonner';

import {
  useClearImages,
  useDiagnostics,
  useUpdateSettings,
} from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';
import { SettingRow } from './SettingRow';

/** The product picture cache: on or off, how much it holds, and a button to empty it. */
export function ImagesSetting({ enabled }: { enabled: boolean }) {
  const update = useUpdateSettings();
  const clear = useClearImages();
  const { data } = useDiagnostics();
  const count = data?.imageCount ?? 0;
  return (
    <SettingRow title={s.system.images} hint={s.system.imagesHint} htmlFor="product-images">
      <div className="flex flex-col items-start gap-2 sm:items-end">
        <Switch
          id="product-images"
          checked={enabled}
          onCheckedChange={(checked) => update.mutate({ productImages: checked })}
        />
        <p className="text-xs text-muted-foreground tabular-nums">
          {s.system.imagesUsed(count, formatBytes(data?.imageBytes ?? 0))}
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={count === 0 || clear.isPending}
          onClick={() =>
            clear.mutate(undefined, { onSuccess: () => toast.success(s.system.imagesCleared) })
          }
        >
          {s.system.imagesClear}
        </Button>
      </div>
    </SettingRow>
  );
}
