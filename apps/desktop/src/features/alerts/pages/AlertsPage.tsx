import { BellRing } from 'lucide-react';

import { PageHeader } from '@/shared/components/PageHeader';
import { EmptyState } from '@/shared/states/EmptyState';

import { alertsStrings as s } from '../strings';

export function AlertsPage() {
  return (
    <>
      <PageHeader title={s.title} description={s.description} />
      <div className="rounded-2xl border bg-card shadow-xs">
        <EmptyState icon={BellRing} title={s.emptyTitle} description={s.emptyBody} />
      </div>
    </>
  );
}
