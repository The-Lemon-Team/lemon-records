import { Injectable } from '@nestjs/common';
import { FlowsIntegrationService } from '../integrations/flows-integration.service';
import { RecordsService } from '../records/records.service';

export const RECORDS_MCP_TOOLS = [
  {
    name: 'list_boards',
    description: 'List all multiboards in Lemon Records / Tops',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_board_view',
    description: 'Get podium, free 2D entries, pins, and events for a board',
    inputSchema: {
      type: 'object',
      properties: {
        boardIdOrSlug: { type: 'string' },
        window: { type: 'string', enum: ['all', '24h', '7d', '30d'] },
      },
      required: ['boardIdOrSlug'],
    },
  },
  {
    name: 'submit_record',
    description: 'Create a free-placed post/note or upsert a Living Record slot at (posX, posY)',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        entryKind: { type: 'string', enum: ['LIVING_RECORD', 'LIKED_POST', 'STREAK', 'ATTACHED_NOTE', 'ZONE_LABEL'] },
        slotKey: { type: 'string' },
        actorId: { type: 'string' },
        title: { type: 'string' },
        text: { type: 'string' },
        numericValue: { type: 'number' },
        posX: { type: 'number' },
        posY: { type: 'number' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['boardId', 'actorId', 'title'],
    },
  },
  {
    name: 'rewrite_living_record',
    description: 'Update a single Living Record note while archiving previous champion to RecordRevision & NoteVersion',
    inputSchema: {
      type: 'object',
      properties: {
        entryId: { type: 'string' },
        actorId: { type: 'string' },
        numericValue: { type: 'number' },
        text: { type: 'string' },
        forceReplace: { type: 'boolean' },
      },
      required: ['entryId', 'actorId'],
    },
  },
  {
    name: 'like_record',
    description: 'Add a repeatable time-stamped character like to an entry',
    inputSchema: {
      type: 'object',
      properties: {
        entryId: { type: 'string' },
        actorId: { type: 'string' },
        weight: { type: 'number' },
        note: { type: 'string' },
      },
      required: ['entryId', 'actorId'],
    },
  },
  {
    name: 'move_record',
    description: 'Move a card in 2D (posX, posY) or to another board',
    inputSchema: {
      type: 'object',
      properties: {
        entryId: { type: 'string' },
        posX: { type: 'number' },
        posY: { type: 'number' },
        boardId: { type: 'string' },
      },
      required: ['entryId', 'posX', 'posY'],
    },
  },
  {
    name: 'attach_seasons_note',
    description: 'Attach an existing Lemon Seasons note onto a board at (posX, posY)',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        seasonsNoteId: { type: 'string' },
        posX: { type: 'number' },
        posY: { type: 'number' },
      },
      required: ['boardId', 'seasonsNoteId'],
    },
  },
  {
    name: 'get_projection_state',
    description: 'Read materialised Lemon Core PROJECTION state (board leaders & actor standings)',
    inputSchema: { type: 'object', properties: {} },
  },
];

@Injectable()
export class RecordsMcpExecutor {
  constructor(
    private readonly recordsService: RecordsService,
    private readonly flows: FlowsIntegrationService,
  ) {}

  async handleJsonRpc(body: { id?: unknown; method: string; params?: Record<string, any> }) {
    const id = body.id ?? null;
    if (body.method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'lemon-records-mcp', version: '0.1.0' },
          capabilities: { tools: {} },
        },
      };
    }

    if (body.method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: RECORDS_MCP_TOOLS } };
    }

    if (body.method === 'tools/call') {
      const name = String(body.params?.name || '');
      const args = (body.params?.arguments || {}) as Record<string, any>;
      try {
        const output = await this.executeTool(name, args);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(output, null, 2) }] },
        };
      } catch (err) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
        };
      }
    }

    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown method: ${body.method}` } };
  }

  async executeTool(name: string, args: Record<string, any>): Promise<unknown> {
    switch (name) {
      case 'list_boards':
        return this.recordsService.listBoards();
      case 'get_board_view':
        return this.recordsService.getBoardView(args.boardIdOrSlug, args.window || 'all');
      case 'submit_record':
        return this.recordsService.createEntry(args as any);
      case 'rewrite_living_record':
        return this.recordsService.rewriteLivingRecord(args.entryId, args as any);
      case 'like_record':
        return this.recordsService.addLike(args.entryId, args as any);
      case 'move_record':
        return this.recordsService.moveEntryPosition(args.entryId, args as any);
      case 'attach_seasons_note':
        return this.recordsService.attachSeasonsNoteToBoard(args.boardId, args as any);
      case 'get_projection_state':
        return this.flows.getProjectionState();
      default:
        throw new Error(`Unknown MCP tool '${name}'`);
    }
  }
}
