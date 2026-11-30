import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  ActorStanding,
  RecordBoard,
  RecordBoardPin,
  RecordCrownEvent,
  RecordEntry,
  RecordHeroProfile,
  RecordLike,
  RecordLikesWindow,
  RecordRevision,
  RecordsBoardView,
  RecordsProjectionState,
} from '@lemon/records-sdk';

@Injectable({ providedIn: 'root' })
export class RecordsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/records';

  listHeroes(): Promise<RecordHeroProfile[]> {
    return firstValueFrom(this.http.get<RecordHeroProfile[]>(`${this.base}/heroes`));
  }

  listBoards(): Promise<RecordBoard[]> {
    return firstValueFrom(this.http.get<RecordBoard[]>(`${this.base}/boards`));
  }

  createBoard(payload: Partial<RecordBoard> & { title: string }): Promise<RecordBoard> {
    return firstValueFrom(this.http.post<RecordBoard>(`${this.base}/boards`, payload));
  }

  updateBoard(boardIdOrSlug: string, payload: Partial<RecordBoard>): Promise<RecordBoard> {
    return firstValueFrom(
      this.http.patch<RecordBoard>(`${this.base}/boards/${encodeURIComponent(boardIdOrSlug)}`, payload),
    );
  }

  getBoardView(boardIdOrSlug: string, window: RecordLikesWindow = 'all'): Promise<RecordsBoardView> {
    return firstValueFrom(
      this.http.get<RecordsBoardView>(
        `${this.base}/boards/${encodeURIComponent(boardIdOrSlug)}/board?window=${encodeURIComponent(window)}`,
      ),
    );
  }

  createEntry(payload: Record<string, any>): Promise<{ promoted: boolean; entry: RecordEntry }> {
    return firstValueFrom(this.http.post<{ promoted: boolean; entry: RecordEntry }>(`${this.base}/entries`, payload));
  }

  getEntryDetail(entryId: string): Promise<{
    entry: RecordEntry;
    revisions: RecordRevision[];
    likes: RecordLike[];
    patrons: any[];
  }> {
    return firstValueFrom(this.http.get<any>(`${this.base}/entries/${encodeURIComponent(entryId)}`));
  }

  rewriteLivingRecord(entryId: string, payload: Record<string, any>): Promise<{
    promoted: boolean;
    reason?: string;
    entry: RecordEntry;
    revision: RecordRevision;
  }> {
    return firstValueFrom(
      this.http.patch<any>(`${this.base}/entries/${encodeURIComponent(entryId)}/rewrite`, payload),
    );
  }

  moveEntryPosition(
    entryId: string,
    payload: { posX: number; posY: number; zIndex?: number; boardId?: string },
  ): Promise<RecordEntry> {
    return firstValueFrom(
      this.http.patch<RecordEntry>(`${this.base}/entries/${encodeURIComponent(entryId)}/position`, payload),
    );
  }

  extendStreak(
    entryId: string,
    payload: { actorId: string; screenshotUrl?: string; note?: string },
  ): Promise<{ entry: RecordEntry; crownEvent: RecordCrownEvent }> {
    return firstValueFrom(
      this.http.patch<any>(`${this.base}/entries/${encodeURIComponent(entryId)}/extend-streak`, payload),
    );
  }

  deleteEntry(entryId: string): Promise<{ deleted: true; id: string }> {
    return firstValueFrom(this.http.delete<any>(`${this.base}/entries/${encodeURIComponent(entryId)}`));
  }

  addLike(
    entryId: string,
    payload: { actorId: string; weight?: number; note?: string },
  ): Promise<{ like: RecordLike; entry: RecordEntry; crownChanged: boolean }> {
    return firstValueFrom(
      this.http.post<any>(`${this.base}/entries/${encodeURIComponent(entryId)}/likes`, payload),
    );
  }

  removeLike(likeId: string): Promise<{ deleted: true; likeId: string }> {
    return firstValueFrom(this.http.delete<any>(`${this.base}/likes/${encodeURIComponent(likeId)}`));
  }

  pinEntryToBoard(
    boardIdOrSlug: string,
    payload: { entryId: string; posX: number; posY: number; pinLabel?: string },
  ): Promise<RecordBoardPin> {
    return firstValueFrom(
      this.http.post<RecordBoardPin>(`${this.base}/boards/${encodeURIComponent(boardIdOrSlug)}/pins`, payload),
    );
  }

  movePinPosition(pinId: string, payload: { posX: number; posY: number; zIndex?: number }): Promise<RecordBoardPin> {
    return firstValueFrom(
      this.http.patch<RecordBoardPin>(`${this.base}/pins/${encodeURIComponent(pinId)}/position`, payload),
    );
  }

  removePin(pinId: string): Promise<{ deleted: true; id: string }> {
    return firstValueFrom(this.http.delete<any>(`${this.base}/pins/${encodeURIComponent(pinId)}`));
  }

  searchSeasonsNotes(search = ''): Promise<{ available: boolean; items: any[]; error?: string }> {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return firstValueFrom(this.http.get<any>(`${this.base}/seasons/notes${qs}`));
  }

  attachSeasonsNote(
    boardIdOrSlug: string,
    payload: { seasonsNoteId: string; title?: string; text?: string; actorId?: string; posX: number; posY: number },
  ): Promise<{ entry: RecordEntry }> {
    return firstValueFrom(
      this.http.post<any>(`${this.base}/boards/${encodeURIComponent(boardIdOrSlug)}/attach-seasons-note`, payload),
    );
  }

  uploadBase64Image(filename: string, dataBase64: string): Promise<{ screenshotUrl: string }> {
    return firstValueFrom(
      this.http.post<{ screenshotUrl: string }>(`${this.base}/upload-base64`, { filename, dataBase64 }),
    );
  }

  getActorStandings(): Promise<ActorStanding[]> {
    return firstValueFrom(this.http.get<ActorStanding[]>(`${this.base}/actors/standings`));
  }

  getProjection(): Promise<RecordsProjectionState> {
    return firstValueFrom(this.http.get<RecordsProjectionState>(`${this.base}/projection`));
  }
}
