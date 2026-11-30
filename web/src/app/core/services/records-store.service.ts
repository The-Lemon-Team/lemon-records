import { Injectable, computed, inject, signal } from '@angular/core';
import type {
  ActorStanding,
  RecordBoard,
  RecordEntry,
  RecordHeroProfile,
  RecordLikesWindow,
  RecordsBoardView,
} from '@lemon/records-sdk';
import { RecordsApiService } from './records-api.service';

export interface UndoLikeToast {
  likeId: string;
  entryId: string;
  entryTitle: string;
  actorName: string;
}

@Injectable({ providedIn: 'root' })
export class RecordsStoreService {
  private readonly api = inject(RecordsApiService);
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  readonly heroes = signal<RecordHeroProfile[]>([]);
  readonly activeActorId = signal<string>('actor-hades');
  readonly boards = signal<RecordBoard[]>([]);
  readonly activeBoardSlug = signal<string>('main-tops');
  readonly activeWindow = signal<RecordLikesWindow>('all');
  readonly boardView = signal<RecordsBoardView | null>(null);
  readonly standings = signal<ActorStanding[]>([]);
  readonly cardDensity = signal<'compact' | 'normal'>('compact');
  readonly snapToGrid = signal<boolean>(false);
  readonly loading = signal<boolean>(false);
  readonly undoToast = signal<UndoLikeToast | null>(null);

  readonly activeActor = computed<RecordHeroProfile>(() => {
    const id = this.activeActorId();
    return (
      this.heroes().find((h) => h.id === id) ||
      this.heroes()[0] || {
        id: 'actor-hades',
        name: 'Аид',
        avatarIcon: 'flame',
        accentColor: 'rose',
      }
    );
  });

  readonly activeBoard = computed<RecordBoard | null>(() => this.boardView()?.board ?? null);

  async init(): Promise<void> {
    this.loading.set(true);
    try {
      const [heroes, boards, standings] = await Promise.all([
        this.api.listHeroes(),
        this.api.listBoards(),
        this.api.getActorStandings(),
      ]);
      this.heroes.set(heroes);
      if (heroes.length > 0 && !heroes.some((h) => h.id === this.activeActorId())) {
        this.activeActorId.set(heroes[0].id);
      }
      this.boards.set(boards);
      this.standings.set(standings);
      const targetSlug = boards.find((b) => b.slug === this.activeBoardSlug())?.slug || boards[0]?.slug || 'main-tops';
      this.activeBoardSlug.set(targetSlug);
      await this.loadActiveBoard();
    } finally {
      this.loading.set(false);
    }
  }

  async selectBoard(slug: string): Promise<void> {
    this.activeBoardSlug.set(slug);
    await this.loadActiveBoard();
  }

  async setWindow(window: RecordLikesWindow): Promise<void> {
    this.activeWindow.set(window);
    await this.loadActiveBoard();
  }

  async loadActiveBoard(): Promise<void> {
    const slug = this.activeBoardSlug();
    const [view, boards, standings] = await Promise.all([
      this.api.getBoardView(slug, this.activeWindow()),
      this.api.listBoards(),
      this.api.getActorStandings(),
    ]);
    this.boardView.set(view);
    this.boards.set(boards);
    this.standings.set(standings);
  }

  async likeEntry(entry: RecordEntry, note?: string): Promise<void> {
    const actor = this.activeActor();
    const res = await this.api.addLike(entry.id, { actorId: actor.id, note });
    this.showUndoToast({
      likeId: res.like.id,
      entryId: entry.id,
      entryTitle: entry.title,
      actorName: actor.name,
    });
    await this.loadActiveBoard();
  }

  async undoLastLike(): Promise<void> {
    const toast = this.undoToast();
    if (!toast) return;
    this.dismissUndoToast();
    await this.api.removeLike(toast.likeId);
    await this.loadActiveBoard();
  }

  dismissUndoToast(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = null;
    this.undoToast.set(null);
  }

  async moveEntry(entryId: string, posX: number, posY: number, zIndex?: number, targetBoardId?: string): Promise<void> {
    // Optimistic local update for zero-jitter Miro drag
    this.boardView.update((view) => {
      if (!view) return view;
      if (targetBoardId && targetBoardId !== view.board.id) {
        return { ...view, entries: view.entries.filter((e) => e.id !== entryId) };
      }
      return {
        ...view,
        entries: view.entries.map((e) =>
          e.id === entryId ? { ...e, posX, posY, zIndex: zIndex ?? e.zIndex } : e,
        ),
      };
    });
    await this.api.moveEntryPosition(entryId, { posX, posY, zIndex, boardId: targetBoardId });
    if (targetBoardId) {
      await this.loadActiveBoard();
    }
  }

  async movePin(pinId: string, posX: number, posY: number, zIndex?: number): Promise<void> {
    this.boardView.update((view) => {
      if (!view) return view;
      return {
        ...view,
        pins: view.pins.map((p) => (p.id === pinId ? { ...p, posX, posY, zIndex: zIndex ?? p.zIndex } : p)),
      };
    });
    await this.api.movePinPosition(pinId, { posX, posY, zIndex });
  }

  private showUndoToast(toast: UndoLikeToast): void {
    this.dismissUndoToast();
    this.undoToast.set(toast);
    this.toastTimer = setTimeout(() => {
      this.undoToast.set(null);
    }, 4500);
  }
}
