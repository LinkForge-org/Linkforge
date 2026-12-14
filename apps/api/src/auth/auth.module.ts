import { Module } from '@nestjs/common';
import { WorkspaceProvisioningModule } from '../workspaces/workspace-provisioning.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailService } from './email.service';
import { SessionGuard } from './session.guard';

@Module({
  imports: [WorkspaceProvisioningModule],
  controllers: [AuthController],
  providers: [AuthService, EmailService, SessionGuard],
  exports: [AuthService, SessionGuard],
})
export class AuthModule {}
