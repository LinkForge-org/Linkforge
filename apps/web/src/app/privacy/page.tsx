import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalShell } from '@/components/legal-shell';
import { SUPPORT_EMAIL } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How LinkForge collects, uses, and protects personal information.',
};

export default function PrivacyPage() {
  return (
    <LegalShell
      title="Privacy Policy"
      summary="This policy explains what information LinkForge processes, why we process it, and the choices available to you."
    >
      <h2>Scope</h2>
      <p>
        LinkForge provides a URL shortening and link analytics service for teams. This policy covers
        the LinkForge website, API, redirect service, and dashboards. It does not cover third-party
        websites you reach through a short link; their own privacy practices apply.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li>
          <strong>Account information.</strong> Your name, email address, verification status, and
          authentication data needed to create and secure an account. Passwords are managed by our
          authentication library and are not visible to LinkForge operators.
        </li>
        <li>
          <strong>Workspace and link content.</strong> Workspace names, memberships, roles, short
          links, destination URLs, titles, status settings, expiry times, and click limits.
        </li>
        <li>
          <strong>Abuse reports.</strong> The reported URL, selected reason, optional details, and
          an optional reporter email address that you choose to provide.
        </li>
        <li>
          <strong>Click analytics.</strong> When someone follows a short link, we may record the
          workspace and link identifiers, event time, referring hostname (when the browser sends
          one), and whether the request appears to be a bot. Click analytics do not use advertising
          cookies or store raw IP addresses, and they are not used to build cross-site profiles.
        </li>
        <li>
          <strong>Security and operational data.</strong> Request metadata such as IP address, user
          agent, request IDs, and timestamps may be processed in service logs and by our
          infrastructure providers to deliver, secure, and troubleshoot the service. Rate-limit
          counters use hashed identifiers, and audit records store a keyed hash of the IP address
          rather than the raw address.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        Signed-in users receive a strictly necessary session cookie used to keep them signed in and
        protect their account. We do not use advertising cookies or third-party tracking pixels.
      </p>

      <h2>How we use information</h2>
      <ul>
        <li>
          Provide, maintain, and secure LinkForge, including authentication and workspace access
          control.
        </li>
        <li>Operate redirects and produce aggregate click analytics for workspace members.</li>
        <li>Prevent fraud, spam, phishing, malware, and other abuse, and review abuse reports.</li>
        <li>Respond to support requests, enforce our terms, and comply with legal obligations.</li>
      </ul>

      <h2>Sharing</h2>
      <p>
        We do not sell personal information. We share information with infrastructure providers that
        host our application, database, cache, and email delivery, under agreements that limit their
        use of it. We may disclose information when required by law, to protect the rights and
        safety of LinkForge or others, or as part of a merger, acquisition, or sale of assets.
        Workspace members can see link data, analytics, and certain audit events for their
        workspace.
      </p>

      <h2>Retention</h2>
      <p>
        We retain account and workspace data while the account is active and for a reasonable period
        afterward for backup, security, and legal purposes. Click events and abuse reports are kept
        only as long as needed for the purposes described above and for operational backups. Audit
        and security logs are retained for a limited operational period unless needed to investigate
        misuse.
      </p>

      <h2>Security</h2>
      <p>
        We use technical and organizational controls including encrypted transport in production,
        role-based access control, tenant isolation, secret management, and rate limiting. No method
        of transmission or storage is completely secure, so we cannot guarantee absolute security.
      </p>

      <h2>Your choices and rights</h2>
      <p>
        Depending on your location, you may have the right to access, correct, export, or delete
        personal information, object to or restrict certain processing, or lodge a complaint with a
        regulator. To make a request, contact{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. We may need to verify your identity
        before acting on a request.
      </p>

      <h2>Children</h2>
      <p>
        LinkForge is not directed to children under 13, and we do not knowingly collect personal
        information from them. If you believe a child has provided information, contact us so we can
        delete it.
      </p>

      <h2>Changes</h2>
      <p>
        We may update this policy as the service evolves. We will post the updated version here and
        change the date above. Material changes will be communicated through the service or by email
        where appropriate.
      </p>

      <h2>Contact</h2>
      <p>
        For privacy questions, contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. To
        report a malicious short link, use our{' '}
        <Link href="/report-abuse">abuse reporting form</Link>.
      </p>
    </LegalShell>
  );
}
