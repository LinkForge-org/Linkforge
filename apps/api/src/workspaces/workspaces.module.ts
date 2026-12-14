import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkspaceAccessGuard } from './workspace-access.guard';
import { WorkspaceAccessService } from './workspace-access.service';
import { WorkspaceProvisioningModule } from './workspace-provisioning.module';
import { WorkspacesController } from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

@Module({
  imports: [AuthModule, WorkspaceProvisioningModule],
  controllers: [WorkspacesController],
  providers: [WorkspaceAccessService, WorkspaceAccessGuard, WorkspacesService],
  exports: [WorkspaceAccessService, WorkspaceAccessGuard, WorkspacesService],
})
export class WorkspacesModule {}
