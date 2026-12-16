'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import {
  ABUSE_REPORT_REASONS,
  type AbuseReportReason,
  type AbuseReportReceipt,
} from '@linkforge/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatDateTime } from '@/features/links/format';
import { ApiClientError, submitAbuseReport } from '@/lib/api-client';
import { ABUSE_REASON_LABELS, ABUSE_STATUS_LABELS } from './labels';

export function ReportAbuseForm() {
  const [reportedUrl, setReportedUrl] = useState('');
  const [reason, setReason] = useState<AbuseReportReason>('phishing');
  const [details, setDetails] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const [receipt, setReceipt] = useState<AbuseReportReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    try {
      const result = await submitAbuseReport({
        reportedUrl: reportedUrl.trim(),
        reason,
        details: details.trim() || undefined,
        reporterEmail: reporterEmail.trim() || undefined,
      });

      setReceipt(result);
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : 'The report could not be submitted. Check your connection and try again.',
      );
    } finally {
      setPending(false);
    }
  }

  function resetForm() {
    setReportedUrl('');
    setReason('phishing');
    setDetails('');
    setReporterEmail('');
    setError(null);
    setReceipt(null);
  }

  if (receipt) {
    return (
      <div className="space-y-5 rounded-xl border border-line bg-panel p-6">
        <Alert tone="success">Report received. Our moderation team will review it.</Alert>
        <dl className="space-y-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-muted">Reference</dt>
            <dd className="font-mono text-xs text-ink">{receipt.id}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-muted">Status</dt>
            <dd className="font-medium text-ink">{ABUSE_STATUS_LABELS[receipt.status]}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-muted">Submitted</dt>
            <dd className="text-ink">{formatDateTime(receipt.createdAt)}</dd>
          </div>
        </dl>
        <p className="text-sm leading-6 text-muted">
          Keep this reference if you need to follow up. We may contact you at the email address you
          provided if we need more information.
        </p>
        <Button variant="secondary" onClick={resetForm}>
          Submit another report
        </Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-5 rounded-xl border border-line bg-panel p-6"
      onSubmit={handleSubmit}
      noValidate
    >
      {error ? <Alert tone="error">{error}</Alert> : null}

      <Field
        label="Short link URL"
        htmlFor="reportedUrl"
        hint="Paste the full LinkForge short URL you want reviewed."
      >
        <Input
          id="reportedUrl"
          name="reportedUrl"
          type="url"
          inputMode="url"
          placeholder="https://example.com/r/abc1234"
          required
          maxLength={2048}
          value={reportedUrl}
          onChange={(event) => setReportedUrl(event.target.value)}
        />
      </Field>

      <Field label="Reason" htmlFor="reason">
        <Select
          id="reason"
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value as AbuseReportReason)}
        >
          {ABUSE_REPORT_REASONS.map((value) => (
            <option key={value} value={value}>
              {ABUSE_REASON_LABELS[value]}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label="Details"
        htmlFor="details"
        hint="Optional. Describe what happens at the destination and anything moderators should know."
      >
        <textarea
          id="details"
          name="details"
          rows={5}
          maxLength={4000}
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          className="w-full rounded-lg border border-line bg-panel px-3 py-2 text-sm text-ink shadow-[0_1px_1px_rgba(20,22,26,0.03)] outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/15"
        />
      </Field>

      <Field
        label="Your email"
        htmlFor="reporterEmail"
        hint="Optional. Shared only with the moderation team so we can follow up."
      >
        <Input
          id="reporterEmail"
          name="reporterEmail"
          type="email"
          autoComplete="email"
          maxLength={254}
          value={reporterEmail}
          onChange={(event) => setReporterEmail(event.target.value)}
        />
      </Field>

      <div className="space-y-3">
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Submitting report…' : 'Submit abuse report'}
        </Button>
        <p className="text-xs leading-5 text-muted">
          By submitting a report, you confirm the information is accurate to the best of your
          knowledge. See our <Link href="/privacy">Privacy Policy</Link> and{' '}
          <Link href="/acceptable-use">Acceptable Use Policy</Link>.
        </p>
      </div>
    </form>
  );
}
