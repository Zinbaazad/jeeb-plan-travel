import { MapPin } from 'lucide-react';
import { APP_NAME } from '@/lib/app-config';
import { cn } from '@/lib/utils';

type LogoProps = {
  /** Icon only (collapsed sidebar). */
  compact?: boolean;
  className?: string;
};

export function Logo({ compact = false, className }: LogoProps) {
  return (
    <span
      className={cn('inline-flex items-center gap-2 text-foreground', className)}
      aria-label={APP_NAME}
    >
      <MapPin className="size-7 shrink-0 text-primary" aria-hidden="true" />
      {!compact && <span className="text-base font-bold tracking-tight">{APP_NAME}</span>}
    </span>
  );
}
