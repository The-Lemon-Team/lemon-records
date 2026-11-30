import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { RecordBoard, RecordEntry, RecordLike, RecordRevision } from '@lemon/records-sdk';
import { ModalOverlayDirective } from '../../core/directives/modal-overlay.directive';
import { RecordsApiService } from '../../core/services/records-api.service';
import { getActorBadgeClass, getActorEmoji } from '../../core/utils/cartoon-canvas.utils';

@Component({
  selector: 'app-record-inspector-modal',
  standalone: true,
  imports: [FormsModule, DatePipe, ModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './record-inspector-modal.component.html',
})
export class RecordInspectorModalComponent {
  private readonly api = inject(RecordsApiService);

  readonly entry = input<RecordEntry | null>(null);
  readonly boards = input.required<RecordBoard[]>();
  readonly activeActorId = input.required<string>();
  readonly activeActorName = input.required<string>();

  readonly close = output<void>();
  readonly mutated = output<void>();
  readonly like = output<RecordEntry>();

  readonly detailEntry = signal<RecordEntry | null>(null);
  readonly revisions = signal<RecordRevision[]>([]);
  readonly likes = signal<RecordLike[]>([]);
  readonly patrons = signal<Array<{ actorId: string; actorName?: string; actorAvatar?: string; count: number }>>([]);
  readonly rewriteValue = signal<string>('');
  readonly rewriteText = signal<string>('');
  readonly rewriteScreenshot = signal<string | null>(null);
  readonly forceReplace = signal<boolean>(false);
  readonly statusMessage = signal<string | null>(null);
  readonly pinTargetBoardId = signal<string>('board-main-tops');

  protected readonly getActorEmoji = getActorEmoji;
  protected readonly getActorBadgeClass = getActorBadgeClass;

  constructor() {
    effect(() => {
      const target = this.entry();
      if (!target) {
        this.resetState();
        return;
      }
      this.detailEntry.set(target);
      this.rewriteValue.set(target.numericValue !== null && target.numericValue !== undefined ? String(target.numericValue) : '');
      this.rewriteText.set(target.text || '');
      this.rewriteScreenshot.set(null);
      this.forceReplace.set(false);
      this.statusMessage.set(null);
      void this.loadDetail(target.id);
    }, { allowSignalWrites: true });
  }

  async loadDetail(entryId: string): Promise<void> {
    const res = await this.api.getEntryDetail(entryId);
    this.detailEntry.set(res.entry);
    this.revisions.set(res.revisions);
    this.likes.set(res.likes);
    this.patrons.set(res.patrons || []);
  }

  onPaste(event: ClipboardEvent): void {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (!file) continue;
        const reader = new FileReader();
        reader.onload = () => this.rewriteScreenshot.set(String(reader.result || ''));
        reader.readAsDataURL(file);
        event.preventDefault();
        break;
      }
    }
  }

  async submitRewrite(): Promise<void> {
    const e = this.detailEntry();
    if (!e) return;
    let screenshotUrl: string | undefined;
    if (this.rewriteScreenshot()) {
      const up = await this.api.uploadBase64Image('rewrite.png', this.rewriteScreenshot()!);
      screenshotUrl = up.screenshotUrl;
    }
    const rawNum = this.rewriteValue().trim();
    const numericValue = rawNum !== '' && Number.isFinite(Number(rawNum)) ? Number(rawNum) : undefined;
    const res = await this.api.rewriteLivingRecord(e.id, {
      actorId: this.activeActorId(),
      numericValue,
      text: this.rewriteText().trim(),
      screenshotUrl,
      forceReplace: this.forceReplace(),
    });
    this.statusMessage.set(
      res.promoted
        ? `🏆 Рекорд обновлён от имени ${this.activeActorName()}!`
        : res.reason || 'Записано в историю попыток.',
    );
    this.rewriteScreenshot.set(null);
    await this.loadDetail(e.id);
    this.mutated.emit();
  }

  async removeLike(likeId: string): Promise<void> {
    const e = this.detailEntry();
    if (!e) return;
    await this.api.removeLike(likeId);
    await this.loadDetail(e.id);
    this.mutated.emit();
  }

  async pinToBoard(): Promise<void> {
    const e = this.detailEntry();
    if (!e) return;
    await this.api.pinEntryToBoard(this.pinTargetBoardId(), {
      entryId: e.id,
      posX: 260,
      posY: 160,
      pinLabel: `📌 ${e.actorName}`,
    });
    this.statusMessage.set('📌 Карточка прикреплена на выбранный борд!');
    this.mutated.emit();
  }

  async deleteEntry(): Promise<void> {
    const e = this.detailEntry();
    if (!e) return;
    await this.api.deleteEntry(e.id);
    this.mutated.emit();
    this.close.emit();
  }

  private resetState(): void {
    this.detailEntry.set(null);
    this.revisions.set([]);
    this.likes.set([]);
    this.patrons.set([]);
    this.rewriteScreenshot.set(null);
    this.statusMessage.set(null);
  }
}
