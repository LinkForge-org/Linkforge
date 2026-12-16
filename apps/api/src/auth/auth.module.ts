import { Module } from '@nestjs/common';
import { WorkspaceProvisioningModule } from '../workspaces/workspace-provisioning.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailService } from './email.service';
import { PlatformAdminGuard } from './platform-admin.guard';
import { PlatformAdminService } from './platform-admin.service';
import { SessionGuard } from './session.guard';

@Module({
  imports: [WorkspaceProvisioningModule],
  controllers: [AuthController],
  providers: [AuthService, EmailService, PlatformAdminService, PlatformAdminGuard, SessionGuard],
  exports: [AuthService, EmailService, PlatformAdminGuard, PlatformAdminService, SessionGuard],
})
export class AuthModule {}
