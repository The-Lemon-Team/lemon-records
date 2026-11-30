import { ChangeDetectionStrategy, Component, OnInit, inject, signal, viewChild } from '@angular/core';
import type { RecordBoard, RecordEntry, RecordEntryKind } from '@lemon/records-sdk';
import { AttachSeasonsModalComponent } from './components/attach-seasons-modal/attach-seasons-modal.component';
import { BoardEditorModalComponent } from './components/board-modal/board-editor-modal.component';
import { RecordBoardNavComponent } from './components/board-nav/record-board-nav.component';
import { RecordComposerModalComponent } from './components/composer-modal/record-composer-modal.component';
import { RecordFreeCanvasComponent } from './components/free-canvas/record-free-canvas.component';
import { RecordInspectorModalComponent } from './components/inspector-modal/record-inspector-modal.component';
import { TopPodiumStripComponent } from './components/podium-strip/top-podium-strip.component';
import { RecordsTopBarComponent } from './components/top-bar/records-top-bar.component';
import { RecordsApiService } from './core/services/records-api.service';
import { RecordsStoreService } from './core/services/records-store.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RecordsTopBarComponent,
    RecordBoardNavComponent,
    TopPodiumStripComponent,
    RecordFreeCanvasComponent,
    RecordInspectorModalComponent,
    RecordComposerModalComponent,
    AttachSeasonsModalComponent,
    BoardEditorModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
})
export class AppComponent implements OnInit {
  protected readonly store = inject(RecordsStoreService);
  private readonly api = inject(RecordsApiService);

  readonly canvas = viewChild<RecordFreeCanvasComponent>('freeCanvas');
  readonly inspectedEntry = signal<RecordEntry | null>(null);
  readonly isComposerOpen = signal<boolean>(false);
  readonly isAttachSeasonsOpen = signal<boolean>(false);
  readonly isBoardModalOpen = signal<boolean>(false);
  readonly editingBoard = signal<RecordBoard | null>(null);
  readonly draggingEntryId = signal<string | null>(null);
  readonly isDark = signal<boolean>(
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );

  ngOnInit(): void {
    void this.store.init();
  }

  toggleTheme(): void {
    const next = !this.isDark();
    this.isDark.set(next);
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.classList.toggle('dark', next);
      root.classList.toggle('light', !next);
      root.setAttribute('data-theme-mode', next ? 'dark' : 'light');
      root.style.colorScheme = next ? 'dark' : 'light';
    }
  }

  async onCreateQuickEntry(payload: {
    entryKind: RecordEntryKind;
    title: string;
    text: string;
    numericValue?: number | null;
    slotKey?: string;
    screenshotDataUrl?: string;
    posX: number;
    posY: number;
  }): Promise<void> {
    const board = this.store.activeBoard();
    if (!board) return;
    let screenshotUrl: string | undefined;
    if (payload.screenshotDataUrl) {
      const up = await this.api.uploadBase64Image('quick-paste.png', payload.screenshotDataUrl);
      screenshotUrl = up.screenshotUrl;
    }
    await this.api.createEntry({
      boardId: board.id,
      entryKind: payload.entryKind,
      slotKey: payload.slotKey,
      actorId: this.store.activeActor().id,
      title: payload.title,
      text: payload.text,
      numericValue: payload.numericValue,
      screenshotUrl,
      posX: payload.posX,
      posY: payload.posY,
    });
    await this.store.loadActiveBoard();
  }

  async onExtendStreak(entry: RecordEntry): Promise<void> {
    await this.api.extendStreak(entry.id, { actorId: this.store.activeActor().id });
    await this.store.loadActiveBoard();
  }

  async onDropEntryToBoard(ev: { entryId: string; boardId: string }): Promise<void> {
    this.draggingEntryId.set(null);
    await this.store.moveEntry(ev.entryId, 200, 140, undefined, ev.boardId);
  }

  onFocusEntry(entry: RecordEntry): void {
    this.canvas()?.focusPoint(entry.posX, entry.posY);
  }

  openCreateBoard(): void {
    this.editingBoard.set(null);
    this.isBoardModalOpen.set(true);
  }

  openEditBoard(board: RecordBoard): void {
    this.editingBoard.set(board);
    this.isBoardModalOpen.set(true);
  }
}
