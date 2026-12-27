import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { QueryAuditDto } from './dto/query-audit.dto';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { P } from '../common/constants/permissions';

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  /** Admin review of the activity log (Requirements section 5 "Audit review"). Read-only by design. */
  @Get()
  @RequirePermissions(P.AUDIT_VIEW)
  search(@Query() query: QueryAuditDto) {
    return this.audit.search(query);
  }

  @Get('facets')
  @RequirePermissions(P.AUDIT_VIEW)
  facets() {
    return this.audit.facets();
  }
}
