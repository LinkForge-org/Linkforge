import type { Metadata } from 'next';
import { LegalShell } from '@/components/legal-shell';
import { ReportAbuseForm } from '@/features/abuse/report-abuse-form';

export const metadata: Metadata = {
  title: 'Report abuse',
  description: 'Report a LinkForge short link used for phishing, malware, spam, or other abuse.',
};

export default function ReportAbusePage() {
  return (
    <LegalShell
      title="Report abuse"
      summary="Use this form to report a LinkForge short link that leads to phishing, malware, spam, harassment, or other harmful content."
    >
      <div className="space-y-4">
        <p>
          Please do not interact with a suspicious destination or enter credentials after following
          an untrusted link. If you are in immediate danger, contact local emergency services.
        </p>
        <p>
          Reports are reviewed by the LinkForge moderation team. Providing your email is optional,
          but it lets us ask follow-up questions. Submissions are rate limited to protect the queue
          from automated abuse.
        </p>
      </div>

      <div className="mt-8">
        <ReportAbuseForm />
      </div>
    </LegalShell>
  );
}
