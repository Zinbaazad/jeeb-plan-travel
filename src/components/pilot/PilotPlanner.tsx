'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Button, Card, CardContent, FormField, Input } from '@/components/UiComponents';
import { PilotPlanCard } from '@/components/pilot/PilotCards';
import { ensureGuestSession } from '@/lib/guest-bootstrap';
import { loadPilotPlaces, PilotRequestError, postPilot, usePilotList } from '@/lib/pilot-browser';
import { t } from '@/lib/t';
import { pilotFormSchema, type PilotDraft } from '@/lib/validations/pilot-form';
import type { PilotInput, PilotPlan } from '@/lib/validations/pilot';

const fields = [
  { name: 'date', label: 'pilot.date', placeholder: 'pilot.dateExample', mode: 'numeric' },
  { name: 'start_time', label: 'pilot.start', placeholder: 'pilot.timeExample', mode: 'text' },
  { name: 'end_time', label: 'pilot.end', placeholder: 'pilot.timeExample', mode: 'text' },
  { name: 'adult_count', label: 'pilot.adultCount', defaultValue: '۱', mode: 'numeric' },
  { name: 'budget_toman', label: 'pilot.budget', mode: 'numeric' },
] as const;
type Preview = { input: PilotInput; plan: PilotPlan; token: string };

export function PilotPlanner({ initialPlace }: { initialPlace: string }) {
  const places = usePilotList(loadPilotPlaces);
  const [place, setPlace] = useState(initialPlace);
  const [errors, setErrors] = useState<Partial<Record<keyof PilotDraft, string>>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    setFailure('');
    setSaved(false);
    setPreview(null);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const input = pilotFormSchema.safeParse({ ...values, place_id: place });
    if (!input.success) {
      const fieldErrors: Partial<Record<keyof PilotDraft, string>> = {};
      for (const issue of input.error.issues) {
        fieldErrors[issue.path[0] as keyof PilotDraft] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await ensureGuestSession();
      const result = await postPilot<{ plan: PilotPlan | null; token: string | null }>(
        '/api/pilot/plan',
        input.data,
      );
      if (result.plan && result.token)
        setPreview({ input: input.data, plan: result.plan, token: result.token });
      else setNotice(t('pilot.noFit'));
    } catch (error) {
      setFailure(
        error instanceof PilotRequestError && error.status === 422
          ? t('validation.invalid')
          : t('pilot.loadFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!preview || busy) return;
    setBusy(true);
    setFailure('');
    try {
      await ensureGuestSession();
      await postPilot('/api/pilot/saved', { input: preview.input, token: preview.token });
      setSaved(true);
      setNotice(t('pilot.saved'));
    } catch (error) {
      if (error instanceof PilotRequestError && error.status === 409) {
        setPreview(null);
        setFailure(t('pilot.changed'));
      } else setFailure(t('pilot.saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={submit}
            onChange={() => {
              setPreview(null);
              setNotice('');
              setFailure('');
              setSaved(false);
            }}
          >
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              {fields.map((field) => (
                <FormField
                  key={field.name}
                  label={t(field.label)}
                  required
                  error={errors[field.name]}
                >
                  <Input
                    name={field.name}
                    className="min-h-11"
                    inputMode={field.mode}
                    dir="auto"
                    defaultValue={'defaultValue' in field ? field.defaultValue : undefined}
                    placeholder={'placeholder' in field ? t(field.placeholder) : undefined}
                    maxLength={field.name === 'budget_toman' ? 24 : 12}
                    required
                  />
                </FormField>
              ))}
              <FormField label={t('pilot.place')}>
                <select
                  value={place}
                  onChange={(event) => setPlace(event.target.value)}
                  className="min-h-11 w-full rounded-md border border-input bg-card px-3 text-foreground"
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
            <Button
              type="submit"
              className="min-h-11"
              loading={busy && !preview}
              disabled={!places.online || busy}
            >
              {t('pilot.preview')}
            </Button>
          </form>
        </CardContent>
      </Card>
      {!places.online && <p role="status">{t('pilot.offline')}</p>}
      {failure && (
        <p role="alert" className="text-error">
          {failure}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {preview && (
        <PilotPlanCard plan={preview.plan}>
          <Button
            type="button"
            className="min-h-11"
            onClick={save}
            loading={busy}
            disabled={saved || !places.online || busy}
          >
            {t('pilot.save')}
          </Button>
          {saved && (
            <Link
              className="inline-flex min-h-11 items-center text-primary underline"
              href="/saved"
            >
              {t('nav.saved')}
            </Link>
          )}
        </PilotPlanCard>
      )}
    </div>
  );
}
