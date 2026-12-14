import type { LinkSummary } from '@linkforge/contracts';
import { Badge } from '@/components/ui/badge';

export function LinkStatusBadge({ link }: { link: Pick<LinkSummary, 'status' | 'isExpired'> }) {
  if (link.isExpired) {
    return <Badge tone="warning">Expired</Badge>;
  }

  if (link.status === 'active') {
    return <Badge tone="success">Active</Badge>;
  }

  if (link.status === 'paused') {
    return <Badge tone="warning">Paused</Badge>;
  }

  return <Badge tone="neutral">Disabled</Badge>;
}
