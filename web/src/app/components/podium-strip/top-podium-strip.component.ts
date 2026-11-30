import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import type { RecordBoard, RecordEntry } from '@lemon/records-sdk';
import { getActorBadgeClass, getActorEmoji } from '../../core/utils/cartoon-canvas.utils';

@Component({
  selector: 'app-top-podium-strip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './top-podium-strip.component.html',
})
export class TopPodiumStripComponent {
  readonly board = input.required<RecordBoard>();
  readonly podium = input.required<RecordEntry[]>();
  readonly activeActorName = input<string>('Аид');

  readonly focusEntry = output<RecordEntry>();
  readonly likeEntry = output<RecordEntry>();
  readonly inspectEntry = output<RecordEntry>();

  readonly collapsed = signal<boolean>(false);

  protected readonly getActorEmoji = getActorEmoji;
  protected readonly getActorBadgeClass = getActorBadgeClass;

  getMedal(index: number): string {
    return index === 0 ? '🥇' : index === 1 ? '🥈' : '🥉';
  }
}
