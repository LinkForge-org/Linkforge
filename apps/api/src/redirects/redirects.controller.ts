import { Controller, Get, Header, Headers, Param, Redirect } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RedirectsService } from './redirects.service';
import type { RedirectTarget } from './redirect.types';

@ApiTags('redirects')
@Controller('r')
export class RedirectsController {
  constructor(private readonly redirects: RedirectsService) {}

  @Get(':shortCode')
  @Redirect()
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Header('X-Robots-Tag', 'noindex')
  @ApiOperation({ summary: 'Resolve a short link and redirect to its destination' })
  @ApiParam({ name: 'shortCode', description: 'Case-sensitive short code' })
  @ApiResponse({ status: 302, description: 'Redirect to the configured destination' })
  @ApiResponse({ status: 404, description: 'Link or domain not found' })
  @ApiResponse({ status: 410, description: 'Link expired, disabled, or over its click limit' })
  async redirect(
    @Param('shortCode') shortCode: string,
    @Headers('host') host: string | undefined,
    @Headers('referer') referrer: string | undefined,
    @Headers('user-agent') userAgent: string | undefined,
  ): Promise<RedirectTarget> {
    return this.redirects.resolve(host, shortCode, { referrer, userAgent });
  }
}
