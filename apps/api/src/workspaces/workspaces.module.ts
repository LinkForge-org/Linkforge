import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { InvitationsController } from './invitations.controller';
import { WorkspaceAccessGuard } from './workspace-access.guard';
import { WorkspaceAccessService } from './workspace-access.service';
import { WorkspaceMembersController } from './workspace-members.controller';
import { WorkspaceMembersService } from './workspace-members.service';
import { WorkspaceProvisioningModule } from './workspace-provisioning.module';
import { WorkspacesController } from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

@Module({
  imports: [AuthModule, WorkspaceProvisioningModule],
  controllers: [WorkspacesController, WorkspaceMembersController, InvitationsController],
  providers: [
    WorkspaceAccessService,
    WorkspaceAccessGuard,
    WorkspaceMembersService,
    WorkspacesService,
  ],
  exports: [WorkspaceAccessService, WorkspaceAccessGuard, WorkspacesService],
})
export class WorkspacesModule {}
