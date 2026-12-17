'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button, Card, CardContent, FormField, Input, Ltr } from '@/components/UiComponents';
import { usePilotAccount } from '@/components/pilot/PilotAccountProvider';
import { PilotRequestError, pilotRequest, postPilot, usePilotOnline } from '@/lib/pilot-browser';
import { clearPilotReview } from '@/lib/pilot-review';
import { t } from '@/lib/t';
import {
  pilotAccountCredentialsSchema,
  type PilotAccountCredentials,
} from '@/lib/validations/pilot-account';

type AccountAction = 'login' | 'register' | 'logout';

function accountActionError(error: unknown, action: AccountAction) {
  if (error instanceof PilotRequestError) {
    if (error.status === 401 && action === 'login') return t('http.invalidCredentials');
    if (error.status === 409 && action === 'register') return t('account.usernameTaken');
    if (error.status === 422) return t('validation.invalid');
    if (error.status === 429) return t('http.rateLimited');
  }
  if (action === 'logout') return t('account.logoutFailed');
  return t('account.submitFailed');
}

export function PilotAccount() {
  const { account, setUsername, reload } = usePilotAccount();
  const online = usePilotOnline();
  const panel = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loggingOut, setLoggingOut] = useState(false);
  const [failure, setFailure] = useState('');
  const [notice, setNotice] = useState('');
  const registering = mode === 'register';
  const form = useForm({
    resolver: zodResolver(pilotAccountCredentialsSchema),
    defaultValues: { username: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  async function authenticate(credentials: PilotAccountCredentials) {
    if (!online) return;
    setFailure('');
    setNotice('');
    try {
      const { username } = await postPilot<{ username: string }>(
        registering ? '/api/pilot/account/register' : '/api/pilot/account/login',
        credentials,
      );
      clearPilotReview();
      form.reset();
      panel.current?.focus();
      setUsername(username);
    } catch (error) {
      setFailure(accountActionError(error, mode));
    }
  }

  async function logout() {
    if (!online || loggingOut) return;
    setLoggingOut(true);
    setFailure('');
    try {
      await pilotRequest('/api/pilot/account/logout', { method: 'POST' });
      clearPilotReview();
      setMode('login');
      setNotice(t('account.signedOut'));
      panel.current?.focus();
      setUsername(null);
    } catch (error) {
      setFailure(accountActionError(error, 'logout'));
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <Card>
      <CardContent ref={panel} tabIndex={-1} className="space-y-4 pt-6">
        {!online && <p role="status">{t('pilot.offline')}</p>}
        {account.status === 'loading' && online && <p role="status">{t('ui.loading')}</p>}
        {account.status === 'failed' && online && (
          <>
            <p role="alert" className="text-error">
              {t('pilot.loadFailed')}
            </p>
            <Button type="button" className="min-h-11" variant="outline" onClick={reload}>
              {t('pilot.retry')}
            </Button>
          </>
        )}
        {account.status === 'ready' &&
          (account.username ? (
            <div className="space-y-4">
              <p role="status" className="flex flex-wrap gap-x-2">
                {t('account.signedIn')} <Ltr className="font-semibold">{account.username}</Ltr>
              </p>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={logout}
                loading={loggingOut}
                disabled={!online}
              >
                {t('account.logout')}
              </Button>
            </div>
          ) : (
            <form
              method="post"
              className="space-y-4"
              onSubmit={(event) => void form.handleSubmit(authenticate)(event)}
              noValidate
            >
              {registering && (
                <p className="text-sm text-muted-foreground">{t('account.registrationHint')}</p>
              )}
              <fieldset disabled={isSubmitting} className="space-y-4">
                <FormField label={t('account.username')} required error={errors.username?.message}>
                  <Input
                    {...form.register('username')}
                    className="min-h-11"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    dir="auto"
                    required
                  />
                </FormField>
                <FormField
                  label={t('account.password')}
                  required
                  error={errors.password?.message}
                  helperText={registering ? t('account.passwordHint') : undefined}
                >
                  <Input
                    {...form.register('password')}
                    className="min-h-11"
                    type="password"
                    autoComplete={registering ? 'new-password' : 'current-password'}
                    dir="auto"
                    required
                  />
                </FormField>
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  className="min-h-11"
                  loading={isSubmitting}
                  disabled={!online}
                >
                  {t(registering ? 'account.register' : 'account.login')}
                </Button>
                <Button
                  type="button"
                  className="min-h-11"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => {
                    form.resetField('password');
                    form.clearErrors();
                    setFailure('');
                    setNotice('');
                    setMode(registering ? 'login' : 'register');
                  }}
                >
                  {t(registering ? 'account.switchToLogin' : 'account.switchToRegister')}
                </Button>
              </div>
            </form>
          ))}
        {failure && (
          <p role="alert" className="text-error">
            {failure}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </CardContent>
    </Card>
  );
}
