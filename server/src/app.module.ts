import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health.controller';
import { FlowsIntegrationService } from './integrations/flows-integration.service';
import { HeroesIntegrationService } from './integrations/heroes-integration.service';
import { SeasonsIntegrationService } from './integrations/seasons-integration.service';
import { McpController } from './mcp/mcp.controller';
import { RecordsMcpExecutor } from './mcp/records-mcp.executor';
import { RecordsBusService } from './records/records-bus.service';
import { RecordsController } from './records/records.controller';
import { RecordsService } from './records/records.service';

@Module({
  imports: [DatabaseModule],
  controllers: [HealthController, RecordsController, McpController],
  providers: [
    RecordsBusService,
    HeroesIntegrationService,
    SeasonsIntegrationService,
    FlowsIntegrationService,
    RecordsService,
    RecordsMcpExecutor,
  ],
})
export class AppModule {}
