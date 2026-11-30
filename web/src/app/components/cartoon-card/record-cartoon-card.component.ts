import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { RecordEntry } from '@lemon/records-sdk';
import {
  getActorBadgeClass,
  getActorBorderClass,
  getActorEmoji,
} from '../../core/utils/cartoon-canvas.utils';

@Component({
  selector: 'app-record-cartoon-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './record-cartoon-card.component.html',
})
export class RecordCartoonCardComponent {
  readonly entry = input.required<RecordEntry>();
  readonly unitLabel = input<string>('');
  readonly density = input<'compact' | 'normal'>('compact');
  readonly selected = input<boolean>(false);
  readonly pinBadge = input<string | null>(null);
  readonly activeActorName = input<string>('Аид');

  readonly dragStartPointer = output<PointerEvent>();
  readonly boardDragStart = output<{ event: DragEvent; entryId: string }>();
  readonly boardDragEnd = output<void>();
  readonly inspect = output<RecordEntry>();
  readonly like = output<RecordEntry>();
  readonly extendStreak = output<RecordEntry>();

  protected readonly getActorBorderClass = getActorBorderClass;
  protected readonly getActorBadgeClass = getActorBadgeClass;
  protected readonly getActorEmoji = getActorEmoji;

  onCardPointerDown(event: PointerEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-card-action="true"]')) return;
    event.stopPropagation();
    this.dragStartPointer.emit(event);
  }

  onBoardTransferDragStart(event: DragEvent): void {
    event.stopPropagation();
    event.dataTransfer?.setData('text/plain', this.entry().id);
    this.boardDragStart.emit({ event, entryId: this.entry().id });
  }
}
