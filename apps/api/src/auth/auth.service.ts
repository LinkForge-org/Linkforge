import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createAuth, type Auth } from '@linkforge/auth';
import { fromNodeHeaders } from 'better-auth/node';
import type { IncomingHttpHeaders } from 'node:http';
import { DatabaseService } from '../database/database.service';
import { WorkspaceProvisioningService } from '../workspaces/workspace-provisioning.service';
import { EmailService } from './email.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  readonly auth: Auth;

  constructor(
    config: ConfigService,
    database: DatabaseService,
    email: EmailService,
    provisioning: WorkspaceProvisioningService,
  ) {
    this.auth = createAuth(database.db, {
      secret: config.getOrThrow<string>('BETTER_AUTH_SECRET'),
      baseURL: config.getOrThrow<string>('BETTER_AUTH_URL'),
      trustedOrigins: [config.getOrThrow<string>('WEB_ORIGIN')],
      requireEmailVerification: true,
      sendVerificationEmail: (payload) =>
        this.deliverAuthEmail(() => email.sendVerificationEmail(payload)),
      sendResetPassword: (payload) =>
        this.deliverAuthEmail(() => email.sendPasswordResetEmail(payload)),
      onUserCreated: async (user) => {
        try {
          await provisioning.ensurePersonalWorkspace(user);
        } catch (error) {
          this.logger.error(
            JSON.stringify({
              event: 'auth.workspace_provisioning_failed',
              userId: user.id,
              error: error instanceof Error ? error.message : 'unknown error',
            }),
          );
        }
      },
    });
  }

  private async deliverAuthEmail(deliver: () => Promise<void>): Promise<void> {
    try {
      await deliver();
    } catch {
      return;
    }
  }

  getSession(headers: IncomingHttpHeaders) {
    return this.auth.api.getSession({
      headers: fromNodeHeaders(headers),
    });
  }
}
