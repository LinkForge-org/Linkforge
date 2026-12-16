import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalShell } from '@/components/legal-shell';
import { SUPPORT_EMAIL } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'The terms that govern use of the LinkForge URL shortening service.',
};

export default function TermsPage() {
  return (
    <LegalShell
      title="Terms of Service"
      summary="These terms govern your access to and use of LinkForge. By creating an account or using the service, you agree to them."
    >
      <h2>Using LinkForge</h2>
      <p>
        You may use LinkForge only in compliance with these terms, our{' '}
        <Link href="/acceptable-use">Acceptable Use Policy</Link>, and applicable law. You must be
        old enough to form a binding contract in your jurisdiction. If you use LinkForge for an
        organization, you represent that you have authority to bind that organization.
      </p>

      <h2>Accounts and workspace security</h2>
      <ul>
        <li>Provide accurate account information and keep it up to date.</li>
        <li>
          Keep your credentials and session devices secure and notify us of suspected unauthorized
          access.
        </li>
        <li>
          You are responsible for activity in your account and workspaces, including actions by
          members you invite.
        </li>
        <li>
          Do not share access in a way that circumvents workspace roles, rate limits, or security
          controls.
        </li>
      </ul>

      <h2>Your content</h2>
      <p>
        You retain ownership of the URLs, titles, and other content you submit. You grant LinkForge
        a limited license to host, process, and display that content as needed to operate, secure,
        and support the service. You represent that you have the rights needed to use and redirect
        to the destinations you configure.
      </p>

      <h2>Acceptable use</h2>
      <p>
        You may not use LinkForge to distribute malware, phishing pages, spam, illegal content, or
        other material prohibited by our <Link href="/acceptable-use">Acceptable Use Policy</Link>.
        We may remove content, pause or disable links, or suspend accounts to address abuse or
        protect users and the service.
      </p>

      <h2>Third-party destinations</h2>
      <p>
        Short links lead to websites and services operated by third parties. LinkForge does not
        control and is not responsible for those destinations, their content, or their privacy
        practices. Following a short link is at your own discretion.
      </p>

      <h2>Service availability and changes</h2>
      <p>
        We work to keep LinkForge available and secure, but the service is provided without a
        guarantee of uninterrupted or error-free operation. We may modify, suspend, or discontinue
        features, impose reasonable technical limits, or perform maintenance. Where practicable, we
        will give notice of changes that materially affect your use.
      </p>

      <h2>Fees</h2>
      <p>
        Some features may require a paid plan. Any applicable fees, billing terms, and cancellation
        options will be presented before you purchase a paid feature. Unless stated otherwise, fees
        are non-refundable to the extent permitted by law.
      </p>

      <h2>Termination</h2>
      <p>
        You may stop using the service and request account deletion at any time. We may suspend or
        terminate access if you violate these terms, if required by law, or if necessary to protect
        the service or others. Provisions that by their nature should survive termination, including
        payment obligations, disclaimers, and liability limits, will continue to apply.
      </p>

      <h2>Disclaimers and limitation of liability</h2>
      <p>
        To the fullest extent permitted by law, LinkForge is provided “as is” and “as available,”
        without implied warranties of merchantability, fitness for a particular purpose, and
        non-infringement. To the fullest extent permitted by law, LinkForge will not be liable for
        indirect, incidental, special, consequential, or punitive damages, or for lost profits,
        revenues, data, or goodwill. Our aggregate liability for claims relating to the service will
        not exceed the greater of the amount you paid us in the twelve months before the claim or
        one hundred US dollars.
      </p>

      <h2>Changes to these terms</h2>
      <p>
        We may update these terms from time to time. The updated version will be posted here with a
        new date. If a change is material, we will provide reasonable notice through the service or
        by email. Continued use after the effective date means you accept the updated terms.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms can be sent to{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalShell>
  );
}
