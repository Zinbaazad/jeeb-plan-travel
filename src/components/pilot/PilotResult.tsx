'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button, Card, CardContent } from '@/components/UiComponents';
import { PilotPlanCard } from '@/components/pilot/PilotCards';
import { PilotRequestError, postPilot, usePilotOnline } from '@/lib/pilot-browser';
import { usePilotReview } from '@/lib/pilot-review';
import { t, type MessageKey } from '@/lib/t';
import type { PilotInput, PilotPlan } from '@/lib/validations/pilot';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed' | 'expired' | 'changed';
const saveErrors = {
  idle: null,
  saving: null,
  saved: null,
  failed: 'pilot.saveFailed',
  expired: 'pilot.resultSessionExpired',
  changed: 'pilot.changed',
} as const satisfies Record<SaveStatus, MessageKey | null>;

function PlanReview({ input, plan, token }: { input: PilotInput; plan: PilotPlan; token: string }) {
  const online = usePilotOnline();
  const [status, setStatus] = useState<SaveStatus>('idle');
  const error = saveErrors[status];
  const canSave = online && (status === 'idle' || status === 'failed');

  async function save() {
    if (!canSave) return;
    setStatus('saving');
    try {
      await postPilot('/api/pilot/saved', { input, token });
      setStatus('saved');
    } catch (problem) {
      const code = problem instanceof PilotRequestError ? problem.status : undefined;
      if (code === 401) setStatus('expired');
      else if (code === 409) setStatus('changed');
      else setStatus('failed');
    }
  }

  return (
    <div className="space-y-3">
      <PilotPlanCard plan={plan}>
        <Button
          type="button"
          className="min-h-11"
          onClick={save}
          loading={status === 'saving'}
          disabled={!canSave}
          aria-busy={status === 'saving'}
        >
          {t('pilot.save')}
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/planner?edit=1">{t('pilot.editRequest')}</Link>
        </Button>
        {status === 'saved' && (
          <Button asChild variant="link" className="min-h-11">
            <Link href="/saved">{t('nav.saved')}</Link>
          </Button>
        )}
      </PilotPlanCard>
      {status === 'saved' && <p role="status">{t('pilot.saved')}</p>}
      {error && (
        <p role="alert" className="text-error">
          {t(error)}
        </p>
      )}
      {!online && status !== 'saved' && <p role="status">{t('pilot.offline')}</p>}
    </div>
  );
}

function ReviewContent() {
  const review = usePilotReview();
  if (review === undefined) {
    return (
      <p role="status" className="text-muted-foreground">
        {t('pilot.resultLoading')}
      </p>
    );
  }

  if (review?.plan && review.token) {
    return (
      <PlanReview key={review.token} input={review.input} plan={review.plan} token={review.token} />
    );
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-4 sm:p-6">
        <p role="status">{t(review ? 'pilot.noFit' : 'pilot.resultMissing')}</p>
        <Button asChild className="min-h-11">
          <Link href={review ? '/planner?edit=1' : '/planner'}>
            {t(review ? 'pilot.editRequest' : 'nav.planner')}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export function PilotResult() {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className="mx-auto w-full max-w-xl space-y-5">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold">
        {t('pilot.resultTitle')}
      </h1>
      <ReviewContent />
    </section>
  );
}
