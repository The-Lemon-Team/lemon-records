import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as crypto from 'crypto';
import { RecordsStreamEvent } from '@lemon/records-sdk';
import { connect, NatsConnection, StringCodec } from 'nats';
import { Observable, Subject } from 'rxjs';

/**
 * Local SSE stream for UI + NATS StackBus publisher (`lemon.lemon-records.<domain>.<event>`).
 */
@Injectable()
export class RecordsBusService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RecordsBusService.name);
  private readonly subject = new Subject<RecordsStreamEvent>();
  private readonly codec = StringCodec();
  private nc: NatsConnection | null = null;

  get events$(): Observable<RecordsStreamEvent> {
    return this.subject.asObservable();
  }

  get isNatsConnected(): boolean {
    return Boolean(this.nc && !this.nc.isClosed());
  }

  async onModuleInit(): Promise<void> {
    const natsUrl = process.env.NATS_URL;
    if (!natsUrl) return;
    try {
      this.nc = await connect({ servers: natsUrl, timeout: 2500 });
      this.logger.log(`Connected Records NATS relay to ${natsUrl}`);
    } catch (err) {
      this.logger.warn(
        `NATS relay unavailable (${err instanceof Error ? err.message : String(err)}); running local SSE only.`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.nc) {
      await this.nc.close().catch(() => {});
      this.nc = null;
    }
  }

  emit(
    domain: RecordsStreamEvent['domain'],
    event: string,
    payload: Record<string, unknown>,
    opts?: { boardId?: string | null; entryId?: string | null; actorId?: string | null },
  ): RecordsStreamEvent {
    const packet: RecordsStreamEvent = {
      eventId: crypto.randomUUID(),
      domain,
      event,
      boardId: opts?.boardId ?? null,
      entryId: opts?.entryId ?? null,
      actorId: opts?.actorId ?? null,
      payload,
      timestamp: new Date().toISOString(),
    };

    this.subject.next(packet);

    if (this.nc && !this.nc.isClosed()) {
      const topic = `lemon.lemon-records.${domain}.${event}`;
      const envelope = {
        eventId: packet.eventId,
        dedupKey: `${domain}:${event}:${opts?.entryId || opts?.boardId || packet.eventId}`,
        topic,
        projectSlug: 'lemon-records',
        domain,
        event,
        sourceApp: 'lemon-records',
        timestamp: packet.timestamp,
        tags: ['lemon-records', domain, event],
        payload,
      };
      try {
        this.nc.publish(topic, this.codec.encode(JSON.stringify(envelope)));
      } catch (err) {
        this.logger.debug(`NATS publish skipped: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return packet;
  }
}
