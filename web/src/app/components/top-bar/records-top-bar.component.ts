import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { ActorStanding, RecordHeroProfile, RecordLikesWindow } from '@lemon/records-sdk';
import { getActorBadgeClass, getActorEmoji } from '../../core/utils/cartoon-canvas.utils';

@Component({
  selector: 'app-records-top-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './records-top-bar.component.html',
})
export class RecordsTopBarComponent {
  readonly heroes = input.required<RecordHeroProfile[]>();
  readonly activeActor = input.required<RecordHeroProfile>();
  readonly activeWindow = input.required<RecordLikesWindow>();
  readonly cardDensity = input.required<'compact' | 'normal'>();
  readonly standings = input<ActorStanding[]>([]);
  readonly isDark = input<boolean>(false);

  readonly selectActor = output<string>();
  readonly windowChange = output<RecordLikesWindow>();
  readonly toggleDensity = output<void>();
  readonly toggleTheme = output<void>();
  readonly openCreateEntry = output<void>();
  readonly openAttachSeasons = output<void>();

  readonly windows: Array<{ id: RecordLikesWindow; label: string }> = [
    { id: 'all', label: 'Всё' },
    { id: '24h', label: '24ч' },
    { id: '7d', label: '7д' },
    { id: '30d', label: '30д' },
  ];

  protected readonly getActorEmoji = getActorEmoji;
  protected readonly getActorBadgeClass = getActorBadgeClass;

  getCrownsFor(actorId: string): number {
    return this.standings().find((s) => s.actorId === actorId)?.crownsCount ?? 0;
  }
}
