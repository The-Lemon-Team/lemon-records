import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import type { RecordBoard } from '@lemon/records-sdk';

@Component({
  selector: 'app-record-board-nav',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './record-board-nav.component.html',
})
export class RecordBoardNavComponent {
  readonly boards = input.required<RecordBoard[]>();
  readonly activeSlug = input.required<string>();
  readonly draggingEntryId = input<string | null>(null);

  readonly selectBoard = output<string>();
  readonly openCreateBoard = output<void>();
  readonly openEditBoard = output<RecordBoard>();
  readonly dropEntryToBoard = output<{ entryId: string; boardId: string }>();

  readonly hoveredBoardId = signal<string | null>(null);

  onDragOverBoard(event: DragEvent, boardId: string): void {
    if (!this.draggingEntryId()) return;
    event.preventDefault();
    this.hoveredBoardId.set(boardId);
  }

  onDragLeaveBoard(boardId: string): void {
    if (this.hoveredBoardId() === boardId) {
      this.hoveredBoardId.set(null);
    }
  }

  onDropOnBoard(event: DragEvent, board: RecordBoard): void {
    event.preventDefault();
    this.hoveredBoardId.set(null);
    const entryId = this.draggingEntryId() || event.dataTransfer?.getData('text/plain');
    if (entryId) {
      this.dropEntryToBoard.emit({ entryId, boardId: board.id });
    }
  }
}
