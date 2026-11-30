import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  MessageEvent,
  Param,
  Patch,
  Post,
  Query,
  Sse,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { map, Observable } from 'rxjs';
import type { RecordLikesWindow } from '@lemon/records-sdk';
import { FlowsIntegrationService } from '../integrations/flows-integration.service';
import { HeroesIntegrationService } from '../integrations/heroes-integration.service';
import { SeasonsIntegrationService } from '../integrations/seasons-integration.service';
import {
  AddRecordLikeDto,
  AttachSeasonsNoteDto,
  Base64UploadDto,
  CreateBoardDto,
  CreateEntryDto,
  ExtendStreakDto,
  MoveEntryPositionDto,
  PinEntryToBoardDto,
  RewriteLivingRecordDto,
  SpeakEventDto,
  UpdateBoardDto,
} from './records.dto';
import { RecordsBusService } from './records-bus.service';
import { RecordsService } from './records.service';

@ApiTags('records')
@Controller('records')
export class RecordsController {
  constructor(
    private readonly recordsService: RecordsService,
    private readonly bus: RecordsBusService,
    private readonly heroes: HeroesIntegrationService,
    private readonly seasons: SeasonsIntegrationService,
    private readonly flows: FlowsIntegrationService,
  ) {}

  @Get('heroes')
  @ApiOperation({ summary: 'List active character roster for Puppet Mode' })
  listHeroes() {
    return this.heroes.listHeroes();
  }

  @Get('projection')
  @ApiOperation({ summary: 'Get materialised Lemon Core PROJECTION state (board leaders & actor standings)' })
  getProjection() {
    return this.flows.getProjectionState();
  }

  @Sse('stream')
  @ApiOperation({ summary: 'Real-time SSE event stream for Lemon Records UI' })
  stream(): Observable<MessageEvent> {
    return this.bus.events$.pipe(map((packet) => ({ data: packet })));
  }

  @Get('boards')
  @ApiOperation({ summary: 'List all multiboards' })
  listBoards() {
    return this.recordsService.listBoards();
  }

  @Post('boards')
  @ApiOperation({ summary: 'Create a new Top / Free Canvas board' })
  createBoard(@Body() dto: CreateBoardDto) {
    return this.recordsService.createBoard(dto);
  }

  @Get('boards/:idOrSlug/board')
  @ApiOperation({ summary: 'Get full board view (podium, entries, 2D pins, crown events)' })
  getBoardView(
    @Param('idOrSlug') idOrSlug: string,
    @Query('window') window?: RecordLikesWindow,
  ) {
    return this.recordsService.getBoardView(idOrSlug, window || 'all');
  }

  @Patch('boards/:idOrSlug')
  @ApiOperation({ summary: 'Update board settings (vibe, landscape, rankingMode)' })
  updateBoard(@Param('idOrSlug') idOrSlug: string, @Body() dto: UpdateBoardDto) {
    return this.recordsService.updateBoard(idOrSlug, dto);
  }

  @Delete('boards/:idOrSlug')
  @ApiOperation({ summary: 'Delete a non-main board' })
  deleteBoard(@Param('idOrSlug') idOrSlug: string) {
    return this.recordsService.deleteBoard(idOrSlug);
  }

  @Post('entries')
  @ApiOperation({ summary: 'Create a free-placed entry or upsert a Living Record slot' })
  createEntry(@Body() dto: CreateEntryDto) {
    return this.recordsService.createEntry(dto);
  }

  @Get('entries/:id')
  @ApiOperation({ summary: 'Get entry details with Living Record revisions and time-stamped likes' })
  getEntryDetail(@Param('id') id: string) {
    return this.recordsService.getEntryDetail(id);
  }

  @Patch('entries/:id/rewrite')
  @ApiOperation({ summary: 'Rewrite a Living Record slot (archives previous holder in RecordRevision & NoteVersion)' })
  rewriteLivingRecord(@Param('id') id: string, @Body() dto: RewriteLivingRecordDto) {
    return this.recordsService.rewriteLivingRecord(id, dto);
  }

  @Patch('entries/:id/position')
  @ApiOperation({ summary: 'Move a card freely in 2D (posX, posY, zIndex) or across multiboards' })
  moveEntryPosition(@Param('id') id: string, @Body() dto: MoveEntryPositionDto) {
    return this.recordsService.moveEntryPosition(id, dto);
  }

  @Patch('entries/:id/extend-streak')
  @ApiOperation({ summary: 'Extend an active streak by +1 day with optional fresh screenshot' })
  extendStreak(@Param('id') id: string, @Body() dto: ExtendStreakDto) {
    return this.recordsService.extendStreak(id, dto);
  }

  @Delete('entries/:id')
  @ApiOperation({ summary: 'Delete an entry' })
  deleteEntry(@Param('id') id: string) {
    return this.recordsService.deleteEntry(id);
  }

  @Post('entries/:id/likes')
  @ApiOperation({ summary: 'Add a repeatable time-stamped character like' })
  addLike(@Param('id') id: string, @Body() dto: AddRecordLikeDto) {
    return this.recordsService.addLike(id, dto);
  }

  @Get('entries/:id/likes')
  @ApiOperation({ summary: 'List chronological character likes for an entry' })
  listLikes(@Param('id') id: string, @Query('window') window?: RecordLikesWindow) {
    return this.recordsService.listLikes(id, window || 'all');
  }

  @Delete('likes/:likeId')
  @ApiOperation({ summary: 'Undo or delete a specific like by ID and recompute standings' })
  removeLike(@Param('likeId') likeId: string) {
    return this.recordsService.removeLike(likeId);
  }

  @Post('boards/:idOrSlug/pins')
  @ApiOperation({ summary: 'Pin an existing record entry onto a board (e.g., Main Tops) at (posX, posY)' })
  pinEntry(@Param('idOrSlug') idOrSlug: string, @Body() dto: PinEntryToBoardDto) {
    return this.recordsService.pinEntryToBoard(idOrSlug, dto);
  }

  @Patch('pins/:pinId/position')
  @ApiOperation({ summary: 'Move a pinned card in 2D (posX, posY, zIndex)' })
  movePin(@Param('pinId') pinId: string, @Body() dto: { posX: number; posY: number; zIndex?: number }) {
    return this.recordsService.movePinPosition(pinId, dto.posX, dto.posY, dto.zIndex);
  }

  @Delete('pins/:pinId')
  @ApiOperation({ summary: 'Unpin a card from a board' })
  removePin(@Param('pinId') pinId: string) {
    return this.recordsService.removePin(pinId);
  }

  @Get('seasons/notes')
  @ApiOperation({ summary: 'Browse/search Lemon Seasons notes to attach to any Top board' })
  searchSeasonsNotes(
    @Query('search') search?: string,
    @Query('feedSlug') feedSlug?: string,
    @Query('limit') limit?: string,
  ) {
    return this.seasons.searchNotes({
      search,
      feedSlug,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Post('boards/:idOrSlug/attach-seasons-note')
  @ApiOperation({ summary: 'Attach an existing Lemon Seasons note at (posX, posY) on a board' })
  attachSeasonsNote(@Param('idOrSlug') idOrSlug: string, @Body() dto: AttachSeasonsNoteDto) {
    return this.recordsService.attachSeasonsNoteToBoard(idOrSlug, dto);
  }

  @Get('actors/standings')
  @ApiOperation({ summary: 'Get character leaderboard (crowns, records, likes received & given)' })
  getActorStandings() {
    return this.recordsService.getActorStandings();
  }

  @Post('events/speak')
  @ApiOperation({ summary: 'Post a character speech bubble into the board chronicle' })
  speakEvent(@Body() dto: SpeakEventDto) {
    return this.recordsService.speakEvent(dto);
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload screenshot file (multipart form-data)' })
  uploadMultipart(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('File is required');
    return this.recordsService.saveUploadedMedia(file.originalname, file.mimetype, file.buffer);
  }

  @Post('upload-base64')
  @ApiOperation({ summary: 'Upload pasted Ctrl+V screenshot (data URL or base64)' })
  uploadBase64(@Body() dto: Base64UploadDto) {
    const raw = dto.dataBase64.trim();
    const match = raw.match(/^data:([^;]+);base64,(.+)$/i);
    const mimeType = match ? match[1] : dto.mimeType || 'image/png';
    const base64Payload = match ? match[2] : raw;
    const buffer = Buffer.from(base64Payload, 'base64');
    if (buffer.length === 0) throw new BadRequestException('Invalid base64 image payload');
    return this.recordsService.saveUploadedMedia(dto.filename || 'paste.png', mimeType, buffer);
  }
}
