import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { RecordBoard, RecordRankingMode, RecordSortDirection } from '@lemon/records-sdk';
import { ModalOverlayDirective } from '../../core/directives/modal-overlay.directive';
import { RecordsApiService } from '../../core/services/records-api.service';
import { CARTOON_LANDSCAPES, CARTOON_SKY_VIBES } from '../../core/utils/cartoon-canvas.utils';

@Component({
  selector: 'app-board-editor-modal',
  standalone: true,
  imports: [FormsModule, ModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-editor-modal.component.html',
})
export class BoardEditorModalComponent {
  private readonly api = inject(RecordsApiService);

  readonly isOpen = input<boolean>(false);
  readonly editingBoard = input<RecordBoard | null>(null);

  readonly close = output<void>();
  readonly saved = output<string>();

  readonly title = signal<string>('');
  readonly icon = signal<string>('🏆');
  readonly unitLabel = signal<string>('');
  readonly rankingMode = signal<RecordRankingMode>('HYBRID');
  readonly sortDirection = signal<RecordSortDirection>('DESC');
  readonly vibeId = signal<string>('CHRONO_DAYFLOW');
  readonly landscapeId = signal<string>('URBAN_MINIMAL');

  readonly vibes = CARTOON_SKY_VIBES;
  readonly landscapes = CARTOON_LANDSCAPES;

  constructor() {
    effect(() => {
      if (!this.isOpen()) {
        this.resetForm();
        return;
      }
      const b = this.editingBoard();
      if (b) {
        this.title.set(b.title);
        this.icon.set(b.icon);
        this.unitLabel.set(b.unitLabel);
        this.rankingMode.set(b.rankingMode);
        this.sortDirection.set(b.sortDirection);
        this.vibeId.set(b.vibeId);
        this.landscapeId.set(b.landscapeId);
      } else {
        this.resetForm();
      }
    }, { allowSignalWrites: true });
  }

  async submit(): Promise<void> {
    if (!this.title().trim()) return;
    const existing = this.editingBoard();
    if (existing) {
      const updated = await this.api.updateBoard(existing.id, {
        title: this.title().trim(),
        icon: this.icon().trim() || '🏆',
        unitLabel: this.unitLabel().trim(),
        rankingMode: this.rankingMode(),
        sortDirection: this.sortDirection(),
        vibeId: this.vibeId(),
        landscapeId: this.landscapeId(),
      });
      this.saved.emit(updated.slug);
    } else {
      const created = await this.api.createBoard({
        title: this.title().trim(),
        icon: this.icon().trim() || '🏆',
        unitLabel: this.unitLabel().trim(),
        rankingMode: this.rankingMode(),
        sortDirection: this.sortDirection(),
        vibeId: this.vibeId(),
        landscapeId: this.landscapeId(),
      });
      this.saved.emit(created.slug);
    }
    this.close.emit();
  }

  private resetForm(): void {
    this.title.set('');
    this.icon.set('🏆');
    this.unitLabel.set('');
    this.rankingMode.set('HYBRID');
    this.sortDirection.set('DESC');
    this.vibeId.set('CHRONO_DAYFLOW');
    this.landscapeId.set('URBAN_MINIMAL');
  }
}
