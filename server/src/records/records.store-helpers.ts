import {
  ActorStanding,
  LikePatronSummary,
  RecordBoard,
  RecordCrownEvent,
  RecordEntry,
  RecordLike,
  RecordLikesWindow,
  RecordOverwriteRule,
  RecordSortDirection,
  RecordsProjectionState,
} from '@lemon/records-sdk';

export function slugifyBoard(input: string): string {
  const cyrMap: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
    з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts',
    ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu',
    я: 'ya',
  };
  const latin = input
    .toLowerCase()
    .split('')
    .map((c) => cyrMap[c] ?? c)
    .join('');
  return (
    latin
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '') || `board-${Date.now()}`
  );
}

export function resolveWindowCutoff(window: RecordLikesWindow): number | null {
  const now = Date.now();
  if (window === '24h') return now - 86_400_000;
  if (window === '7d') return now - 7 * 86_400_000;
  if (window === '30d') return now - 30 * 86_400_000;
  return null;
}

export function computePatronsForLikes(likes: RecordLike[]): LikePatronSummary[] {
  const map = new Map<string, LikePatronSummary>();
  for (const like of likes) {
    const existing = map.get(like.actorId);
    const w = Number(like.weight || 1);
    if (existing) {
      existing.count += w;
    } else {
      map.set(like.actorId, {
        actorId: like.actorId,
        actorName: like.actorName,
        actorAvatar: like.actorAvatar,
        actorAccent: like.actorAccent,
        count: w,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

export function isStrictlyBetterValue(
  nextVal: number | null | undefined,
  prevVal: number | null | undefined,
  direction: RecordSortDirection,
): boolean {
  if (nextVal === null || nextVal === undefined || !Number.isFinite(nextVal)) return false;
  if (prevVal === null || prevVal === undefined || !Number.isFinite(prevVal)) return true;
  return direction === 'ASC' ? nextVal < prevVal : nextVal > prevVal;
}

export function shouldPromoteLivingRewrite(
  rule: RecordOverwriteRule,
  nextVal: number | null | undefined,
  prevVal: number | null | undefined,
  direction: RecordSortDirection,
  forceReplace?: boolean,
): boolean {
  if (forceReplace || rule === 'ALWAYS_REPLACE') return true;
  if (rule === 'MANUAL_PIN') return false;
  return isStrictlyBetterValue(nextVal, prevVal, direction);
}

export function rankBoardEntries(
  board: RecordBoard,
  entries: RecordEntry[],
  likes: RecordLike[],
  window: RecordLikesWindow = 'all',
): RecordEntry[] {
  const cutoff = resolveWindowCutoff(window);
  const likesByEntry = new Map<string, RecordLike[]>();
  const windowLikesByEntry = new Map<string, number>();

  for (const like of likes) {
    const arr = likesByEntry.get(like.entryId) || [];
    arr.push(like);
    likesByEntry.set(like.entryId, arr);

    const ts = new Date(like.createdAt).getTime();
    if (cutoff === null || ts >= cutoff) {
      windowLikesByEntry.set(
        like.entryId,
        (windowLikesByEntry.get(like.entryId) || 0) + Number(like.weight || 1),
      );
    }
  }

  const enriched = entries.map((entry) => {
    const entryLikes = likesByEntry.get(entry.id) || [];
    const totalWeight = entryLikes.reduce((s, l) => s + Number(l.weight || 1), 0);
    const windowWeight = windowLikesByEntry.get(entry.id) ?? 0;
    const patrons = computePatronsForLikes(entryLikes);
    return {
      ...entry,
      likesCount: totalWeight,
      windowLikesCount: windowWeight,
      patrons,
    };
  });

  const rankable = enriched.filter((e) => e.entryKind !== 'ZONE_LABEL');
  const dir = board.sortDirection === 'ASC' ? 1 : -1;

  rankable.sort((a, b) => {
    if (board.rankingMode === 'CHARACTER_LIKES') {
      const diff = (b.windowLikesCount ?? 0) - (a.windowLikesCount ?? 0);
      if (diff !== 0) return diff;
    } else if (board.rankingMode === 'METRIC_SNAPSHOT' || board.rankingMode === 'METRIC_STREAK') {
      const av = a.numericValue;
      const bv = b.numericValue;
      if (av !== null && av !== undefined && bv !== null && bv !== undefined && av !== bv) {
        return (av - bv) * dir;
      }
      if ((av !== null && av !== undefined) !== (bv !== null && bv !== undefined)) {
        return av !== null && av !== undefined ? -1 : 1;
      }
      const likeDiff = (b.windowLikesCount ?? 0) - (a.windowLikesCount ?? 0);
      if (likeDiff !== 0) return likeDiff;
    } else {
      // HYBRID: compare numericValue only when units match; otherwise compare by likes
      const sameUnit = (a.unitLabel || board.unitLabel || '') === (b.unitLabel || board.unitLabel || '');
      if (
        sameUnit &&
        a.numericValue !== null &&
        a.numericValue !== undefined &&
        b.numericValue !== null &&
        b.numericValue !== undefined &&
        a.numericValue !== b.numericValue
      ) {
        return (a.numericValue - b.numericValue) * dir;
      }
      const likeDiff = (b.windowLikesCount ?? 0) - (a.windowLikesCount ?? 0);
      if (likeDiff !== 0) return likeDiff;
      const aHasNum = a.numericValue !== null && a.numericValue !== undefined ? 1 : 0;
      const bHasNum = b.numericValue !== null && b.numericValue !== undefined ? 1 : 0;
      if (bHasNum !== aHasNum) return bHasNum - aHasNum;
    }

    return new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime();
  });

  const rankMap = new Map<string, number>();
  rankable.forEach((entry, idx) => rankMap.set(entry.id, idx + 1));

  return enriched.map((entry) => ({
    ...entry,
    rank: rankMap.get(entry.id) ?? null,
  }));
}

export function buildActorStandings(
  boards: RecordBoard[],
  entries: RecordEntry[],
  likes: RecordLike[],
): ActorStanding[] {
  const map = new Map<string, ActorStanding>();
  const ensure = (actorId: string, name?: string, avatar?: string, accent?: string): ActorStanding => {
    const existing = map.get(actorId);
    if (existing) return existing;
    const created: ActorStanding = {
      actorId,
      actorName: name || actorId,
      actorAvatar: avatar || 'sparkles',
      actorAccent: accent || 'amber',
      crownsCount: 0,
      recordsCount: 0,
      likesReceived: 0,
      likesGiven: 0,
    };
    map.set(actorId, created);
    return created;
  };

  for (const board of boards) {
    const boardEntries = entries.filter((e) => e.boardId === board.id && e.entryKind !== 'ZONE_LABEL');
    const ranked = rankBoardEntries(board, boardEntries, likes, 'all').sort(
      (a, b) => (a.rank ?? 9999) - (b.rank ?? 9999),
    );
    if (ranked[0] && ranked[0].rank === 1) {
      const champ = ranked[0];
      ensure(champ.actorId, champ.actorName, champ.actorAvatar, champ.actorAccent).crownsCount += 1;
    }
  }

  for (const entry of entries) {
    if (entry.entryKind === 'ZONE_LABEL') continue;
    const row = ensure(entry.actorId, entry.actorName, entry.actorAvatar, entry.actorAccent);
    row.recordsCount += 1;
  }

  const entryById = new Map(entries.map((e) => [e.id, e]));
  for (const like of likes) {
    const w = Number(like.weight || 1);
    ensure(like.actorId, like.actorName, like.actorAvatar, like.actorAccent).likesGiven += w;
    const target = entryById.get(like.entryId);
    if (target) {
      ensure(target.actorId, target.actorName, target.actorAvatar, target.actorAccent).likesReceived += w;
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => b.crownsCount - a.crownsCount || b.likesReceived - a.likesReceived || b.recordsCount - a.recordsCount,
  );
}

export function buildProjectionSnapshot(
  boards: RecordBoard[],
  entries: RecordEntry[],
  likes: RecordLike[],
): RecordsProjectionState {
  const boardLeaders = boards.map((board) => {
    const boardEntries = entries.filter((e) => e.boardId === board.id && e.entryKind !== 'ZONE_LABEL');
    const ranked = rankBoardEntries(board, boardEntries, likes, 'all').sort(
      (a, b) => (a.rank ?? 9999) - (b.rank ?? 9999),
    );
    const leader = ranked[0] || null;
    return {
      boardId: board.id,
      boardSlug: board.slug,
      boardTitle: board.title,
      topEntryId: leader?.id ?? null,
      topTitle: leader?.title ?? null,
      actorId: leader?.actorId ?? null,
      actorName: leader?.actorName ?? null,
      numericValue: leader?.numericValue ?? null,
      unitLabel: leader?.unitLabel ?? board.unitLabel ?? null,
      likesCount: leader?.likesCount ?? 0,
    };
  });

  const totalLikes = likes.reduce((s, l) => s + Number(l.weight || 1), 0);

  return {
    updatedAt: new Date().toISOString(),
    totalBoards: boards.length,
    totalEntries: entries.filter((e) => e.entryKind !== 'ZONE_LABEL').length,
    totalLikes,
    boardLeaders,
    actorStandings: buildActorStandings(boards, entries, likes),
  };
}
