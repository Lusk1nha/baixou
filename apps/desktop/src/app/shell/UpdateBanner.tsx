import { Download, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

import { Button } from '@/components/ui/button';
import { useUpdateNotice } from '@/shared/application/use-update-notice';
import { strings } from '@/shared/i18n/strings';
import { ease } from '@/shared/ui/ease';

/**
 * A newer release exists: a strip across the whole window right under the topbar, on every screen, until it is
 * downloaded or dismissed. A soft glow of the brand colour runs in from the left over the card colour (so it reads
 * the same in light and dark), a light sweeps its top edge once, and the icon bobs now and then.
 */
export function UpdateBanner() {
  const { update, download, install, installing, percent, dismiss } = useUpdateNotice();
  return (
    <AnimatePresence initial={false}>
      {update ? (
        <motion.div
          key="update"
          role="status"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.4, ease }}
          className="relative w-full shrink-0 overflow-hidden border-b border-primary/25 bg-card"
        >
          <span
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(100deg,color-mix(in_oklab,var(--primary)_22%,transparent),color-mix(in_oklab,var(--primary)_6%,transparent)_45%,transparent_75%)]"
            aria-hidden
          />
          <motion.span
            className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-primary/20 to-transparent"
            initial={{ x: '-120%' }}
            animate={{ x: '420%' }}
            transition={{ duration: 1.6, delay: 0.5, ease }}
            aria-hidden
          />
          <div className="relative flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 md:px-6">
            <motion.span
              className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/30"
              animate={{ y: [0, -2.5, 0] }}
              transition={{ duration: 1.4, ease: 'easeInOut', repeat: Infinity, repeatDelay: 3 }}
              aria-hidden
            >
              <Download className="size-[18px]" />
            </motion.span>
            <p className="min-w-0 flex-1 basis-64 text-sm leading-snug">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                {strings.update.title(update.latest)}
                <Sparkles className="size-3.5 text-primary" aria-hidden />
              </span>
              <span className="mt-0.5 block text-muted-foreground">
                {update.installable
                  ? strings.update.bodyInstall(update.current)
                  : strings.update.bodyPackage(update.current)}
              </span>
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={installing}
                className="gap-1.5 shadow-sm transition-transform hover:-translate-y-px active:scale-95 max-md:h-11 max-md:px-4"
                onClick={update.installable ? install : download}
              >
                {!update.installable
                  ? strings.update.download
                  : installing
                    ? percent === 100
                      ? strings.update.restarting
                      : strings.update.downloading(percent)
                    : strings.update.install}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={installing}
                className="max-md:h-11 max-md:px-4"
                onClick={dismiss}
              >
                {strings.update.later}
              </Button>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
