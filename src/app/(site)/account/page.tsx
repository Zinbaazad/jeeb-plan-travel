import { PilotAccount } from '@/components/pilot/PilotAccount';
import { t } from '@/lib/t';

export default function AccountPage() {
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">{t('account.title')}</h1>
      <PilotAccount />
    </section>
  );
}
