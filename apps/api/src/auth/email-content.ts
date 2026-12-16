import type { WorkspaceInvitationRole } from '@linkforge/contracts';

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export interface AuthEmailTemplateInput {
  name: string;
  url: string;
}

export interface WorkspaceInvitationTemplateInput {
  inviterName: string;
  workspaceName: string;
  role: WorkspaceInvitationRole;
  acceptUrl: string;
  expiresAt: string;
}

const ROLE_LABELS: Record<WorkspaceInvitationRole, string> = {
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function displayText(value: string, fallback: string): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  return normalized.length > 0 ? normalized : fallback;
}

function formatExpiry(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

function renderLayout(title: string, contentHtml: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:32px;">
      <p style="margin:0 0 24px;font-size:18px;font-weight:700;color:#0f172a;">LinkForge</p>
      ${contentHtml}
    </div>
  </body>
</html>`;
}

function renderParagraph(html: string): string {
  return `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#334155;">${html}</p>`;
}

function renderAction(url: string, label: string): string {
  const href = escapeHtml(url);

  return `<p style="margin:24px 0;"><a href="${href}" style="display:inline-block;padding:12px 20px;border-radius:8px;background-color:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;">${escapeHtml(label)}</a></p>
<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#64748b;word-break:break-all;">Or open this link: <a href="${href}" style="color:#2563eb;">${href}</a></p>`;
}

export function buildVerificationEmail(input: AuthEmailTemplateInput): EmailContent {
  const name = displayText(input.name, 'there');
  const html = renderLayout(
    'Verify your LinkForge email',
    [
      renderParagraph(`Hi ${escapeHtml(name)},`),
      renderParagraph('Confirm your email address to finish setting up your LinkForge account.'),
      renderAction(input.url, 'Verify email'),
      renderParagraph('If you did not create a LinkForge account, you can ignore this email.'),
    ].join('\n'),
  );
  const text = [
    `Hi ${name},`,
    '',
    'Confirm your email address to finish setting up your LinkForge account.',
    '',
    'Verify your email:',
    input.url,
    '',
    'If you did not create a LinkForge account, you can ignore this email.',
  ].join('\n');

  return {
    subject: 'Verify your LinkForge email',
    html,
    text,
  };
}

export function buildPasswordResetEmail(input: AuthEmailTemplateInput): EmailContent {
  const name = displayText(input.name, 'there');
  const html = renderLayout(
    'Reset your LinkForge password',
    [
      renderParagraph(`Hi ${escapeHtml(name)},`),
      renderParagraph('We received a request to reset your LinkForge password.'),
      renderAction(input.url, 'Reset password'),
      renderParagraph(
        'This link expires after a short time. If you did not request a password reset, you can ignore this email; your password will not change.',
      ),
    ].join('\n'),
  );
  const text = [
    `Hi ${name},`,
    '',
    'We received a request to reset your LinkForge password.',
    '',
    'Reset your password:',
    input.url,
    '',
    'This link expires after a short time. If you did not request a password reset, you can ignore this email; your password will not change.',
  ].join('\n');

  return {
    subject: 'Reset your LinkForge password',
    html,
    text,
  };
}

export function buildWorkspaceInvitationEmail(
  input: WorkspaceInvitationTemplateInput,
): EmailContent {
  const inviterName = displayText(input.inviterName, 'A workspace member');
  const workspaceName = displayText(input.workspaceName, 'a workspace');
  const roleLabel = ROLE_LABELS[input.role];
  const expiry = formatExpiry(input.expiresAt);
  const subject = `${inviterName} invited you to ${workspaceName} on LinkForge`;
  const html = renderLayout(
    'LinkForge workspace invitation',
    [
      renderParagraph(
        `Hi ${escapeHtml(inviterName)} has invited you to join a workspace on LinkForge.`,
      ),
      renderParagraph(
        `<strong>${escapeHtml(workspaceName)}</strong><br />Role: <strong>${escapeHtml(roleLabel)}</strong>`,
      ),
      renderAction(input.acceptUrl, 'Accept invitation'),
      renderParagraph(`This invitation expires on ${escapeHtml(expiry)}.`),
      renderParagraph(
        'Use a verified LinkForge account with this email address to accept. If you were not expecting this invitation, you can ignore this email.',
      ),
    ].join('\n'),
  );
  const text = [
    `${inviterName} has invited you to join a workspace on LinkForge.`,
    '',
    `Workspace: ${workspaceName}`,
    `Role: ${roleLabel}`,
    '',
    'Accept the invitation:',
    input.acceptUrl,
    '',
    `This invitation expires on ${expiry}.`,
    'Use a verified LinkForge account with this email address to accept. If you were not expecting this invitation, you can ignore this email.',
  ].join('\n');

  return {
    subject: subject.replace(/[\r\n]+/g, ' ').trim(),
    html,
    text,
  };
}
