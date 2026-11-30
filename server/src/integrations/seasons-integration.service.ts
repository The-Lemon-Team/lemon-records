import { Injectable, Logger } from '@nestjs/common';
import {
  SeasonsApiClient,
  SeasonsCombinatorBridge,
  TopsAxon,
} from '@lemon/seasons-neurons';
import { RecordBoard, RecordEntry } from '@lemon/records-sdk';

@Injectable()
export class SeasonsIntegrationService {
  private readonly logger = new Logger(SeasonsIntegrationService.name);
  public readonly seasonsUrl: string;
  private readonly client: SeasonsApiClient;
  private readonly bridge: SeasonsCombinatorBridge;
  private readonly topsAxon: TopsAxon;
  private topologyEnsured = false;

  constructor() {
    this.seasonsUrl = (process.env.LEMON_SEASONS_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
    const token =
      process.env.LEMON_SEASONS_TOKEN ||
      'lenta_adm_master_permanent_7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c';

    this.client = new SeasonsApiClient({
      baseUrl: this.seasonsUrl,
      token,
    });

    this.bridge = new SeasonsCombinatorBridge({
      seasons: this.client,
      defaultStreamSlug: 'lemon-records',
      defaultPrivacy: 'private',
      bestEffortTelemetry: true,
    });

    this.topsAxon = new TopsAxon({
      bridge: this.bridge,
      streamSlug: 'lemon-records',
      defaultFeedSlug: 'records-tops',
      privacy: 'private',
    });
  }

  async ensureTopology(boards: RecordBoard[]): Promise<{ synced: boolean; error?: string }> {
    try {
      await this.topsAxon.ensureTopology(
        boards.map((b) => ({ slug: b.slug, title: b.title, icon: b.icon })),
      );
      this.topologyEnsured = true;
      return { synced: true };
    } catch (err) {
      return {
        synced: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async syncEntryToSeasons(
    board: RecordBoard,
    entry: RecordEntry,
    commitMessage?: string,
  ): Promise<{ synced: boolean; seasonsNoteId?: string; action?: 'CREATED' | 'UPDATED'; error?: string }> {
    if (entry.entryKind === 'ZONE_LABEL') {
      return { synced: false };
    }

    try {
      if (!this.topologyEnsured) {
        await this.ensureTopology([board]);
      }

      const externalId =
        entry.seasonsExternalId ||
        (entry.entryKind === 'LIVING_RECORD' && entry.slotKey
          ? `records:slot:${board.slug}:${entry.slotKey}`
          : `records:entry:${entry.id}`);

      const res = await this.topsAxon.upsertTopRecordNote({
        externalId,
        boardSlug: board.slug,
        boardTitle: board.title,
        entryKind: entry.entryKind === 'STREAK' ? 'STREAK' : entry.entryKind === 'ATTACHED_NOTE' ? 'ATTACHED_NOTE' : entry.entryKind === 'LIVING_RECORD' ? 'LIVING_RECORD' : 'LIKED_POST',
        slotKey: entry.slotKey,
        title: entry.title,
        content: entry.text || entry.title,
        actorId: entry.actorId,
        actorName: entry.actorName,
        numericValue: entry.numericValue,
        unitLabel: entry.unitLabel ?? board.unitLabel,
        likesTotal: entry.likesCount,
        likes7d: entry.windowLikesCount ?? entry.likesCount,
        topPatrons: (entry.patrons || []).map((p) => ({ actorId: p.actorId, count: p.count })),
        boardRank: entry.rank ?? undefined,
        screenshotUrl: entry.screenshotUrl,
        tags: entry.tags,
        privacy: board.privacy === 'PUBLIC' ? 'public' : 'private',
        streamSlug: board.seasonsStreamSlug || 'lemon-records',
        feedSlug: board.seasonsFeedSlug || `tops-${board.slug}`,
        commitMessage,
        trackRevisions: entry.entryKind === 'LIVING_RECORD' || entry.entryKind === 'STREAK',
        metadata: {
          recordEntryId: entry.id,
          posX: entry.posX,
          posY: entry.posY,
        },
      });

      return {
        synced: true,
        seasonsNoteId: res.noteId,
        action: res.action,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.debug(`Seasons sync skipped for entry ${entry.id}: ${message}`);
      return { synced: false, error: message };
    }
  }

  async syncLikePulse(
    seasonsNoteId: string,
    actorId: string,
    noteText?: string,
  ): Promise<boolean> {
    if (!seasonsNoteId) return false;
    try {
      await this.topsAxon.syncLikePulse(seasonsNoteId, actorId, noteText);
      return true;
    } catch {
      return false;
    }
  }

  async attachExistingNoteToBoard(
    seasonsNoteId: string,
    board: RecordBoard,
    posX: number,
    posY: number,
  ): Promise<{ note: any | null; attached: boolean }> {
    try {
      const note = await this.client.getNote<any>(seasonsNoteId);
      await this.topsAxon.attachNoteToTopBoard(seasonsNoteId, {
        boardSlug: board.slug,
        boardTitle: board.title,
        posX,
        posY,
      });
      return { note, attached: true };
    } catch {
      return { note: null, attached: false };
    }
  }

  async searchNotes(params: { search?: string; feedSlug?: string; limit?: number }) {
    try {
      const res = await this.client.getNotesPage({
        search: params.search,
        feedSlug: params.feedSlug,
        limit: params.limit ?? 20,
        privacy: 'all',
        sortBy: 'updatedAt',
        sortOrder: 'desc',
      });
      return { available: true, ...res };
    } catch (err) {
      return {
        available: false,
        total: 0,
        limit: params.limit ?? 20,
        offset: 0,
        hasMore: false,
        items: [],
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
