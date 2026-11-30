import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { RecordBoard, RecordBoardPin, RecordEntry, RecordEntryKind } from '@lemon/records-sdk';
import {
  getCartoonLandscape,
  getCartoonVibe,
} from '../../core/utils/cartoon-canvas.utils';
import { RecordCartoonCardComponent } from '../cartoon-card/record-cartoon-card.component';

interface DragCardState {
  kind: 'entry' | 'pin';
  id: string;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
  moved: boolean;
}

@Component({
  selector: 'app-record-free-canvas',
  standalone: true,
  imports: [FormsModule, RecordCartoonCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './record-free-canvas.component.html',
  styleUrl: './record-free-canvas.component.css',
})
export class RecordFreeCanvasComponent {
  readonly board = input.required<RecordBoard>();
  readonly entries = input.required<RecordEntry[]>();
  readonly pins = input.required<RecordBoardPin[]>();
  readonly density = input<'compact' | 'normal'>('compact');
  readonly snapToGrid = input<boolean>(false);
  readonly activeActorName = input<string>('Аид');

  readonly createQuickEntry = output<{
    entryKind: RecordEntryKind;
    title: string;
    text: string;
    numericValue?: number | null;
    slotKey?: string;
    screenshotDataUrl?: string;
    posX: number;
    posY: number;
  }>();
  readonly moveEntry = output<{ entryId: string; posX: number; posY: number; zIndex?: number }>();
  readonly movePin = output<{ pinId: string; posX: number; posY: number; zIndex?: number }>();
  readonly inspectEntry = output<RecordEntry>();
  readonly likeEntry = output<RecordEntry>();
  readonly extendStreak = output<RecordEntry>();
  readonly toggleSnapGrid = output<void>();
  readonly boardDragStart = output<string>();
  readonly boardDragEnd = output<void>();

  readonly viewport = viewChild<ElementRef<HTMLElement>>('canvasViewport');

  readonly zoom = signal<number>(1);
  readonly panX = signal<number>(0);
  readonly panY = signal<number>(0);
  readonly selectedEntryId = signal<string | null>(null);

  // Inline click-anywhere draft bubble (Miro-style)
  readonly draftPos = signal<{ x: number; y: number } | null>(null);
  readonly draftKind = signal<RecordEntryKind>('LIKED_POST');
  readonly draftTitle = signal<string>('');
  readonly draftText = signal<string>('');
  readonly draftNumeric = signal<string>('');
  readonly draftScreenshot = signal<string | null>(null);

  private dragCard: DragCardState | null = null;
  private isPanning = false;
  private panStartX = 0;
  private panStartY = 0;
  private panOriginX = 0;
  private panOriginY = 0;
  private suppressNextCanvasClick = false;

  readonly currentVibe = computed(() => getCartoonVibe(this.board().vibeId));
  readonly currentLandscape = computed(() => getCartoonLandscape(this.board().landscapeId));
  readonly zoomPercent = computed(() => Math.round(this.zoom() * 100));
  readonly draftKinds: Array<{ value: RecordEntryKind; label: string }> = [
    { value: 'LIKED_POST', label: '✨ Пост' },
    { value: 'LIVING_RECORD', label: '🏆 Рекорд' },
    { value: 'STREAK', label: '🔥 Стрик' },
    { value: 'ZONE_LABEL', label: '🏷️ Зона' },
  ];

  zoomBy(delta: number): void {
    this.zoom.update((z) => Math.max(0.55, Math.min(1.4, Number((z + delta).toFixed(2)))));
  }

  resetViewport(): void {
    this.zoom.set(1);
    this.panX.set(0);
    this.panY.set(0);
  }

  focusPoint(posX: number, posY: number): void {
    const el = this.viewport()?.nativeElement;
    if (!el) return;
    const z = this.zoom();
    this.panX.set(Math.round(el.clientWidth / 2 - posX * z - 100));
    this.panY.set(Math.round(el.clientHeight / 2 - posY * z - 70));
  }

  onViewportWheel(event: WheelEvent): void {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      this.zoomBy(event.deltaY < 0 ? 0.08 : -0.08);
      return;
    }
    this.panX.update((x) => x - event.deltaX);
    this.panY.update((y) => y - event.deltaY);
  }

  onCanvasPointerDown(event: PointerEvent): void {
    const target = event.target as HTMLElement | null;
    if (event.button !== 0 || target?.closest('[data-canvas-interactive="true"]')) return;
    this.isPanning = true;
    this.panStartX = event.clientX;
    this.panStartY = event.clientY;
    this.panOriginX = this.panX();
    this.panOriginY = this.panY();
  }

  onCanvasClick(event: MouseEvent): void {
    if (this.suppressNextCanvasClick) {
      this.suppressNextCanvasClick = false;
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-canvas-interactive="true"]')) return;
    const pt = this.clientToCanvasCoords(event.clientX, event.clientY);
    this.draftPos.set(pt);
    this.draftTitle.set('');
    this.draftText.set('');
    this.draftNumeric.set('');
    this.draftScreenshot.set(null);
  }

  startCardDrag(kind: 'entry' | 'pin', item: { id: string; posX: number; posY: number }, event: PointerEvent): void {
    if (event.button !== 0) return;
    if (kind === 'entry') this.selectedEntryId.set(item.id);
    this.dragCard = {
      kind,
      id: item.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originX: item.posX,
      originY: item.posY,
      moved: false,
    };
  }

  @HostListener('document:pointermove', ['$event'])
  onDocumentPointerMove(event: PointerEvent): void {
    if (this.dragCard) {
      const z = this.zoom();
      const dx = (event.clientX - this.dragCard.startClientX) / z;
      const dy = (event.clientY - this.dragCard.startClientY) / z;
      if (!this.dragCard.moved && Math.hypot(dx, dy) > 4) {
        this.dragCard.moved = true;
        this.suppressNextCanvasClick = true;
      }
      if (this.dragCard.moved) {
        const nextX = this.applySnap(Math.max(16, this.dragCard.originX + dx));
        const nextY = this.applySnap(Math.max(16, this.dragCard.originY + dy));
        if (this.dragCard.kind === 'entry') {
          this.moveEntry.emit({ entryId: this.dragCard.id, posX: nextX, posY: nextY });
        } else {
          this.movePin.emit({ pinId: this.dragCard.id, posX: nextX, posY: nextY });
        }
      }
      return;
    }

    if (this.isPanning) {
      const dx = event.clientX - this.panStartX;
      const dy = event.clientY - this.panStartY;
      if (Math.hypot(dx, dy) > 5) this.suppressNextCanvasClick = true;
      this.panX.set(this.panOriginX + dx);
      this.panY.set(this.panOriginY + dy);
    }
  }

  @HostListener('document:pointerup')
  onDocumentPointerUp(): void {
    this.dragCard = null;
    this.isPanning = false;
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const selectedId = this.selectedEntryId();
    if (!selectedId || this.draftPos()) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const step = event.shiftKey ? 24 : 6;
    const entry = this.entries().find((e) => e.id === selectedId);
    if (!entry) return;

    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -step;
    else if (event.key === 'ArrowRight') dx = step;
    else if (event.key === 'ArrowUp') dy = -step;
    else if (event.key === 'ArrowDown') dy = step;
    else return;

    event.preventDefault();
    this.moveEntry.emit({
      entryId: entry.id,
      posX: Math.max(16, entry.posX + dx),
      posY: Math.max(16, entry.posY + dy),
    });
  }

  onDraftPaste(event: ClipboardEvent): void {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (!file) continue;
        const reader = new FileReader();
        reader.onload = () => this.draftScreenshot.set(String(reader.result || ''));
        reader.readAsDataURL(file);
        event.preventDefault();
        break;
      }
    }
  }

  saveDraft(): void {
    const pos = this.draftPos();
    const title = this.draftTitle().trim();
    if (!pos || !title) return;
    const rawNum = this.draftNumeric().trim();
    const numericValue = rawNum !== '' && Number.isFinite(Number(rawNum)) ? Number(rawNum) : null;
    this.createQuickEntry.emit({
      entryKind: this.draftKind(),
      title,
      text: this.draftText().trim(),
      numericValue,
      slotKey: this.draftKind() === 'LIVING_RECORD' ? title.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '-') : undefined,
      screenshotDataUrl: this.draftScreenshot() || undefined,
      posX: pos.x,
      posY: pos.y,
    });
    this.draftPos.set(null);
  }

  private clientToCanvasCoords(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.viewport()?.nativeElement.getBoundingClientRect();
    if (!rect) return { x: 200, y: 140 };
    const z = this.zoom();
    const x = Math.max(20, Math.round((clientX - rect.left - this.panX()) / z - 90));
    const y = Math.max(20, Math.round((clientY - rect.top - this.panY()) / z - 36));
    return { x: this.applySnap(x), y: this.applySnap(y) };
  }

  private applySnap(val: number): number {
    return this.snapToGrid() ? Math.round(val / 20) * 20 : Math.round(val);
  }
}
