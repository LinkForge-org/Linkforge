import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full rounded-lg border border-line bg-panel px-3 py-2 text-sm text-ink shadow-[0_1px_1px_rgba(20,22,26,0.03)] outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:bg-canvas',
        className,
      )}
      {...props}
    />
  );
}
