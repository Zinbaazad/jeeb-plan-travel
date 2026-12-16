import { Button, Skeleton } from '@/components/UiComponents';
import { t } from '@/lib/t';

interface PilotListStatusProps {
  online: boolean;
  loading: boolean;
  failed: boolean;
  items: unknown[] | null;
  reload: () => void;
  empty: string;
}

export function PilotListStatus({
  online,
  loading,
  failed,
  items,
  reload,
  empty,
}: PilotListStatusProps) {
  if (!online) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t(items?.length ? 'pilot.offlineStale' : 'pilot.offline')}
      </p>
    );
  }
  if (failed) {
    return (
      <div role="status" className="space-y-3">
        <p className="text-sm text-error">
          {t(items?.length ? 'pilot.stale' : 'pilot.loadFailed')}
        </p>
        <Button variant="outline" type="button" className="min-h-11" onClick={reload}>
          {t('pilot.retry')}
        </Button>
      </div>
    );
  }
  if (loading) {
    return (
      <div role="status" className="space-y-2">
        <p className="text-sm text-muted-foreground">{t('ui.loading')}</p>
        {!items && <Skeleton aria-hidden="true" className="h-4 w-32" />}
      </div>
    );
  }
  if (!items?.length)
    return (
      <p role="status" className="text-muted-foreground">
        {empty}
      </p>
    );
  return null;
}
