'use client';

import { format as formatGregorian, parseISO } from 'date-fns';
import { ArrowRight, Clock, Moon, Sunrise, Sun } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Button, Card, CardContent, DatePicker, FormField, Input } from '@/components/UiComponents';
import { formatDate, formatNumber } from '@/lib/format';
import { ensureGuestSession } from '@/lib/guest-bootstrap';
import { intlTag, locale } from '@/lib/locale';
import { loadPilotPlaces, PilotRequestError, postPilot, usePilotList } from '@/lib/pilot-browser';
import { storePilotReview, usePilotReview, type PilotReview } from '@/lib/pilot-review';
import { t } from '@/lib/t';
import { pilotFormSchema, type PilotDraft, type PilotPeriod } from '@/lib/validations/pilot-form';
import type { PilotPlan } from '@/lib/validations/pilot';

const periods = [
  { value: '', label: 'pilot.periodAny', Icon: Clock },
  { value: 'morning', label: 'pilot.periodMorning', Icon: Sunrise },
  { value: 'afternoon', label: 'pilot.periodAfternoon', Icon: Sun },
  { value: 'night', label: 'pilot.periodNight', Icon: Moon },
] as const;

const dateInTehran = new Intl.DateTimeFormat(intlTag({ calendar: 'gregory', numerals: 'latn' }), {
  timeZone: locale.timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function tehranToday() {
  const parts = Object.fromEntries(
    dateInTehran.formatToParts().map(({ type, value }) => [type, value]),
  );
  return parseISO(`${parts.year}-${parts.month}-${parts.day}`);
}

export function PilotPlanner({
  initialPlace,
  editing,
}: {
  initialPlace: string;
  editing: boolean;
}) {
  const review = usePilotReview();
  if (editing && review === undefined) {
    return <p role="status">{t('pilot.loading')}</p>;
  }
  return <PlannerForm initialPlace={initialPlace} draft={editing ? (review ?? null) : null} />;
}

function PlannerForm({ initialPlace, draft }: { initialPlace: string; draft: PilotReview | null }) {
  const router = useRouter();
  const places = usePilotList(loadPilotPlaces);
  const today = tehranToday();
  const [date, setDate] = useState<Date | undefined>(() =>
    draft ? parseISO(draft.input.date) : undefined,
  );
  const [place, setPlace] = useState(draft?.input.place_id ?? initialPlace);
  const [period, setPeriod] = useState<PilotPeriod>(draft?.period ?? '');
  const [errors, setErrors] = useState<Partial<Record<keyof PilotDraft, string>>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const pending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    setFailure('');
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const input = pilotFormSchema.safeParse({
      ...values,
      date: date ? formatGregorian(date, 'yyyy-MM-dd') : '',
      period,
      place_id: place,
    });
    if (!input.success) {
      const fieldErrors: Partial<Record<keyof PilotDraft, string>> = {};
      for (const issue of input.error.issues) {
        fieldErrors[issue.path[0] as keyof PilotDraft] ??= issue.message;
      }
      setErrors(fieldErrors);
      const firstInvalid = String(input.error.issues[0]?.path[0]);
      const field =
        firstInvalid === 'date'
          ? form.querySelector('#pilot-date')
          : form.elements.namedItem(firstInvalid);
      if (field instanceof HTMLElement) field.focus();
      return;
    }

    setErrors({});
    pending.current = true;
    setBusy(true);
    try {
      const buildPlan = () =>
        postPilot<{ plan: PilotPlan | null; token: string | null }>(
          '/api/pilot/plan',
          input.data.input,
        );
      const result = await buildPlan().catch(async (error: unknown) => {
        if (!(error instanceof PilotRequestError && error.status === 401)) throw error;
        await ensureGuestSession();
        return buildPlan();
      });
      if (!storePilotReview({ ...input.data, ...result })) {
        setFailure(t('pilot.loadFailed'));
        return;
      }
      router.push('/planner/result');
    } catch (error) {
      setFailure(
        error instanceof PilotRequestError && error.status === 422
          ? t('validation.invalid')
          : t('pilot.loadFailed'),
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="p-4 sm:p-6">
        <form
          className="space-y-4 sm:space-y-5"
          noValidate
          onSubmit={submit}
          onChange={() => setFailure('')}
        >
          <FormField id="pilot-date" label={t('pilot.date')} required error={errors.date}>
            <DatePicker
              className="min-h-11 w-full"
              disabled={busy}
              value={date}
              formatLabel={(value) =>
                formatDate(`${formatGregorian(value, 'yyyy-MM-dd')}T12:00:00Z`)
              }
              placeholder={t('pilot.pickDate')}
              onChange={(value) => {
                if (value) setDate(value);
                setErrors((previous) => ({ ...previous, date: undefined }));
              }}
              calendarProps={{
                defaultMonth: date ?? today,
                startMonth: today,
                today,
                disabled: { before: today },
                showOutsideDays: false,
              }}
            />
          </FormField>
          <fieldset disabled={busy} className="space-y-2">
            <legend className="text-sm font-medium">
              {t('pilot.period')}
              <span className="ms-2 font-normal text-muted-foreground">{t('pilot.optional')}</span>
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {periods.map(({ value, label, Icon }) => (
                <label key={value} className="relative min-w-0">
                  <input
                    className="peer sr-only"
                    name="period"
                    type="radio"
                    value={value}
                    checked={period === value}
                    onChange={() => setPeriod(value)}
                  />
                  <span className="flex min-h-11 items-center gap-2 rounded-md border border-input px-3 text-sm peer-checked:border-primary peer-checked:bg-accent peer-checked:font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-disabled:opacity-60">
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    {t(label)}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
            <FormField label={t('pilot.adultCount')} required error={errors.adult_count}>
              <Input
                name="adult_count"
                className="min-h-11"
                inputMode="numeric"
                dir="auto"
                defaultValue={formatNumber(draft?.input.adult_count ?? 1)}
                maxLength={12}
                required
              />
            </FormField>
            <FormField label={t('pilot.budget')} required error={errors.budget_toman}>
              <Input
                name="budget_toman"
                className="min-h-11"
                inputMode="numeric"
                dir="auto"
                placeholder={t('pilot.budgetExample')}
                defaultValue={draft?.input.budget_toman}
                maxLength={24}
                required
              />
            </FormField>
            <FormField className="sm:col-span-2" label={t('pilot.place')}>
              <select
                value={place}
                onChange={(event) => setPlace(event.target.value)}
                className="min-h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
              >
                <option value="">{t('pilot.anyPlace')}</option>
                {place && !places.items?.some(({ id }) => id === place) && (
                  <option value={place}>{t('pilot.selectedPlace')}</option>
                )}
                {places.items?.map(({ id, title }) => (
                  <option value={id} key={id}>
                    {title}
                  </option>
                ))}
              </select>
            </FormField>
          </fieldset>
          {!places.online && (
            <p role="status" className="text-sm">
              {t('pilot.offline')}
            </p>
          )}
          {failure && (
            <p role="alert" className="text-sm text-error">
              {failure}
            </p>
          )}
          <Button
            type="submit"
            className="min-h-11 w-full"
            loading={busy}
            disabled={!places.online || busy}
          >
            {t('pilot.preview')}
            <ArrowRight aria-hidden="true" className="rtl:rotate-180" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
