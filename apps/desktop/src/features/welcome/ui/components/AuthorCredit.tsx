import { useOpenAuthorPage } from '@/shared/application/use-open-page';

import { welcomeStrings } from '../../strings';

/** "Made by" line that opens the author's portfolio in the browser. */
export function AuthorCredit({ className }: { className?: string }) {
  const openAuthor = useOpenAuthorPage();
  return (
    <p className={className}>
      <button
        type="button"
        aria-label={welcomeStrings.madeByLabel}
        onClick={openAuthor}
        className="rounded-sm text-xs text-muted-foreground underline-offset-4 transition-colors outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {welcomeStrings.madeBy}
      </button>
    </p>
  );
}
