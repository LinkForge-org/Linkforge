import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalShell } from '@/components/legal-shell';

export const metadata: Metadata = {
  title: 'Acceptable Use Policy',
  description: 'What is and is not allowed on the LinkForge URL shortening platform.',
};

export default function AcceptableUsePage() {
  return (
    <LegalShell
      title="Acceptable Use Policy"
      summary="LinkForge exists to make sharing links safer and clearer. This policy describes the conduct and content we prohibit."
    >
      <h2>Prohibited uses</h2>
      <p>You may not use LinkForge, or create short links, to:</p>
      <ul>
        <li>
          deceive people into revealing credentials, financial information, or personal data,
          including phishing, fake login pages, or impersonation of trusted brands;
        </li>
        <li>
          distribute malware, ransomware, spyware, command-and-control infrastructure, or exploit
          kits;
        </li>
        <li>
          facilitate fraud, scams, unauthorized access, identity theft, or evasion of security
          controls;
        </li>
        <li>
          send spam, unsolicited bulk messages, or links designed to manipulate advertising or
          engagement metrics;
        </li>
        <li>
          harass, threaten, stalk, dox, or incite violence or harm against any person or group;
        </li>
        <li>
          publish or distribute child sexual abuse material, non-consensual intimate imagery, or
          content that violates applicable law;
        </li>
        <li>
          infringe intellectual property or other rights, including counterfeit goods and
          unauthorized copyrighted material;
        </li>
        <li>
          distribute illegal drugs, unlicensed weapons, or other goods and services prohibited by
          applicable law;
        </li>
        <li>
          conceal a destination through cloaking, deceptive redirects, or automatic downloads; or
        </li>
        <li>
          probe, overload, or bypass rate limits, access controls, or other protections of the
          service.
        </li>
      </ul>

      <h2>Responsible link management</h2>
      <ul>
        <li>Only shorten destinations you are authorized to share.</li>
        <li>Use clear titles and avoid misleading claims about where a link leads.</li>
        <li>
          Promptly disable links that stop pointing to legitimate content or become compromised.
        </li>
        <li>Keep workspace credentials and member access under appropriate control.</li>
      </ul>

      <h2>Enforcement</h2>
      <p>
        We review abuse reports and may investigate links, destination pages, and relevant account
        activity. Depending on severity and risk, we may remove content, pause or disable links,
        restrict workspace functionality, suspend or terminate accounts, preserve evidence, or
        report conduct to law enforcement or affected parties. Action may be taken without prior
        notice when necessary to prevent harm. If you believe we made a mistake, contact us and we
        will review the decision.
      </p>

      <h2>Reporting abuse</h2>
      <p>
        If you encounter a LinkForge short link used for phishing, malware, spam, harassment, or
        other harmful activity, please <Link href="/report-abuse">submit an abuse report</Link>.
        Include the full short URL and any context that helps our moderation team assess it. Do not
        interact with suspicious destinations or enter credentials after following an untrusted
        link.
      </p>

      <h2>Related policies</h2>
      <p>
        This policy is part of our <Link href="/terms">Terms of Service</Link>. Our{' '}
        <Link href="/privacy">Privacy Policy</Link> explains how we process reports and security
        data.
      </p>
    </LegalShell>
  );
}
