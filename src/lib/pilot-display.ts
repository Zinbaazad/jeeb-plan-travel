import { intlTag } from '@/lib/locale';
import { t } from '@/lib/t';

const formatter = new Intl.NumberFormat(intlTag());

export function pilotToman(value: string) {
  const parts = /^(\d+)(?:\.(\d))?$/.exec(value);
  if (!parts) return t('pilot.priceUnavailable');
  const whole = formatter.format(BigInt(parts[1]));
  const fraction = parts[2] ? '٫' + formatter.format(BigInt(parts[2])) : '';
  return t('pilot.toman', { value: whole + fraction });
}
