'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { copyText } from '@/lib/clipboard';

export function CopyLinkButton({
  value,
  label = 'Copy',
  className,
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (status === 'idle') {
      return;
    }

    const timeout = window.setTimeout(() => setStatus('idle'), 2000);

    return () => window.clearTimeout(timeout);
  }, [status]);

  async function handleCopy() {
    try {
      await copyText(value);
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  }

  return (
    <span className={className}>
      <Button variant="secondary" onClick={handleCopy} className="px-3 py-1.5 text-xs">
        {status === 'copied' ? 'Copied' : status === 'error' ? 'Copy failed' : label}
      </Button>
      <span className="sr-only" aria-live="polite">
        {status === 'copied'
          ? 'Short link copied to clipboard'
          : status === 'error'
            ? 'Could not copy short link'
            : ''}
      </span>
    </span>
  );
}
