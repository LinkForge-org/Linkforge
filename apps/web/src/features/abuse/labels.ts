import type { AbuseReportReason, AbuseReportStatus } from '@linkforge/contracts';

export const ABUSE_REASON_LABELS: Record<AbuseReportReason, string> = {
  phishing: 'Phishing or credential theft',
  malware: 'Malware or malicious software',
  spam: 'Spam or unsolicited bulk messages',
  harassment: 'Harassment, threats, or hate',
  copyright: 'Copyright or trademark infringement',
  other: 'Other harmful or illegal content',
};

export const ABUSE_STATUS_LABELS: Record<AbuseReportStatus, string> = {
  open: 'Open',
  reviewing: 'Reviewing',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
};

export function abuseStatusTone(
  status: AbuseReportStatus,
): 'neutral' | 'warning' | 'success' | 'danger' {
  switch (status) {
    case 'open':
      return 'danger';
    case 'reviewing':
      return 'warning';
    case 'resolved':
      return 'success';
    case 'dismissed':
      return 'neutral';
  }
}
