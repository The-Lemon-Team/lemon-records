import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import {
  ActorStanding,
  RecordBoard,
  RecordBoardPin,
  RecordCrownEvent,
  RecordEntry,
  RecordLike,
  RecordLikesWindow,
  RecordRevision,
  RecordsBoardView,
} from '@lemon/records-sdk';
import { DatabaseService } from '../database/database.service';
import { FlowsIntegrationService } from '../integrations/flows-integration.service';
import { HeroesIntegrationService } from '../integrations/heroes-integration.service';
import { SeasonsIntegrationService } from '../integrations/seasons-integration.service';
import {
  AddRecordLikeDto,
  AttachSeasonsNoteDto,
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
import { buildSeedData } from './records.seed';
import {
  buildActorStandings,
  computePatronsForLikes,
  rankBoardEntries,
  resolveWindowCutoff,
  shouldPromoteLivingRewrite,
  slugifyBoard,
} from './records.store-helpers';

@Injectable()
export class RecordsService implements OnModuleInit {
  private readonly logger = new Logger(RecordsService.name);
  private readonly uploadsRoot = path.resolve(process.env.LEMON_RECORDS_UPLOADS_DIR || 'uploads/records');

  private boards: RecordBoard[] = [];
  private entries: RecordEntry[] = [];
  private revisions: RecordRevision[] = [];
  private likes: RecordLike[] = [];
  private pins: RecordBoardPin[] = [];
  private events: RecordCrownEvent[] = [];

  constructor(
    private readonly db: DatabaseService,
    private readonly bus: RecordsBusService,
    private readonly heroes: HeroesIntegrationService,
    private readonly seasons: SeasonsIntegrationService,
    private readonly flows: FlowsIntegrationService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.initializeStore();
    void this.flows.ensureCoreFlowsAndRegister();
    void this.seasons.ensureTopology(this.boards);
    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'startup');
  }

  private async initializeStore(): Promise<void> {
    if (this.db.isAvailable) {
      const { rows: existingBoards } = await this.db.query<any>(
        `SELECT * FROM record_boards ORDER BY sort_order ASC, created_at ASC`,
      );
      if (existingBoards.length === 0) {
        const seed = buildSeedData();
        this.boards = seed.boards;
        this.entries = seed.entries;
        this.revisions = seed.revisions;
        this.likes = seed.likes;
        this.pins = seed.pins;
        this.events = seed.events;
        await this.persistFullSeedToDb();
      } else {
        await this.loadAllFromDb();
      }
      return;
    }

    const seed = buildSeedData();
    this.boards = seed.boards;
    this.entries = seed.entries;
    this.revisions = seed.revisions;
    this.likes = seed.likes;
    this.pins = seed.pins;
    this.events = seed.events;
  }

  // =========================================================================
  // BOARDS (MULTIBOARDS)
  // =========================================================================

  listBoards(): RecordBoard[] {
    return [...this.boards]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((board) => {
        const boardEntries = this.entries.filter((e) => e.boardId === board.id && e.entryKind !== 'ZONE_LABEL');
        const ranked = rankBoardEntries(board, boardEntries, this.likes, 'all').sort(
          (a, b) => (a.rank ?? 9999) - (b.rank ?? 9999),
        );
        const top = ranked[0];
        const pinCount = this.pins.filter((p) => p.boardId === board.id).length;
        const summary = top
          ? top.numericValue !== null && top.numericValue !== undefined
            ? `${top.actorName}: ${top.numericValue} ${top.unitLabel || board.unitLabel}`.trim()
            : `${top.title} (${top.likesCount} ❤️)`
          : null;
        return {
          ...board,
          entriesCount: boardEntries.length + pinCount,
          topLeaderSummary: summary,
        };
      });
  }

  resolveBoard(idOrSlug: string): RecordBoard {
    const clean = (idOrSlug || '').trim();
    const board = this.boards.find((b) => b.id === clean || b.slug === clean);
    if (!board) {
      throw new NotFoundException(`RecordBoard '${idOrSlug}' not found`);
    }
    return board;
  }

  async createBoard(dto: CreateBoardDto): Promise<RecordBoard> {
    const slug = slugifyBoard(dto.slug || dto.title);
    if (this.boards.some((b) => b.slug === slug)) {
      throw new BadRequestException(`Board with slug '${slug}' already exists`);
    }
    const now = new Date().toISOString();
    const board: RecordBoard = {
      id: `board-${slug}-${Date.now().toString(36)}`,
      slug,
      title: dto.title.trim(),
      description: dto.description?.trim() || null,
      icon: dto.icon || '🏆',
      colorTheme: dto.colorTheme || 'amber',
      vibeId: dto.vibeId || 'CHRONO_DAYFLOW',
      landscapeId: dto.landscapeId || 'URBAN_MINIMAL',
      boardMode: dto.boardMode || 'FREE_CANVAS',
      rankingMode: dto.rankingMode || 'HYBRID',
      valueFormat: dto.valueFormat || 'INTEGER',
      unitLabel: dto.unitLabel?.trim() || '',
      sortDirection: dto.sortDirection || 'DESC',
      overwriteRule: dto.overwriteRule || 'STRICT_IMPROVE',
      canvasWidth: 2400,
      canvasHeight: 1400,
      isMain: false,
      privacy: dto.privacy || 'PRIVATE',
      flowId: null,
      seasonsStreamSlug: 'lemon-records',
      seasonsFeedSlug: `tops-${slug}`,
      sortOrder: this.boards.length,
      createdAt: now,
      updatedAt: now,
    };

    this.boards.push(board);
    await this.persistBoard(board);
    void this.seasons.ensureTopology([board]);
    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'board.created');
    this.bus.emit('board', 'created', { board }, { boardId: board.id });
    return board;
  }

  async updateBoard(boardIdOrSlug: string, dto: UpdateBoardDto): Promise<RecordBoard> {
    const board = this.resolveBoard(boardIdOrSlug);
    Object.assign(board, {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
      ...(dto.vibeId !== undefined ? { vibeId: dto.vibeId } : {}),
      ...(dto.landscapeId !== undefined ? { landscapeId: dto.landscapeId } : {}),
      ...(dto.boardMode !== undefined ? { boardMode: dto.boardMode } : {}),
      ...(dto.rankingMode !== undefined ? { rankingMode: dto.rankingMode } : {}),
      ...(dto.unitLabel !== undefined ? { unitLabel: dto.unitLabel } : {}),
      ...(dto.sortDirection !== undefined ? { sortDirection: dto.sortDirection } : {}),
      ...(dto.overwriteRule !== undefined ? { overwriteRule: dto.overwriteRule } : {}),
      updatedAt: new Date().toISOString(),
    });
    await this.persistBoard(board);
    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'board.updated');
    this.bus.emit('board', 'updated', { board }, { boardId: board.id });
    return board;
  }

  async deleteBoard(boardIdOrSlug: string): Promise<{ deleted: true; id: string }> {
    const board = this.resolveBoard(boardIdOrSlug);
    if (board.isMain) {
      throw new BadRequestException('Cannot delete Main Tops board');
    }
    const removedEntryIds = new Set(this.entries.filter((e) => e.boardId === board.id).map((e) => e.id));
    this.boards = this.boards.filter((b) => b.id !== board.id);
    this.entries = this.entries.filter((e) => e.boardId !== board.id);
    this.revisions = this.revisions.filter((r) => !removedEntryIds.has(r.entryId));
    this.likes = this.likes.filter((l) => !removedEntryIds.has(l.entryId));
    this.pins = this.pins.filter((p) => p.boardId !== board.id && (!p.entryId || !removedEntryIds.has(p.entryId)));
    this.events = this.events.filter((ev) => ev.boardId !== board.id);

    if (this.db.isAvailable) {
      await this.db.query(`DELETE FROM record_boards WHERE id = $1`, [board.id]);
    }
    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'board.deleted');
    this.bus.emit('board', 'deleted', { boardId: board.id }, { boardId: board.id });
    return { deleted: true, id: board.id };
  }

  getBoardView(boardIdOrSlug: string, window: RecordLikesWindow = 'all'): RecordsBoardView {
    const board = this.resolveBoard(boardIdOrSlug);
    const boardEntries = this.entries.filter((e) => e.boardId === board.id);
    const ranked = rankBoardEntries(board, boardEntries, this.likes, window);
    const podium = ranked
      .filter((e) => e.entryKind !== 'ZONE_LABEL')
      .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))
      .slice(0, 3);

    const allRankedByBoard = new Map<string, RecordEntry>();
    for (const b of this.boards) {
      const bEntries = this.entries.filter((e) => e.boardId === b.id);
      for (const re of rankBoardEntries(b, bEntries, this.likes, window)) {
        allRankedByBoard.set(re.id, re);
      }
    }

    const boardPins = this.pins
      .filter((p) => p.boardId === board.id)
      .map((p) => ({
        ...p,
        resolvedEntry: p.entryId ? allRankedByBoard.get(p.entryId) ?? null : null,
      }));

    const boardEvents = this.events
      .filter((ev) => ev.boardId === board.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 40);

    return {
      board,
      window,
      podium,
      entries: ranked,
      pins: boardPins,
      events: boardEvents,
    };
  }

  // =========================================================================
  // ENTRIES, LIVING RECORDS & 2D MOVEMENT
  // =========================================================================

  async createEntry(dto: CreateEntryDto) {
    const board = this.resolveBoard(dto.boardId);
    const entryKind = dto.entryKind || 'LIKED_POST';

    if (entryKind === 'LIVING_RECORD' && dto.slotKey?.trim()) {
      const existingSlot = this.entries.find(
        (e) => e.boardId === board.id && e.slotKey === dto.slotKey!.trim(),
      );
      if (existingSlot) {
        return this.rewriteLivingRecord(existingSlot.id, {
          actorId: dto.actorId,
          title: dto.title,
          text: dto.text,
          numericValue: dto.numericValue,
          screenshotUrl: dto.screenshotUrl,
          metadata: dto.metadata,
          tags: dto.tags,
          speechText: dto.speechText,
        });
      }
    }

    const actor = await this.heroes.resolveActor(dto.actorId);
    const now = new Date().toISOString();
    const id = `entry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const maxZ = this.entries
      .filter((e) => e.boardId === board.id)
      .reduce((m, e) => Math.max(m, e.zIndex), 1);

    const slotKey = dto.slotKey?.trim() || null;
    const seasonsExternalId =
      entryKind === 'ZONE_LABEL'
        ? null
        : entryKind === 'LIVING_RECORD' && slotKey
          ? `records:slot:${board.slug}:${slotKey}`
          : `records:entry:${id}`;

    const entry: RecordEntry = {
      id,
      boardId: board.id,
      entryKind,
      slotKey,
      overwriteRule: dto.overwriteRule || board.overwriteRule,
      actorId: actor.id,
      actorName: actor.name,
      actorAvatar: actor.avatarIcon,
      actorAccent: actor.accentColor,
      title: dto.title.trim(),
      text: dto.text?.trim() || '',
      numericValue: dto.numericValue ?? (entryKind === 'STREAK' ? 1 : null),
      unitLabel: dto.unitLabel?.trim() || board.unitLabel || '',
      screenshotUrl: dto.screenshotUrl || null,
      mediaAttachments: dto.screenshotUrl ? [{ url: dto.screenshotUrl, isMain: true }] : [],
      tags: Array.from(new Set((dto.tags || []).map((t) => t.replace(/^#/, '').trim()).filter(Boolean))),
      metadata: {
        ...(dto.metadata || {}),
        ...(entryKind === 'LIVING_RECORD' || entryKind === 'STREAK' ? { trackRevisions: true } : {}),
      },
      posX: Math.round(dto.posX ?? 160),
      posY: Math.round(dto.posY ?? 140),
      zIndex: maxZ + 1,
      cardScale: 1,
      pinStyle: dto.pinStyle || (entryKind === 'LIVING_RECORD' ? 'TROPHY_HALO' : 'PUSHPIN'),
      isStreakActive: entryKind === 'STREAK',
      streakEntries:
        entryKind === 'STREAK'
          ? [{ dayNumber: 1, screenshotUrl: dto.screenshotUrl || null, loggedAt: now, note: dto.text || '' }]
          : [],
      likesCount: 0,
      revisionCount: 0,
      seasonsNoteId: null,
      seasonsExternalId,
      seasonsSyncedAt: null,
      recordedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    const prevLeader = this.getBoardView(board.id, 'all').podium[0] || null;
    this.entries.push(entry);
    await this.persistEntry(entry);

    if (dto.speechText?.trim()) {
      await this.recordCrownEvent({
        boardId: board.id,
        entryId: entry.id,
        eventType: 'CHARACTER_SPEECH',
        actorId: actor.id,
        actorName: actor.name,
        actorAvatar: actor.avatarIcon,
        speechText: dto.speechText.trim(),
      });
    }

    const newLeader = this.getBoardView(board.id, 'all').podium[0] || null;
    if (
      entry.entryKind !== 'ZONE_LABEL' &&
      newLeader?.id === entry.id &&
      prevLeader &&
      prevLeader.id !== entry.id
    ) {
      await this.recordCrownEvent({
        boardId: board.id,
        entryId: entry.id,
        eventType: 'CROWN_STOLEN',
        actorId: actor.id,
        actorName: actor.name,
        actorAvatar: actor.avatarIcon,
        previousActorId: prevLeader.actorId,
        previousActorName: prevLeader.actorName,
        deltaValue:
          entry.numericValue !== null && entry.numericValue !== undefined && prevLeader.numericValue !== null && prevLeader.numericValue !== undefined
            ? entry.numericValue - prevLeader.numericValue
            : null,
        speechText: dto.speechText?.trim() || `${actor.name} вышел на #1 в «${board.title}»!`,
      });
    }

    if (dto.syncToSeasons !== false && entry.entryKind !== 'ZONE_LABEL') {
      this.flows.scheduleBatchedSeasonsSync(entry.id, async () => {
        const res = await this.seasons.syncEntryToSeasons(board, entry);
        if (res.synced && res.seasonsNoteId) {
          entry.seasonsNoteId = res.seasonsNoteId;
          entry.seasonsSyncedAt = new Date().toISOString();
          await this.persistEntry(entry);
        }
      });
    }

    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'entry.created');
    this.flows.emitFlowChronicle('RECORD_CREATED', { boardSlug: board.slug, entryId: entry.id, actorId: actor.id });
    this.bus.emit('entry', 'created', { entry }, { boardId: board.id, entryId: entry.id, actorId: actor.id });

    return { promoted: true, entry };
  }

  getEntryDetail(entryId: string) {
    const entry = this.entries.find((e) => e.id === entryId);
    if (!entry) throw new NotFoundException(`RecordEntry '${entryId}' not found`);
    const board = this.resolveBoard(entry.boardId);
    const ranked = rankBoardEntries(board, this.entries.filter((e) => e.boardId === board.id), this.likes, 'all');
    const enriched = ranked.find((e) => e.id === entryId) || entry;
    const entryRevisions = this.revisions
      .filter((r) => r.entryId === entryId)
      .sort((a, b) => b.version - a.version);
    const entryLikes = this.likes
      .filter((l) => l.entryId === entryId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      entry: enriched,
      revisions: entryRevisions,
      likes: entryLikes,
      patrons: computePatronsForLikes(entryLikes),
    };
  }

  async rewriteLivingRecord(entryId: string, dto: RewriteLivingRecordDto) {
    const entry = this.entries.find((e) => e.id === entryId);
    if (!entry) throw new NotFoundException(`RecordEntry '${entryId}' not found`);
    const board = this.resolveBoard(entry.boardId);
    const actor = await this.heroes.resolveActor(dto.actorId);
    const rule = entry.overwriteRule || board.overwriteRule || 'STRICT_IMPROVE';

    const nextVal = dto.numericValue !== undefined ? dto.numericValue : entry.numericValue;
    const promote = shouldPromoteLivingRewrite(
      rule,
      nextVal,
      entry.numericValue,
      board.sortDirection,
      dto.forceReplace,
    );

    const now = new Date().toISOString();
    const nextVersion = entry.revisionCount + 1;
    const delta =
      nextVal !== null && nextVal !== undefined && entry.numericValue !== null && entry.numericValue !== undefined
        ? Number((nextVal - entry.numericValue).toFixed(2))
        : null;

    if (!promote) {
      // Log challenger attempt into revision history without downgrading #1 Living Card
      const attemptRevision: RecordRevision = {
        id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        entryId: entry.id,
        version: nextVersion,
        actorId: actor.id,
        actorName: actor.name,
        actorAvatar: actor.avatarIcon,
        actorAccent: actor.accentColor,
        title: dto.title?.trim() || entry.title,
        text: dto.text?.trim() || `Попытка (не перебила текущий рекорд ${entry.numericValue})`,
        numericValue: nextVal ?? null,
        deltaValue: delta,
        screenshotUrl: dto.screenshotUrl ?? null,
        metadata: { ...(dto.metadata || {}), rejectedAsCurrentBest: true },
        recordedAt: now,
        supersededAt: now,
      };
      this.revisions.push(attemptRevision);
      entry.revisionCount = nextVersion;
      await this.persistRevision(attemptRevision);
      await this.persistEntry(entry);

      return {
        promoted: false,
        reason: `Значение (${nextVal}) не превосходит текущий рекорд (${entry.numericValue}) при правиле STRICT_IMPROVE — сохранено в историю.`,
        entry,
        revision: attemptRevision,
      };
    }

    // Archive previous champion into RecordRevision before rewriting the single Living Card
    const archivedRevision: RecordRevision = {
      id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      entryId: entry.id,
      version: nextVersion,
      actorId: entry.actorId,
      actorName: entry.actorName,
      actorAvatar: entry.actorAvatar,
      actorAccent: entry.actorAccent,
      title: entry.title,
      text: entry.text,
      numericValue: entry.numericValue ?? null,
      deltaValue: delta,
      screenshotUrl: entry.screenshotUrl ?? null,
      metadata: entry.metadata || {},
      recordedAt: entry.recordedAt,
      supersededAt: now,
    };

    const previousActorId = entry.actorId;
    const previousActorName = entry.actorName;

    entry.actorId = actor.id;
    entry.actorName = actor.name;
    entry.actorAvatar = actor.avatarIcon;
    entry.actorAccent = actor.accentColor;
    if (dto.title !== undefined && dto.title.trim()) entry.title = dto.title.trim();
    if (dto.text !== undefined) entry.text = dto.text.trim();
    if (dto.numericValue !== undefined) entry.numericValue = dto.numericValue;
    if (dto.screenshotUrl !== undefined) {
      entry.screenshotUrl = dto.screenshotUrl;
      entry.mediaAttachments = dto.screenshotUrl ? [{ url: dto.screenshotUrl, isMain: true }] : [];
    }
    if (dto.metadata) entry.metadata = { ...entry.metadata, ...dto.metadata, trackRevisions: true };
    if (dto.tags) entry.tags = Array.from(new Set(dto.tags.map((t) => t.replace(/^#/, '').trim()).filter(Boolean)));
    entry.revisionCount = nextVersion;
    entry.recordedAt = now;
    entry.updatedAt = now;

    this.revisions.push(archivedRevision);
    await this.persistRevision(archivedRevision);
    await this.persistEntry(entry);

    const eventType = previousActorId !== actor.id ? 'CROWN_STOLEN' : 'RECORD_REWRITTEN';
    const crownEvent = await this.recordCrownEvent({
      boardId: board.id,
      entryId: entry.id,
      eventType,
      actorId: actor.id,
      actorName: actor.name,
      actorAvatar: actor.avatarIcon,
      previousActorId,
      previousActorName,
      deltaValue: delta,
      speechText:
        dto.speechText?.trim() ||
        `${actor.name} обновил «${entry.title}»: ${entry.numericValue ?? ''} ${entry.unitLabel || board.unitLabel}`.trim(),
    });

    const commitMsg = `${actor.name}: ${entry.numericValue ?? ''} ${entry.unitLabel || board.unitLabel} (перебит ${previousActorName})`.trim();
    this.flows.scheduleBatchedSeasonsSync(entry.id, async () => {
      const res = await this.seasons.syncEntryToSeasons(board, entry, commitMsg);
      if (res.synced && res.seasonsNoteId) {
        entry.seasonsNoteId = res.seasonsNoteId;
        entry.seasonsSyncedAt = new Date().toISOString();
        await this.persistEntry(entry);
      }
    });

    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'record.rewritten');
    this.flows.emitFlowChronicle(eventType, {
      boardSlug: board.slug,
      entryId: entry.id,
      actorId: actor.id,
      previousActorId,
      numericValue: entry.numericValue,
      deltaValue: delta,
    });
    this.bus.emit('entry', 'rewritten', { entry, revision: archivedRevision, crownEvent }, { boardId: board.id, entryId: entry.id, actorId: actor.id });

    return {
      promoted: true,
      entry,
      revision: archivedRevision,
      crownEvent,
    };
  }

  async moveEntryPosition(entryId: string, dto: MoveEntryPositionDto): Promise<RecordEntry> {
    const entry = this.entries.find((e) => e.id === entryId);
    if (!entry) throw new NotFoundException(`RecordEntry '${entryId}' not found`);

    const prevBoardId = entry.boardId;
    if (dto.boardId && dto.boardId !== entry.boardId) {
      const targetBoard = this.resolveBoard(dto.boardId);
      entry.boardId = targetBoard.id;
    }

    entry.posX = Math.round(dto.posX);
    entry.posY = Math.round(dto.posY);
    if (dto.zIndex !== undefined) {
      entry.zIndex = Math.round(dto.zIndex);
    } else {
      const maxZ = this.entries
        .filter((e) => e.boardId === entry.boardId)
        .reduce((m, e) => Math.max(m, e.zIndex), 1);
      entry.zIndex = maxZ + 1;
    }
    if (dto.cardScale !== undefined) entry.cardScale = dto.cardScale;
    entry.updatedAt = new Date().toISOString();

    await this.persistEntry(entry);

    if (prevBoardId !== entry.boardId) {
      await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'entry.moved_board');
    }

    this.bus.emit('entry', 'moved', { entry }, { boardId: entry.boardId, entryId: entry.id });
    return entry;
  }

  async deleteEntry(entryId: string): Promise<{ deleted: true; id: string }> {
    const entry = this.entries.find((e) => e.id === entryId);
    if (!entry) throw new NotFoundException(`RecordEntry '${entryId}' not found`);

    this.entries = this.entries.filter((e) => e.id !== entryId);
    this.revisions = this.revisions.filter((r) => r.entryId !== entryId);
    this.likes = this.likes.filter((l) => l.entryId !== entryId);
    this.pins = this.pins.filter((p) => p.entryId !== entryId);

    if (this.db.isAvailable) {
      await this.db.query(`DELETE FROM record_entries WHERE id = $1`, [entryId]);
    }
    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'entry.deleted');
    this.bus.emit('entry', 'deleted', { entryId }, { boardId: entry.boardId, entryId });
    return { deleted: true, id: entryId };
  }

  // =========================================================================
  // STREAKS
  // =========================================================================

  async extendStreak(entryId: string, dto: ExtendStreakDto) {
    const entry = this.entries.find((e) => e.id === entryId);
    if (!entry) throw new NotFoundException(`RecordEntry '${entryId}' not found`);
    const board = this.resolveBoard(entry.boardId);
    const actor = await this.heroes.resolveActor(dto.actorId);

    const nextDays = Number(entry.numericValue || entry.streakEntries.length || 0) + 1;
    const now = new Date().toISOString();
    entry.streakEntries = [
      ...entry.streakEntries,
      {
        dayNumber: nextDays,
        screenshotUrl: dto.screenshotUrl || null,
        loggedAt: now,
        note: dto.note?.trim() || '',
      },
    ];
    entry.numericValue = nextDays;
    if (dto.screenshotUrl) entry.screenshotUrl = dto.screenshotUrl;
    entry.isStreakActive = true;
    entry.recordedAt = now;
    entry.updatedAt = now;

    await this.persistEntry(entry);
    const crownEvent = await this.recordCrownEvent({
      boardId: board.id,
      entryId: entry.id,
      eventType: 'STREAK_EXTENDED',
      actorId: actor.id,
      actorName: actor.name,
      actorAvatar: actor.avatarIcon,
      deltaValue: 1,
      speechText: dto.note?.trim() || `🔥 ${actor.name} продлил стрик «${entry.title}» до ${nextDays} дн.!`,
    });

    this.flows.scheduleBatchedSeasonsSync(entry.id, async () => {
      const res = await this.seasons.syncEntryToSeasons(board, entry, `Streak day ${nextDays}`);
      if (res.synced && res.seasonsNoteId) {
        entry.seasonsNoteId = res.seasonsNoteId;
        entry.seasonsSyncedAt = new Date().toISOString();
        await this.persistEntry(entry);
      }
    });

    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'streak.extended');
    this.bus.emit('entry', 'streak_extended', { entry, crownEvent }, { boardId: board.id, entryId: entry.id, actorId: actor.id });
    return { entry, crownEvent };
  }

  // =========================================================================
  // TIME-STAMPED CHARACTER LIKES (+ UNDO)
  // =========================================================================

  async addLike(entryId: string, dto: AddRecordLikeDto) {
    const entry = this.entries.find((e) => e.id === entryId);
    if (!entry) throw new NotFoundException(`RecordEntry '${entryId}' not found`);
    const board = this.resolveBoard(entry.boardId);
    const actor = await this.heroes.resolveActor(dto.actorId);

    const prevLeader = this.getBoardView(board.id, 'all').podium[0] || null;
    const like: RecordLike = {
      id: `like-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      entryId: entry.id,
      actorId: actor.id,
      actorName: actor.name,
      actorAvatar: actor.avatarIcon,
      actorAccent: actor.accentColor,
      weight: Math.max(1, Math.min(50, Math.round(dto.weight ?? 1))),
      note: dto.note?.trim() || null,
      createdAt: new Date().toISOString(),
    };

    this.likes.push(like);
    entry.likesCount = this.likes
      .filter((l) => l.entryId === entry.id)
      .reduce((s, l) => s + Number(l.weight || 1), 0);
    entry.updatedAt = like.createdAt;

    await this.persistLike(like);
    await this.persistEntry(entry);

    const newLeader = this.getBoardView(board.id, 'all').podium[0] || null;
    let crownEvent: RecordCrownEvent | null = null;
    if (newLeader?.id === entry.id && prevLeader && prevLeader.id !== entry.id) {
      crownEvent = await this.recordCrownEvent({
        boardId: board.id,
        entryId: entry.id,
        eventType: 'CROWN_STOLEN',
        actorId: actor.id,
        actorName: actor.name,
        actorAvatar: actor.avatarIcon,
        previousActorId: prevLeader.actorId,
        previousActorName: prevLeader.actorName,
        speechText: `${actor.name} вывел «${entry.title}» на #1 в «${board.title}»!`,
      });
    }

    this.flows.scheduleBatchedSeasonsSync(entry.id, async () => {
      if (entry.seasonsNoteId) {
        await this.seasons.syncLikePulse(entry.seasonsNoteId, actor.id, dto.note);
      }
      const res = await this.seasons.syncEntryToSeasons(board, entry);
      if (res.synced && res.seasonsNoteId) {
        entry.seasonsNoteId = res.seasonsNoteId;
        entry.seasonsSyncedAt = new Date().toISOString();
        await this.persistEntry(entry);
      }
    });

    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'like.added');
    this.flows.emitFlowChronicle('LIKE_ADDED', {
      boardSlug: board.slug,
      entryId: entry.id,
      actorId: actor.id,
      likesCount: entry.likesCount,
    });
    this.bus.emit('like', 'added', { like, entry, crownEvent }, { boardId: board.id, entryId: entry.id, actorId: actor.id });

    return {
      like,
      entry: this.getEntryDetail(entry.id).entry,
      crownChanged: Boolean(crownEvent),
      crownEvent,
    };
  }

  listLikes(entryId: string, window: RecordLikesWindow = 'all') {
    const entry = this.entries.find((e) => e.id === entryId);
    if (!entry) throw new NotFoundException(`RecordEntry '${entryId}' not found`);
    const cutoff = resolveWindowCutoff(window);
    const items = this.likes
      .filter((l) => l.entryId === entryId && (cutoff === null || new Date(l.createdAt).getTime() >= cutoff))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      entryId,
      window,
      totalLikes: items.reduce((s, l) => s + Number(l.weight || 1), 0),
      patrons: computePatronsForLikes(items),
      items,
    };
  }

  async removeLike(likeId: string) {
    const idx = this.likes.findIndex((l) => l.id === likeId);
    if (idx === -1) throw new NotFoundException(`RecordLike '${likeId}' not found`);
    const [removed] = this.likes.splice(idx, 1);

    const entry = this.entries.find((e) => e.id === removed.entryId);
    if (entry) {
      entry.likesCount = this.likes
        .filter((l) => l.entryId === entry.id)
        .reduce((s, l) => s + Number(l.weight || 1), 0);
      entry.updatedAt = new Date().toISOString();
      await this.persistEntry(entry);
    }

    if (this.db.isAvailable) {
      await this.db.query(`DELETE FROM record_likes WHERE id = $1`, [likeId]);
    }
    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'like.removed');
    this.bus.emit('like', 'removed', { likeId, entryId: removed.entryId }, { boardId: entry?.boardId ?? null, entryId: removed.entryId });

    return { deleted: true, likeId, entry: entry ? this.getEntryDetail(entry.id).entry : null };
  }

  // =========================================================================
  // PINS & ATTACH EXISTING LEMON SEASONS NOTES
  // =========================================================================

  async pinEntryToBoard(boardIdOrSlug: string, dto: PinEntryToBoardDto): Promise<RecordBoardPin> {
    const board = this.resolveBoard(boardIdOrSlug);
    const entry = this.entries.find((e) => e.id === dto.entryId);
    if (!entry) throw new NotFoundException(`RecordEntry '${dto.entryId}' not found`);

    const existing = this.pins.find((p) => p.boardId === board.id && p.entryId === entry.id);
    if (existing) {
      existing.posX = Math.round(dto.posX ?? existing.posX);
      existing.posY = Math.round(dto.posY ?? existing.posY);
      if (dto.pinLabel !== undefined) existing.pinLabel = dto.pinLabel;
      await this.persistPin(existing);
      return existing;
    }

    const pin: RecordBoardPin = {
      id: `pin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      boardId: board.id,
      entryId: entry.id,
      seasonsNoteId: entry.seasonsNoteId ?? null,
      posX: Math.round(dto.posX ?? 260),
      posY: Math.round(dto.posY ?? 180),
      zIndex: 10,
      pinLabel: dto.pinLabel || `📌 ${board.title}`,
      createdAt: new Date().toISOString(),
    };
    this.pins.push(pin);
    await this.persistPin(pin);
    this.bus.emit('pin', 'created', { pin }, { boardId: board.id, entryId: entry.id });
    return pin;
  }

  async movePinPosition(pinId: string, posX: number, posY: number, zIndex?: number): Promise<RecordBoardPin> {
    const pin = this.pins.find((p) => p.id === pinId);
    if (!pin) throw new NotFoundException(`Pin '${pinId}' not found`);
    pin.posX = Math.round(posX);
    pin.posY = Math.round(posY);
    if (zIndex !== undefined) pin.zIndex = Math.round(zIndex);
    await this.persistPin(pin);
    this.bus.emit('pin', 'moved', { pin }, { boardId: pin.boardId, entryId: pin.entryId });
    return pin;
  }

  async removePin(pinId: string): Promise<{ deleted: true; id: string }> {
    const pin = this.pins.find((p) => p.id === pinId);
    if (!pin) throw new NotFoundException(`Pin '${pinId}' not found`);
    this.pins = this.pins.filter((p) => p.id !== pinId);
    if (this.db.isAvailable) {
      await this.db.query(`DELETE FROM record_board_pins WHERE id = $1`, [pinId]);
    }
    this.bus.emit('pin', 'removed', { pinId }, { boardId: pin.boardId });
    return { deleted: true, id: pinId };
  }

  async attachSeasonsNoteToBoard(boardIdOrSlug: string, dto: AttachSeasonsNoteDto) {
    const board = this.resolveBoard(boardIdOrSlug);
    const posX = Math.round(dto.posX ?? 300);
    const posY = Math.round(dto.posY ?? 200);
    const remote = await this.seasons.attachExistingNoteToBoard(dto.seasonsNoteId, board, posX, posY);
    const remoteNote = remote.note;

    const actor = await this.heroes.resolveActor(dto.actorId || remoteNote?.author || 'actor-hades');
    const now = new Date().toISOString();
    const id = `entry-sn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

    const entry: RecordEntry = {
      id,
      boardId: board.id,
      entryKind: 'ATTACHED_NOTE',
      slotKey: null,
      overwriteRule: 'MANUAL_PIN',
      actorId: actor.id,
      actorName: actor.name,
      actorAvatar: actor.avatarIcon,
      actorAccent: actor.accentColor,
      title: dto.title?.trim() || remoteNote?.title || `Seasons Note #${dto.seasonsNoteId.slice(0, 8)}`,
      text: dto.text?.trim() || remoteNote?.summary || remoteNote?.description || '',
      numericValue: null,
      unitLabel: '❤️',
      screenshotUrl: dto.screenshotUrl || remoteNote?.images?.[0]?.url || null,
      mediaAttachments: remoteNote?.images || [],
      tags: Array.from(
        new Set([
          ...(dto.tags || []),
          ...((remoteNote?.hashtags || []).map((h: any) => (typeof h === 'string' ? h : h?.name)).filter(Boolean)),
          'seasons',
        ]),
      ),
      metadata: {
        attachedFromSeasons: true,
        seasonsNoteId: dto.seasonsNoteId,
      },
      posX,
      posY,
      zIndex: 8,
      cardScale: 1,
      pinStyle: 'FLOATING_CLOUD',
      isStreakActive: false,
      streakEntries: [],
      likesCount: 0,
      revisionCount: 0,
      seasonsNoteId: dto.seasonsNoteId,
      seasonsExternalId: remoteNote?.externalId || null,
      seasonsSyncedAt: now,
      recordedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    this.entries.push(entry);
    await this.persistEntry(entry);
    await this.recordCrownEvent({
      boardId: board.id,
      entryId: entry.id,
      eventType: 'NOTE_ATTACHED',
      actorId: actor.id,
      actorName: actor.name,
      actorAvatar: actor.avatarIcon,
      speechText: `Заметка «${entry.title}» из Lemon Seasons прикреплена к доске «${board.title}».`,
    });
    await this.flows.recomputeProjection(this.boards, this.entries, this.likes, 'seasons_note.attached');
    this.bus.emit('entry', 'attached_seasons_note', { entry }, { boardId: board.id, entryId: entry.id });
    return { entry, seasonsMetadataUpdated: remote.attached };
  }

  // =========================================================================
  // STANDINGS, SPEECH & UPLOADS
  // =========================================================================

  getActorStandings(): ActorStanding[] {
    return buildActorStandings(this.boards, this.entries, this.likes);
  }

  async speakEvent(dto: SpeakEventDto): Promise<RecordCrownEvent> {
    const board = this.resolveBoard(dto.boardId);
    const actor = await this.heroes.resolveActor(dto.actorId);
    const ev = await this.recordCrownEvent({
      boardId: board.id,
      entryId: dto.entryId ?? null,
      eventType: 'CHARACTER_SPEECH',
      actorId: actor.id,
      actorName: actor.name,
      actorAvatar: actor.avatarIcon,
      speechText: dto.speechText.trim(),
    });
    this.bus.emit('crown', 'speech', { event: ev }, { boardId: board.id, actorId: actor.id });
    return ev;
  }

  async saveUploadedMedia(filename: string, mimeType: string, buffer: Buffer) {
    const safeExt = path.extname(filename || '.png').replace(/[^a-zA-Z0-9.]/g, '') || '.png';
    const monthFolder = new Date().toISOString().slice(0, 7);
    const targetDir = path.join(this.uploadsRoot, monthFolder);
    await fs.mkdir(targetDir, { recursive: true });
    const storedName = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}${safeExt}`;
    const fullPath = path.join(targetDir, storedName);
    await fs.writeFile(fullPath, buffer);
    return {
      screenshotUrl: `/uploads/records/${monthFolder}/${storedName}`,
      filename: storedName,
      mimeType,
      sizeBytes: buffer.length,
    };
  }

  // =========================================================================
  // PERSISTENCE HELPERS (PostgreSQL Write-Through + Event Log)
  // =========================================================================

  private async recordCrownEvent(input: Omit<RecordCrownEvent, 'id' | 'createdAt'>): Promise<RecordCrownEvent> {
    const ev: RecordCrownEvent = {
      id: `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      ...input,
      createdAt: new Date().toISOString(),
    };
    this.events.push(ev);
    if (this.db.isAvailable) {
      await this.db.query(
        `INSERT INTO record_crown_events
          (id, board_id, entry_id, event_type, actor_id, actor_name, actor_avatar, previous_actor_id, previous_actor_name, delta_value, speech_text, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::timestamptz)`,
        [
          ev.id,
          ev.boardId,
          ev.entryId ?? null,
          ev.eventType,
          ev.actorId,
          ev.actorName,
          ev.actorAvatar,
          ev.previousActorId ?? null,
          ev.previousActorName ?? null,
          ev.deltaValue ?? null,
          ev.speechText ?? null,
          ev.createdAt,
        ],
      );
    }
    return ev;
  }

  private async persistBoard(b: RecordBoard): Promise<void> {
    if (!this.db.isAvailable) return;
    await this.db.query(
      `INSERT INTO record_boards
        (id, slug, title, description, icon, color_theme, vibe_id, landscape_id, board_mode, ranking_mode, value_format, unit_label, sort_direction, overwrite_rule, canvas_width, canvas_height, is_main, privacy, flow_id, seasons_stream_slug, seasons_feed_slug, sort_order, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23::timestamptz,$24::timestamptz)
       ON CONFLICT (id) DO UPDATE SET
        title=EXCLUDED.title, description=EXCLUDED.description, icon=EXCLUDED.icon,
        vibe_id=EXCLUDED.vibe_id, landscape_id=EXCLUDED.landscape_id, board_mode=EXCLUDED.board_mode,
        ranking_mode=EXCLUDED.ranking_mode, unit_label=EXCLUDED.unit_label, sort_direction=EXCLUDED.sort_direction,
        overwrite_rule=EXCLUDED.overwrite_rule, updated_at=EXCLUDED.updated_at`,
      [
        b.id, b.slug, b.title, b.description ?? null, b.icon, b.colorTheme, b.vibeId, b.landscapeId,
        b.boardMode, b.rankingMode, b.valueFormat, b.unitLabel, b.sortDirection, b.overwriteRule,
        b.canvasWidth, b.canvasHeight, b.isMain, b.privacy, b.flowId ?? null, b.seasonsStreamSlug,
        b.seasonsFeedSlug, b.sortOrder, b.createdAt, b.updatedAt,
      ],
    );
  }

  private async persistEntry(e: RecordEntry): Promise<void> {
    if (!this.db.isAvailable) return;
    await this.db.query(
      `INSERT INTO record_entries
        (id, board_id, entry_kind, slot_key, overwrite_rule, actor_id, actor_name, actor_avatar, actor_accent, title, text, numeric_value, unit_label, screenshot_url, media_attachments, tags, metadata, pos_x, pos_y, z_index, card_scale, pin_style, is_streak_active, streak_entries, likes_count, revision_count, seasons_note_id, seasons_external_id, seasons_synced_at, recorded_at, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16::text[],$17::jsonb,$18,$19,$20,$21,$22,$23,$24::jsonb,$25,$26,$27,$28,$29::timestamptz,$30::timestamptz,$31::timestamptz,$32::timestamptz)
       ON CONFLICT (id) DO UPDATE SET
        board_id=EXCLUDED.board_id, actor_id=EXCLUDED.actor_id, actor_name=EXCLUDED.actor_name,
        actor_avatar=EXCLUDED.actor_avatar, actor_accent=EXCLUDED.actor_accent, title=EXCLUDED.title,
        text=EXCLUDED.text, numeric_value=EXCLUDED.numeric_value, unit_label=EXCLUDED.unit_label,
        screenshot_url=EXCLUDED.screenshot_url, media_attachments=EXCLUDED.media_attachments,
        tags=EXCLUDED.tags, metadata=EXCLUDED.metadata, pos_x=EXCLUDED.pos_x, pos_y=EXCLUDED.pos_y,
        z_index=EXCLUDED.z_index, card_scale=EXCLUDED.card_scale, is_streak_active=EXCLUDED.is_streak_active,
        streak_entries=EXCLUDED.streak_entries, likes_count=EXCLUDED.likes_count,
        revision_count=EXCLUDED.revision_count, seasons_note_id=EXCLUDED.seasons_note_id,
        seasons_synced_at=EXCLUDED.seasons_synced_at, recorded_at=EXCLUDED.recorded_at, updated_at=EXCLUDED.updated_at`,
      [
        e.id, e.boardId, e.entryKind, e.slotKey ?? null, e.overwriteRule ?? null, e.actorId, e.actorName,
        e.actorAvatar, e.actorAccent, e.title, e.text, e.numericValue ?? null, e.unitLabel ?? null,
        e.screenshotUrl ?? null, JSON.stringify(e.mediaAttachments || []), e.tags || [],
        JSON.stringify(e.metadata || {}), e.posX, e.posY, e.zIndex, e.cardScale, e.pinStyle,
        e.isStreakActive, JSON.stringify(e.streakEntries || []), e.likesCount, e.revisionCount,
        e.seasonsNoteId ?? null, e.seasonsExternalId ?? null, e.seasonsSyncedAt ?? null,
        e.recordedAt, e.createdAt, e.updatedAt,
      ],
    );
  }

  private async persistRevision(r: RecordRevision): Promise<void> {
    if (!this.db.isAvailable) return;
    await this.db.query(
      `INSERT INTO record_revisions
        (id, entry_id, version, actor_id, actor_name, actor_avatar, actor_accent, title, text, numeric_value, delta_value, screenshot_url, metadata, recorded_at, superseded_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::timestamptz,$15::timestamptz)`,
      [
        r.id, r.entryId, r.version, r.actorId, r.actorName, r.actorAvatar, r.actorAccent, r.title,
        r.text, r.numericValue ?? null, r.deltaValue ?? null, r.screenshotUrl ?? null,
        JSON.stringify(r.metadata || {}), r.recordedAt, r.supersededAt,
      ],
    );
  }

  private async persistLike(l: RecordLike): Promise<void> {
    if (!this.db.isAvailable) return;
    await this.db.query(
      `INSERT INTO record_likes (id, entry_id, actor_id, actor_name, actor_avatar, actor_accent, weight, note, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::timestamptz)`,
      [l.id, l.entryId, l.actorId, l.actorName ?? null, l.actorAvatar ?? null, l.actorAccent ?? null, l.weight, l.note ?? null, l.createdAt],
    );
  }

  private async persistPin(p: RecordBoardPin): Promise<void> {
    if (!this.db.isAvailable) return;
    await this.db.query(
      `INSERT INTO record_board_pins (id, board_id, entry_id, seasons_note_id, pos_x, pos_y, z_index, pin_label, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::timestamptz)
       ON CONFLICT (id) DO UPDATE SET pos_x=EXCLUDED.pos_x, pos_y=EXCLUDED.pos_y, z_index=EXCLUDED.z_index, pin_label=EXCLUDED.pin_label`,
      [p.id, p.boardId, p.entryId ?? null, p.seasonsNoteId ?? null, p.posX, p.posY, p.zIndex, p.pinLabel ?? null, p.createdAt],
    );
  }

  private async persistFullSeedToDb(): Promise<void> {
    for (const b of this.boards) await this.persistBoard(b);
    for (const e of this.entries) await this.persistEntry(e);
    for (const r of this.revisions) await this.persistRevision(r);
    for (const l of this.likes) await this.persistLike(l);
    for (const p of this.pins) await this.persistPin(p);
    for (const ev of this.events) {
      await this.db.query(
        `INSERT INTO record_crown_events
          (id, board_id, entry_id, event_type, actor_id, actor_name, actor_avatar, previous_actor_id, previous_actor_name, delta_value, speech_text, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::timestamptz) ON CONFLICT DO NOTHING`,
        [
          ev.id, ev.boardId, ev.entryId ?? null, ev.eventType, ev.actorId, ev.actorName,
          ev.actorAvatar, ev.previousActorId ?? null, ev.previousActorName ?? null,
          ev.deltaValue ?? null, ev.speechText ?? null, ev.createdAt,
        ],
      );
    }
  }

  private async loadAllFromDb(): Promise<void> {
    const [bRes, eRes, rRes, lRes, pRes, evRes] = await Promise.all([
      this.db.query<any>(`SELECT * FROM record_boards ORDER BY sort_order ASC, created_at ASC`),
      this.db.query<any>(`SELECT * FROM record_entries ORDER BY created_at ASC`),
      this.db.query<any>(`SELECT * FROM record_revisions ORDER BY version DESC`),
      this.db.query<any>(`SELECT * FROM record_likes ORDER BY created_at DESC`),
      this.db.query<any>(`SELECT * FROM record_board_pins ORDER BY created_at ASC`),
      this.db.query<any>(`SELECT * FROM record_crown_events ORDER BY created_at DESC LIMIT 200`),
    ]);

    this.boards = bRes.rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      description: r.description,
      icon: r.icon,
      colorTheme: r.color_theme,
      vibeId: r.vibe_id,
      landscapeId: r.landscape_id,
      boardMode: r.board_mode,
      rankingMode: r.ranking_mode,
      valueFormat: r.value_format,
      unitLabel: r.unit_label,
      sortDirection: r.sort_direction,
      overwriteRule: r.overwrite_rule,
      canvasWidth: r.canvas_width,
      canvasHeight: r.canvas_height,
      isMain: r.is_main,
      privacy: r.privacy,
      flowId: r.flow_id,
      seasonsStreamSlug: r.seasons_stream_slug,
      seasonsFeedSlug: r.seasons_feed_slug,
      sortOrder: r.sort_order,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    }));

    this.entries = eRes.rows.map((r) => ({
      id: r.id,
      boardId: r.board_id,
      entryKind: r.entry_kind,
      slotKey: r.slot_key,
      overwriteRule: r.overwrite_rule,
      actorId: r.actor_id,
      actorName: r.actor_name,
      actorAvatar: r.actor_avatar,
      actorAccent: r.actor_accent,
      title: r.title,
      text: r.text,
      numericValue: r.numeric_value,
      unitLabel: r.unit_label,
      screenshotUrl: r.screenshot_url,
      mediaAttachments: r.media_attachments || [],
      tags: r.tags || [],
      metadata: r.metadata || {},
      posX: r.pos_x,
      posY: r.pos_y,
      zIndex: r.z_index,
      cardScale: r.card_scale,
      pinStyle: r.pin_style,
      isStreakActive: r.is_streak_active,
      streakEntries: r.streak_entries || [],
      likesCount: r.likes_count,
      revisionCount: r.revision_count,
      seasonsNoteId: r.seasons_note_id,
      seasonsExternalId: r.seasons_external_id,
      seasonsSyncedAt: r.seasons_synced_at ? new Date(r.seasons_synced_at).toISOString() : null,
      recordedAt: new Date(r.recorded_at).toISOString(),
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    }));

    this.revisions = rRes.rows.map((r) => ({
      id: r.id,
      entryId: r.entry_id,
      version: r.version,
      actorId: r.actor_id,
      actorName: r.actor_name,
      actorAvatar: r.actor_avatar,
      actorAccent: r.actor_accent,
      title: r.title,
      text: r.text,
      numericValue: r.numeric_value,
      deltaValue: r.delta_value,
      screenshotUrl: r.screenshot_url,
      metadata: r.metadata || {},
      recordedAt: new Date(r.recorded_at).toISOString(),
      supersededAt: new Date(r.superseded_at).toISOString(),
    }));

    this.likes = lRes.rows.map((r) => ({
      id: r.id,
      entryId: r.entry_id,
      actorId: r.actor_id,
      actorName: r.actor_name,
      actorAvatar: r.actor_avatar,
      actorAccent: r.actor_accent,
      weight: r.weight,
      note: r.note,
      createdAt: new Date(r.created_at).toISOString(),
    }));

    this.pins = pRes.rows.map((r) => ({
      id: r.id,
      boardId: r.board_id,
      entryId: r.entry_id,
      seasonsNoteId: r.seasons_note_id,
      posX: r.pos_x,
      posY: r.pos_y,
      zIndex: r.z_index,
      pinLabel: r.pin_label,
      createdAt: new Date(r.created_at).toISOString(),
    }));

    this.events = evRes.rows.map((r) => ({
      id: r.id,
      boardId: r.board_id,
      entryId: r.entry_id,
      eventType: r.event_type,
      actorId: r.actor_id,
      actorName: r.actor_name,
      actorAvatar: r.actor_avatar,
      previousActorId: r.previous_actor_id,
      previousActorName: r.previous_actor_name,
      deltaValue: r.delta_value,
      speechText: r.speech_text,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }
}
