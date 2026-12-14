import { Module } from '@nestjs/common';
import { PlatformDomainService } from './platform-domain.service';

@Module({
  providers: [PlatformDomainService],
})
export class DomainsModule {}
