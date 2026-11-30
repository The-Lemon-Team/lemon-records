import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseService } from '../src/database/database.service';
import { FlowsIntegrationService } from '../src/integrations/flows-integration.service';
import { HeroesIntegrationService } from '../src/integrations/heroes-integration.service';
import { SeasonsIntegrationService } from '../src/integrations/seasons-integration.service';
import { RecordsMcpExecutor } from '../src/mcp/records-mcp.executor';
import { RecordsBusService } from '../src/records/records-bus.service';
import { RecordsService } from '../src/records/records.service';

async function createTestHarness() {
  const db = new DatabaseService(); // not calling onModuleInit -> in-memory mode
  const bus = new RecordsBusService();
  const heroes = new HeroesIntegrationService();
  const seasons = new SeasonsIntegrationService();
  const flows = new FlowsIntegrationService(db, bus);

  // Stub external network calls so tests are deterministic & offline-safe
  (seasons as any).ensureTopology = async () => ({ synced: true });
  (seasons as any).syncEntryToSeasons = async (_board: any, entry: any) => ({
    synced: true,
    seasonsNoteId: `sn-${entry.id}`,
    action: 'UPDATED',
  });
  (seasons as any).attachExistingNoteToBoard = async (noteId: string) => ({
    attached: true,
    note: {
      id: noteId,
      title: 'Overwatch Season Highlight',
      summary: 'Imported note from Lemon Seasons',
      author: 'actor-luna',
      hashtags: ['highlight'],
      images: [],
    },
  });
  (flows as any).ensureCoreFlowsAndRegister = async () => ({
    connected: false,
    coreApiUrl: 'http://127.0.0.1:3000/api',
    flows: {},
  });

  const service = new RecordsService(db, bus, heroes, seasons, flows);
  await service.onModuleInit();
  const mcp = new RecordsMcpExecutor(service, flows);
  return { service, flows, mcp };
}

test('Living Record rewrite preserves RecordRevision and enforces STRICT_IMPROVE', async () => {
  const { service, flows } = await createTestHarness();

  // Attempt lower score than seeded 45 frags
  const lower = await service.rewriteLivingRecord('entry-ow-frags', {
    actorId: 'actor-hades',
    numericValue: 32,
    text: 'Good game but short of record',
  });
  assert.equal(lower.promoted, false);
  assert.equal(lower.entry.numericValue, 45);
  assert.equal(lower.entry.actorId, 'actor-vector');

  // Beat record with 52 frags
  const higher = await service.rewriteLivingRecord('entry-ow-frags', {
    actorId: 'actor-hades',
    numericValue: 52,
    text: '52 frags on Tracer!',
    speechText: 'Новый король фрагов — 52!',
  });
  assert.equal(higher.promoted, true);
  assert.equal(higher.entry.numericValue, 52);
  assert.equal(higher.entry.actorId, 'actor-hades');

  const detail = service.getEntryDetail('entry-ow-frags');
  assert.ok(detail.revisions.length >= 2, 'Previous champion & failed attempt should be in revisions');
  assert.equal(detail.revisions[0].numericValue, 45);

  const proj = flows.getProjectionState();
  const owLeader = proj.boardLeaders.find((b) => b.boardSlug === 'overwatch');
  assert.equal(owLeader?.numericValue, 52);
  assert.equal(owLeader?.actorId, 'actor-hades');

  flows.onModuleDestroy();
});

test('Repeatable time-stamped likes, undo deletion, and crown switch on CHARACTER_LIKES board', async () => {
  const { service, flows } = await createTestHarness();

  const created = await service.createEntry({
    boardId: 'board-vibes',
    entryKind: 'LIKED_POST',
    actorId: 'actor-luna',
    title: 'Sunset Roof Synth',
    text: 'Golden hour synth session',
    posX: 520,
    posY: 240,
    syncToSeasons: false,
  });
  assert.equal(created.entry.posX, 520);
  assert.equal(created.entry.posY, 240);

  // Add multiple likes over time from the same character (never toggles off)
  const like1 = await service.addLike(created.entry.id, { actorId: 'actor-hades', note: 'Day 1' });
  const like2 = await service.addLike(created.entry.id, { actorId: 'actor-hades', note: 'Day 2' });
  assert.equal(like2.entry.likesCount, 2);

  // Undo one like cleanly
  const undone = await service.removeLike(like1.like.id);
  assert.equal(undone.deleted, true);
  assert.equal(undone.entry?.likesCount, 1);

  // Add 5 more likes to overtake seeded 5-like leader
  for (let i = 0; i < 5; i++) {
    await service.addLike(created.entry.id, { actorId: 'actor-vector' });
  }
  const view = service.getBoardView('board-vibes', 'all');
  assert.equal(view.podium[0].id, created.entry.id);
  assert.equal(view.podium[0].likesCount, 6);

  flows.onModuleDestroy();
});

test('Free 2D Miro movement, cross-board move, Main Screen pin & Seasons attachment + MCP', async () => {
  const { service, flows, mcp } = await createTestHarness();

  // Move card freely in 2D
  const moved = await service.moveEntryPosition('entry-vibe-loft', {
    posX: 880,
    posY: 410,
    zIndex: 19,
  });
  assert.equal(moved.posX, 880);
  assert.equal(moved.posY, 410);
  assert.equal(moved.zIndex, 19);

  // Pin entry onto Main Tops board
  const pin = await service.pinEntryToBoard('main-tops', {
    entryId: 'entry-food-ramen',
    posX: 600,
    posY: 320,
    pinLabel: '🍜 Рамен #1',
  });
  assert.equal(pin.posX, 600);
  assert.equal(pin.posY, 320);

  // Attach an existing Lemon Seasons note at (x, y)
  const attached = await service.attachSeasonsNoteToBoard('main-tops', {
    seasonsNoteId: 'seasons-note-77',
    posX: 340,
    posY: 280,
  });
  assert.equal(attached.entry.entryKind, 'ATTACHED_NOTE');
  assert.equal(attached.entry.seasonsNoteId, 'seasons-note-77');
  assert.equal(attached.entry.posX, 340);

  // Verify MCP tools work end-to-end
  const rpcRes = (await mcp.handleJsonRpc({
    id: 1,
    method: 'tools/call',
    params: { name: 'get_projection_state', arguments: {} },
  })) as any;
  const parsed = JSON.parse(rpcRes.result.content[0].text);
  assert.ok(parsed.totalBoards >= 5);
  assert.ok(Array.isArray(parsed.actorStandings));

  flows.onModuleDestroy();
});
