import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type AlertTone = 'error' | 'info' | 'success';

const TONE_CLASSES: Record<AlertTone, string> = {
  error: 'border-danger/25 bg-danger/5 text-danger',
  info: 'border-accent/20 bg-accent/5 text-ink',
  success: 'border-success/25 bg-success/5 text-success',
};

export function Alert({
  tone = 'info',
  children,
  className,
}: {
  tone?: AlertTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2.5 text-sm leading-6',
        TONE_CLASSES[tone],
        className,
      )}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      {children}
    </div>
  );
}
