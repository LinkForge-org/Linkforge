import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { auditLogListQuerySchema, type AuditLogListPage } from '@linkforge/contracts';
import { SessionGuard } from '../auth/session.guard';
import { RequireWorkspacePermission } from '../workspaces/workspace-permission.decorator';
import { WorkspaceAccessGuard } from '../workspaces/workspace-access.guard';
import { AuditService } from './audit.service';

@ApiTags('audit')
@ApiCookieAuth('better-auth.session_token')
@Controller('workspaces/:workspaceId/audit-logs')
@UseGuards(SessionGuard, WorkspaceAccessGuard)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequireWorkspacePermission('audit:read')
  @ApiOperation({ summary: 'List workspace audit events' })
  @ApiParam({ name: 'workspaceId', description: 'Workspace UUID' })
  @ApiQuery({ name: 'action', required: false, description: 'Filter by action name' })
  @ApiQuery({ name: 'cursor', required: false, description: 'Opaque pagination cursor' })
  @ApiQuery({ name: 'limit', required: false, description: 'Page size, 1-100' })
  @ApiOkResponse({ description: 'Cursor-paginated audit events' })
  async list(
    @Param('workspaceId') workspaceId: string,
    @Query() query: unknown,
  ): Promise<AuditLogListPage> {
    return this.audit.list(workspaceId, auditLogListQuerySchema.parse(query));
  }
}
