'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { buttonVariants } from '@/components/UiComponents';
import { pilotRequest } from '@/lib/pilot-browser';
import { t } from '@/lib/t';

type Account = { username: string | null };
type AccountState =
  { status: 'loading' | 'failed' } | { status: 'ready'; username: Account['username'] };
const AccountContext = createContext<{
  account: AccountState;
  setUsername: (username: Account['username']) => void;
  reload: () => void;
} | null>(null);

export function PilotAccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  function setUsername(username: Account['username']) {
    setAccount({ status: 'ready', username });
  }

  useEffect(() => {
    const controller = new AbortController();
    async function readAccount() {
      try {
        const response = await pilotRequest('/api/pilot/account', { signal: controller.signal });
        const { username } = (await response.json()) as Account;
        if (!controller.signal.aborted) setUsername(username);
      } catch {
        if (!controller.signal.aborted) setAccount({ status: 'failed' });
      }
    }
    void readAccount();
    return () => controller.abort();
  }, [attempt]);

  function reload() {
    setAccount({ status: 'loading' });
    setAttempt((previous) => previous + 1);
  }

  return (
    <AccountContext.Provider value={{ account, setUsername, reload }}>
      {children}
    </AccountContext.Provider>
  );
}

export function usePilotAccount() {
  const context = useContext(AccountContext);
  if (!context) throw new Error('PilotAccountProvider is missing');
  return context;
}

export function PilotAccountLink() {
  const { account } = usePilotAccount();
  const pathname = usePathname();
  return (
    <Link
      href="/account"
      aria-current={pathname === '/account' ? 'page' : undefined}
      className={buttonVariants({ className: 'min-h-11' })}
    >
      {t(account.status === 'ready' && account.username ? 'account.title' : 'account.login')}
    </Link>
  );
}
