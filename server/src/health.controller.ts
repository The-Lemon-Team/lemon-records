import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { FlowsIntegrationService } from './integrations/flows-integration.service';

@ApiTags('health')
@Controller()
export class HealthController {
  constructor(private readonly flows: FlowsIntegrationService) {}

  @Get('health')
  @ApiOperation({ summary: 'Service health check' })
  getHealth() {
    return { status: 'ok', service: 'lemon-records-api', timestamp: new Date().toISOString() };
  }

  @Get('shard/health')
  @ApiOperation({ summary: 'Lemon Core Project Shard diagnostic health & projection summary' })
  getShardHealth() {
    return this.flows.getShardHealth();
  }
}
