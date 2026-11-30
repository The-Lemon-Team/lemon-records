import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { RecordBoard } from '@lemon/records-sdk';
import { ModalOverlayDirective } from '../../core/directives/modal-overlay.directive';
import { RecordsApiService } from '../../core/services/records-api.service';

@Component({
  selector: 'app-attach-seasons-modal',
  standalone: true,
  imports: [FormsModule, ModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './attach-seasons-modal.component.html',
})
export class AttachSeasonsModalComponent {
  private readonly api = inject(RecordsApiService);

  readonly isOpen = input<boolean>(false);
  readonly board = input<RecordBoard | null>(null);
  readonly activeActorId = input.required<string>();

  readonly close = output<void>();
  readonly attached = output<void>();

  readonly search = signal<string>('');
  readonly notes = signal<any[]>([]);
  readonly seasonsAvailable = signal<boolean>(true);
  readonly loading = signal<boolean>(false);
  readonly manualNoteId = signal<string>('');
  readonly manualTitle = signal<string>('');

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        void this.loadNotes();
      } else {
        this.search.set('');
        this.manualNoteId.set('');
        this.manualTitle.set('');
      }
    }, { allowSignalWrites: true });
  }

  async loadNotes(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await this.api.searchSeasonsNotes(this.search());
      this.seasonsAvailable.set(Boolean(res.available));
      this.notes.set(res.items || []);
    } finally {
      this.loading.set(false);
    }
  }

  async attachNote(note: { id: string; title?: string; summary?: string }): Promise<void> {
    const b = this.board();
    if (!b) return;
    await this.api.attachSeasonsNote(b.id, {
      seasonsNoteId: note.id,
      title: note.title,
      text: note.summary,
      actorId: this.activeActorId(),
      posX: 240 + Math.round(Math.random() * 200),
      posY: 140 + Math.round(Math.random() * 140),
    });
    this.attached.emit();
    this.close.emit();
  }

  async attachManual(): Promise<void> {
    if (!this.manualNoteId().trim()) return;
    await this.attachNote({
      id: this.manualNoteId().trim(),
      title: this.manualTitle().trim() || undefined,
    });
  }
}
