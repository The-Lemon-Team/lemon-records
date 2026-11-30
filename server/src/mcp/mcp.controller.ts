import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RECORDS_MCP_TOOLS, RecordsMcpExecutor } from './records-mcp.executor';

@ApiTags('mcp')
@Controller('mcp')
export class McpController {
  constructor(private readonly executor: RecordsMcpExecutor) {}

  @Get('tools')
  @ApiOperation({ summary: 'List Lemon Records MCP tool contracts' })
  listTools() {
    return { tools: RECORDS_MCP_TOOLS };
  }

  @Post()
  @ApiOperation({ summary: 'JSON-RPC 2.0 MCP endpoint for Lemon Records' })
  handleRpc(@Body() body: { id?: unknown; method: string; params?: Record<string, any> }) {
    return this.executor.handleJsonRpc(body);
  }
}
