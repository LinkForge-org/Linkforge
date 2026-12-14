import { Module } from '@nestjs/common';
import { WorkspaceProvisioningService } from './workspace-provisioning.service';

@Module({
  providers: [WorkspaceProvisioningService],
  exports: [WorkspaceProvisioningService],
})
export class WorkspaceProvisioningModule {}
