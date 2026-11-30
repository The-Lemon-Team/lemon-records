import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { RecordBoard, RecordEntryKind } from '@lemon/records-sdk';
import { ModalOverlayDirective } from '../../core/directives/modal-overlay.directive';
import { RecordsApiService } from '../../core/services/records-api.service';

@Component({
  selector: 'app-record-composer-modal',
  standalone: true,
  imports: [FormsModule, ModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './record-composer-modal.component.html',
})
export class RecordComposerModalComponent {
  private readonly api = inject(RecordsApiService);

  readonly isOpen = input<boolean>(false);
  readonly board = input<RecordBoard | null>(null);
  readonly activeActorId = input.required<string>();
  readonly activeActorName = input.required<string>();

  readonly close = output<void>();
  readonly created = output<void>();

  readonly entryKind = signal<RecordEntryKind>('LIVING_RECORD');
  readonly title = signal<string>('');
  readonly slotKey = signal<string>('');
  readonly numericValue = signal<string>('');
  readonly text = signal<string>('');
  readonly tagsText = signal<string>('');
  readonly screenshotPreview = signal<string | null>(null);
  readonly saving = signal<boolean>(false);

  constructor() {
    effect(() => {
      if (!this.isOpen()) {
        this.resetForm();
      }
    }, { allowSignalWrites: true });
  }

  onPaste(event: ClipboardEvent): void {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (!file) continue;
        const reader = new FileReader();
        reader.onload = () => this.screenshotPreview.set(String(reader.result || ''));
        reader.readAsDataURL(file);
        event.preventDefault();
        break;
      }
    }
  }

  async submit(): Promise<void> {
    const b = this.board();
    if (!b || !this.title().trim() || this.saving()) return;
    this.saving.set(true);
    try {
      let screenshotUrl: string | undefined;
      if (this.screenshotPreview()) {
        const up = await this.api.uploadBase64Image('record-paste.png', this.screenshotPreview()!);
        screenshotUrl = up.screenshotUrl;
      }
      const rawNum = this.numericValue().trim();
      const numeric = rawNum !== '' && Number.isFinite(Number(rawNum)) ? Number(rawNum) : null;
      const tags = this.tagsText()
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, '').trim())
        .filter(Boolean);

      await this.api.createEntry({
        boardId: b.id,
        entryKind: this.entryKind(),
        slotKey: this.entryKind() === 'LIVING_RECORD' ? this.slotKey().trim() || this.title().trim().toLowerCase().replace(/\s+/g, '-') : undefined,
        actorId: this.activeActorId(),
        title: this.title().trim(),
        text: this.text().trim(),
        numericValue: numeric,
        screenshotUrl,
        tags,
        posX: 200 + Math.round(Math.random() * 240),
        posY: 120 + Math.round(Math.random() * 140),
      });

      this.created.emit();
      this.close.emit();
    } finally {
      this.saving.set(false);
    }
  }

  private resetForm(): void {
    this.entryKind.set('LIVING_RECORD');
    this.title.set('');
    this.slotKey.set('');
    this.numericValue.set('');
    this.text.set('');
    this.tagsText.set('');
    this.screenshotPreview.set(null);
    this.saving.set(false);
  }
}
