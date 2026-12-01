import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { CoreCombinatorClient } from '@lemon/core-combinator-sdk';
import {
  RecordBoard,
  RecordEntry,
  RecordLike,
  RecordsProjectionState,
} from '@lemon/records-sdk';
import { DatabaseService } from '../database/database.service';
import { RecordsBusService } from '../records/records-bus.service';
import { buildProjectionSnapshot } from '../records/records.store-helpers';

@Injectable()
export class FlowsIntegrationService implements OnModuleDestroy {
  private readonly logger = new Logger(FlowsIntegrationService.name);
  public readonly coreApiUrl: string;
  public readonly projectariumUrl: string;
  private readonly combinator: CoreCombinatorClient;
  private readonly startedAt = Date.now();
  private flowIds: Record<string, string | undefined> = {};
  private projectionState: RecordsProjectionState = {
    updatedAt: new Date().toISOString(),
    totalBoards: 0,
    totalEntries: 0,
    totalLikes: 0,
    boardLeaders: [],
    actorStandings: [],
  };
  private pendingSeasonsTimers = new Map<string, NodeJS.Timeout>();
  private coreConnected = false;

  constructor(
    private readonly db: DatabaseService,
    private readonly bus: RecordsBusService,
  ) {
    this.coreApiUrl = (process.env.LEMON_CORE_API_URL || 'http://127.0.0.1:3000/api').replace(/\/+$/, '');
    this.projectariumUrl = (
      process.env.LEMON_PROJECTARIUM_URL || this.coreApiUrl
    ).replace(/\/+$/, '');
    this.combinator = new CoreCombinatorClient({
      baseUrl: this.coreApiUrl,
      projectSlug: 'lemon-records',
    });
  }

  onModuleDestroy(): void {
    for (const timer of this.pendingSeasonsTimers.values()) {
      clearTimeout(timer);
    }
    this.pendingSeasonsTimers.clear();
  }

  getProjectionState(): RecordsProjectionState {
    return this.projectionState;
  }

  getShardHealth() {
    return {
      status: 'OK',
      projectSlug: 'lemon-records',
      shardId: process.env.LEMON_SHARD_ID || 'shard-lemon-records-01',
      tier: 'embedded',
      uptimeSec: Math.floor((Date.now() - this.startedAt) / 1000),
      db: { connected: this.db.isAvailable },
      bus: { driver: this.bus.isNatsConnected ? 'nats' : 'memory-sse', connected: true },
      coreFlows: { connected: this.coreConnected, flows: this.flowIds },
      projection: {
        totalBoards: this.projectionState.totalBoards,
        totalEntries: this.projectionState.totalEntries,
        totalLikes: this.projectionState.totalLikes,
        updatedAt: this.projectionState.updatedAt,
      },
    };
  }

  /**
   * Registers the lemon-records Composite Neuron in lemon-core (CONTEXT, MUTEX, BATCH, OBSERVER)
   * and registers the app/shard with Projectarium Port Shield (best-effort).
   */
  async ensureCoreFlowsAndRegister(): Promise<{
    connected: boolean;
    coreApiUrl: string;
    flows: Record<string, string | undefined>;
    error?: string;
  }> {
    try {
      const neuron = await this.combinator.neurons.ensureCompositeNeuron({
        name: 'Lemon Records Tops Flows',
        path: 'records.platform',
        flows: {
          context: {
            config: {
              service: 'lemon-records',
              capabilities: [
                'living-records',
                'timestamped-likes',
                'free-2d-canvas',
                'multiboards',
                'seasons-tops-sync',
              ],
            },
          },
          mutex: {
            isExclusive: true,
            onConflict: 'queue',
            leaseTimeoutSeconds: 30,
          },
          batch: {
            maxBatchSize: 15,
            maxWaitSeconds: 10,
            idleTimeoutSeconds: 5,
            deduplicationKey: 'entryId',
          },
          observer: {},
        },
      });

      this.flowIds = {
        contextId: neuron.flows?.context?.id,
        mutexId: neuron.flows?.mutex?.id,
        batchId: neuron.flows?.batch?.id,
        observerId: neuron.flows?.observer?.id,
      };
      this.coreConnected = true;

      await this.registerInProjectarium();
      return {
        connected: true,
        coreApiUrl: this.coreApiUrl,
        flows: this.flowIds,
      };
    } catch (err) {
      this.coreConnected = false;
      return {
        connected: false,
        coreApiUrl: this.coreApiUrl,
        flows: this.flowIds,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /**
   * Recomputes the materialised PROJECTION snapshot (`records/leaderboard` & `records/actor-standings`),
   * stores it locally in `lemon_records_db`, emits on `@lemon/stack-bus`, and forwards to `lemon-core`.
   */
  async recomputeProjection(
    boards: RecordBoard[],
    entries: RecordEntry[],
    likes: RecordLike[],
    reason: string,
  ): Promise<RecordsProjectionState> {
    this.projectionState = buildProjectionSnapshot(boards, entries, likes);

    if (this.db.isAvailable) {
      try {
        await this.db.query(
          `INSERT INTO records_projection_snapshots (key, state, updated_at)
           VALUES ('global_standings', $1::jsonb, NOW())
           ON CONFLICT (key) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()`,
          [JSON.stringify(this.projectionState)],
        );
      } catch (err) {
        this.logger.debug(`Projection DB persist skipped: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    this.bus.emit('projection', 'updated', {
      reason,
      projection: this.projectionState,
    });

    const observerId = this.flowIds.observerId || this.flowIds.contextId;
    if (this.coreConnected && observerId) {
      this.combinator.chronicle
        .emit(observerId, {
          eventType: 'RECORDS_PROJECTION_UPDATED',
          source: 'lemon-records',
          payload: {
            reason,
            totalBoards: this.projectionState.totalBoards,
            totalEntries: this.projectionState.totalEntries,
            totalLikes: this.projectionState.totalLikes,
            boardLeaders: this.projectionState.boardLeaders,
            actorStandings: this.projectionState.actorStandings,
          },
        })
        .catch(() => {});
    }

    return this.projectionState;
  }

  /**
   * Emits a domain chronicle impulse (CROWN_STOLEN, RECORD_REWRITTEN, LIKE_ADDED, ENTRY_MOVED)
   * to lemon-core OBSERVER flow.
   */
  emitFlowChronicle(eventType: string, payload: Record<string, unknown>): void {
    const observerId = this.flowIds.observerId || this.flowIds.contextId;
    if (!this.coreConnected || !observerId) return;
    this.combinator.chronicle
      .emit(observerId, {
        eventType,
        source: 'lemon-records',
        payload,
      })
      .catch(() => {});
  }

  /**
   * Coalesces rapid bursts of likes or 2D drag moves (`dedupKey: entryId`) via a BATCH window
   * before flushing to `@lemon/seasons-neurons`.
   */
  scheduleBatchedSeasonsSync(entryId: string, flushFn: () => Promise<void>): void {
    const existing = this.pendingSeasonsTimers.get(entryId);
    if (existing) clearTimeout(existing);

    if (this.coreConnected && this.flowIds.batchId) {
      this.combinator.batch
        .push(this.flowIds.batchId, { entryId, queuedAt: new Date().toISOString() }, entryId)
        .catch(() => {});
    }

    const timer = setTimeout(() => {
      this.pendingSeasonsTimers.delete(entryId);
      flushFn().catch((err) =>
        this.logger.debug(`Batched Seasons sync failed for ${entryId}: ${err instanceof Error ? err.message : String(err)}`),
      );
    }, 1500);

    this.pendingSeasonsTimers.set(entryId, timer);
  }

  private async registerInProjectarium(): Promise<void> {
    const apiPort = Number(process.env.PORT || 3060);
    const host = process.env.LEMON_PUBLIC_HOST || 'localhost';
    try {
      await fetch(`${this.projectariumUrl}/projectarium/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectSlug: 'lemon-records',
          projectName: 'Lemon Records (Tops)',
          appName: 'Lemon Records API & Core Shard',
          role: 'api',
          environment: process.env.NODE_ENV === 'production' ? 'production' : 'dev',
          networkMode: 'local',
          preferredPort: apiPort,
          healthUrl: `http://${host}:${apiPort}/api/shard/health`,
          context: {
            shard: {
              shardId: process.env.LEMON_SHARD_ID || 'shard-lemon-records-01',
              tier: 'embedded',
              apiBaseUrl: `http://${host}:${apiPort}/api`,
              capabilities: ['CONTEXT', 'MUTEX', 'BATCH', 'OBSERVER', 'PROJECTION'],
              customReducers: ['records/leaderboard', 'records/actor-standings'],
            },
          },
        }),
        signal: AbortSignal.timeout(2000),
      });
    } catch {
      // Best-effort registration when Projectarium is offline
    }
  }
}
