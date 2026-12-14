import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Account } from '@linkforge/contracts';
import { CurrentUser } from './current-user.decorator';
import { SessionGuard } from './session.guard';
import type { AuthenticatedUser } from './auth.types';

@ApiTags('auth')
@ApiCookieAuth('better-auth.session_token')
@Controller('me')
@UseGuards(SessionGuard)
export class AuthController {
  @Get()
  @ApiOperation({ summary: 'Return the authenticated account' })
  @ApiOkResponse({ description: 'The current authenticated user' })
  @ApiUnauthorizedResponse({ description: 'No valid session cookie was provided' })
  getAccount(@CurrentUser() user: AuthenticatedUser): { data: Account } {
    return {
      data: {
        user,
      },
    };
  }
}
