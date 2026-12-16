import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AbuseAdminController } from './abuse-admin.controller';
import { AbuseController } from './abuse.controller';
import { AbuseService } from './abuse.service';

@Module({
  imports: [AuthModule],
  controllers: [AbuseController, AbuseAdminController],
  providers: [AbuseService],
})
export class AbuseModule {}
