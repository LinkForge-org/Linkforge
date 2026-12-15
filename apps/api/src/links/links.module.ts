import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RedirectsModule } from '../redirects/redirects.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { LinksController } from './links.controller';
import { LinksService } from './links.service';

@Module({
  imports: [AuthModule, WorkspacesModule, RedirectsModule],
  controllers: [LinksController],
  providers: [LinksService],
})
export class LinksModule {}
