import { describe, expect, it } from '@jest/globals';
import {
  buildPasswordResetEmail,
  buildVerificationEmail,
  buildWorkspaceInvitationEmail,
  escapeHtml,
} from './email-content';

describe('escapeHtml', () => {
  it('escapes HTML-sensitive characters', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;',
    );
  });
});

describe('buildVerificationEmail', () => {
  it('escapes the user name and preserves the action URL', () => {
    const url =
      'https://app.example.com/api/auth/verify-email?token=verify-token&callbackURL=%2Fdashboard';
    const content = buildVerificationEmail({
      name: 'Ada <Admin>',
      url,
    });

    expect(content.subject).toBe('Verify your LinkForge email');
    expect(content.html).toContain('Hi Ada &lt;Admin&gt;,');
    expect(content.html).toContain(
      'href="https://app.example.com/api/auth/verify-email?token=verify-token&amp;callbackURL=%2Fdashboard"',
    );
    expect(content.html).toContain('Verify email');
    expect(content.text).toContain('Hi Ada <Admin>,');
    expect(content.text).toContain(url);
  });

  it('uses a neutral greeting when the name is blank', () => {
    const content = buildVerificationEmail({
      name: '   ',
      url: 'https://app.example.com/verify',
    });

    expect(content.text).toContain('Hi there,');
    expect(content.html).toContain('Hi there,');
  });
});

describe('buildPasswordResetEmail', () => {
  it('includes the reset action and security guidance', () => {
    const url = 'https://app.example.com/reset-password?token=reset-token';
    const content = buildPasswordResetEmail({
      name: 'Grace',
      url,
    });

    expect(content.subject).toBe('Reset your LinkForge password');
    expect(content.html).toContain('Reset password');
    expect(content.html).toContain(
      'href="https://app.example.com/reset-password?token=reset-token"',
    );
    expect(content.text).toContain(url);
    expect(content.text).toContain('your password will not change');
  });
});

describe('buildWorkspaceInvitationEmail', () => {
  it('includes the inviter, workspace, role, URL, and expiry in HTML and text', () => {
    const content = buildWorkspaceInvitationEmail({
      inviterName: 'Ada Lovelace',
      workspaceName: 'R&D "Launch"',
      role: 'admin',
      acceptUrl: 'https://app.example.com/invitations/invite-token',
      expiresAt: '2026-12-23T14:05:00.000Z',
    });

    expect(content.subject).toBe('Ada Lovelace invited you to R&D "Launch" on LinkForge');
    expect(content.html).toContain('Hi Ada Lovelace has invited you');
    expect(content.html).toContain('R&amp;D &quot;Launch&quot;');
    expect(content.html).toContain('Role: <strong>Admin</strong>');
    expect(content.html).toContain('href="https://app.example.com/invitations/invite-token"');
    expect(content.html).toContain('2026-12-23 14:05 UTC');
    expect(content.text).toContain('Workspace: R&D "Launch"');
    expect(content.text).toContain('Role: Admin');
    expect(content.text).toContain('https://app.example.com/invitations/invite-token');
    expect(content.text).toContain('2026-12-23 14:05 UTC');
  });

  it('collapses whitespace and control characters in names and the subject', () => {
    const content = buildWorkspaceInvitationEmail({
      inviterName: '  Ada\nLovelace  ',
      workspaceName: 'Launch\r\nTeam',
      role: 'viewer',
      acceptUrl: 'https://app.example.com/invitations/invite-token',
      expiresAt: 'not-a-date',
    });

    expect(content.subject).toBe('Ada Lovelace invited you to Launch Team on LinkForge');
    expect(content.subject).not.toMatch(/[\r\n]/);
    expect(content.text).toContain('Workspace: Launch Team');
    expect(content.text).toContain('Role: Viewer');
    expect(content.text).toContain('not-a-date');
  });
});
