import type { Metadata } from 'next';
import { InvitationAcceptance } from '@/features/workspaces/invitation-acceptance';

export const metadata: Metadata = {
  title: 'Workspace invitation',
};

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  return <InvitationAcceptance token={token} />;
}
