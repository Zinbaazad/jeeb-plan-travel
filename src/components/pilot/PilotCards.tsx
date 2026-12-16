import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button, Card, CardContent, CardFooter, CardHeader } from '@/components/UiComponents';
import { formatDate, formatNumber, formatTime } from '@/lib/format';
import { pilotToman } from '@/lib/pilot-display';
import { t } from '@/lib/t';
import type { PilotPlace, PilotPlan } from '@/lib/validations/pilot';

function Evidence({ source, verifiedAt }: { source: string; verifiedAt: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <a
        className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
        href={source}
        target="_blank"
        rel="noreferrer"
      >
        {t('pilot.source')}
      </a>
      <time dateTime={verifiedAt}>{t('pilot.verifiedAt', { date: formatDate(verifiedAt) })}</time>
    </div>
  );
}

export function PilotPlaceCard({ place }: { place: PilotPlace }) {
  return (
    <article>
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">{place.title}</h2>
        </CardHeader>
        <CardContent className="space-y-2">
          <p>{t('pilot.feePerAdult', { fee: pilotToman(place.price_per_adult_toman) })}</p>
          <Evidence source={place.source_url} verifiedAt={place.verified_at} />
        </CardContent>
        <CardFooter>
          <Button className="min-h-11" asChild>
            <Link href={'/planner?place=' + encodeURIComponent(place.id)}>
              {t('pilot.planHere')}
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </article>
  );
}

export function PilotPlanCard({ plan, children }: { plan: PilotPlan; children?: ReactNode }) {
  const time = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;

  return (
    <article>
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">{plan.title}</h2>
        </CardHeader>
        <CardContent className="space-y-2">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">{t('pilot.date')}</dt>
              <dd>
                <time dateTime={plan.starts_at}>{formatDate(plan.starts_at)}</time>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t('pilot.venueHours')}</dt>
              <dd>
                {t('pilot.hoursValue', {
                  start: formatTime(plan.starts_at, time),
                  end: formatTime(plan.ends_at, time),
                })}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t('pilot.adultCount')}</dt>
              <dd>{formatNumber(plan.adult_count)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t('pilot.total')}</dt>
              <dd className="font-semibold">{pilotToman(plan.total_toman)}</dd>
            </div>
          </dl>
          <Evidence source={plan.source_url} verifiedAt={plan.verified_at} />
        </CardContent>
        {children && <CardFooter className="flex-wrap gap-3">{children}</CardFooter>}
      </Card>
    </article>
  );
}
