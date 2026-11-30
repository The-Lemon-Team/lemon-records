export type RecordBoardMode = 'FREE_CANVAS' | 'PODIUM_WALL' | 'STREAK_BOARD';
export type RecordRankingMode = 'METRIC_SNAPSHOT' | 'METRIC_STREAK' | 'CHARACTER_LIKES' | 'HYBRID';
export type RecordValueFormat = 'INTEGER' | 'DECIMAL' | 'DURATION_MINUTES' | 'STREAK_DAYS' | 'NONE';
export type RecordSortDirection = 'DESC' | 'ASC';
export type RecordEntryKind = 'LIVING_RECORD' | 'LIKED_POST' | 'STREAK' | 'ATTACHED_NOTE' | 'ZONE_LABEL';
export type RecordOverwriteRule = 'STRICT_IMPROVE' | 'ALWAYS_REPLACE' | 'MANUAL_PIN';
export type RecordPinStyle = 'PUSHPIN' | 'FLOATING_CLOUD' | 'TROPHY_HALO';
export type RecordLikesWindow = 'all' | '24h' | '7d' | '30d';

export interface StreakDayEntry {
  dayNumber: number;
  screenshotUrl?: string | null;
  loggedAt: string;
  note?: string;
}

export interface LikePatronSummary {
  actorId: string;
  actorName?: string;
  actorAvatar?: string;
  actorAccent?: string;
  count: number;
}

export interface RecordHeroProfile {
  id: string;
  name: string;
  title?: string;
  avatarIcon: string;
  accentColor: string;
  category?: string;
}

export interface RecordBoard {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  icon: string;
  colorTheme: string;
  vibeId: string;
  landscapeId: string;
  boardMode: RecordBoardMode;
  rankingMode: RecordRankingMode;
  valueFormat: RecordValueFormat;
  unitLabel: string;
  sortDirection: RecordSortDirection;
  overwriteRule: RecordOverwriteRule;
  canvasWidth: number;
  canvasHeight: number;
  isMain: boolean;
  privacy: 'PUBLIC' | 'PRIVATE';
  flowId?: string | null;
  seasonsStreamSlug: string;
  seasonsFeedSlug: string;
  sortOrder: number;
  entriesCount?: number;
  topLeaderSummary?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecordRevision {
  id: string;
  entryId: string;
  version: number;
  actorId: string;
  actorName: string;
  actorAvatar: string;
  actorAccent: string;
  title: string;
  text: string;
  numericValue?: number | null;
  deltaValue?: number | null;
  screenshotUrl?: string | null;
  metadata: Record<string, any>;
  recordedAt: string;
  supersededAt: string;
}

export interface RecordLike {
  id: string;
  entryId: string;
  actorId: string;
  actorName?: string;
  actorAvatar?: string;
  actorAccent?: string;
  weight: number;
  note?: string | null;
  createdAt: string;
}

export interface RecordEntry {
  id: string;
  boardId: string;
  entryKind: RecordEntryKind;
  slotKey?: string | null;
  overwriteRule?: RecordOverwriteRule | null;
  actorId: string;
  actorName: string;
  actorAvatar: string;
  actorAccent: string;
  title: string;
  text: string;
  numericValue?: number | null;
  unitLabel?: string | null;
  screenshotUrl?: string | null;
  mediaAttachments: Array<Record<string, any>>;
  tags: string[];
  metadata: Record<string, any>;
  posX: number;
  posY: number;
  zIndex: number;
  cardScale: number;
  pinStyle: RecordPinStyle;
  isStreakActive: boolean;
  streakEntries: StreakDayEntry[];
  likesCount: number;
  windowLikesCount?: number;
  patrons?: LikePatronSummary[];
  revisionCount: number;
  rank?: number | null;
  seasonsNoteId?: string | null;
  seasonsExternalId?: string | null;
  seasonsSyncedAt?: string | null;
  recordedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecordBoardPin {
  id: string;
  boardId: string;
  entryId?: string | null;
  seasonsNoteId?: string | null;
  posX: number;
  posY: number;
  zIndex: number;
  pinLabel?: string | null;
  createdAt: string;
  resolvedEntry?: RecordEntry | null;
}

export interface RecordCrownEvent {
  id: string;
  boardId: string;
  entryId?: string | null;
  eventType: 'RECORD_REWRITTEN' | 'CROWN_STOLEN' | 'STREAK_EXTENDED' | 'NOTE_ATTACHED' | 'CHARACTER_SPEECH';
  actorId: string;
  actorName: string;
  actorAvatar: string;
  previousActorId?: string | null;
  previousActorName?: string | null;
  deltaValue?: number | null;
  speechText?: string | null;
  createdAt: string;
}

export interface ActorStanding {
  actorId: string;
  actorName: string;
  actorAvatar: string;
  actorAccent: string;
  crownsCount: number;
  recordsCount: number;
  likesReceived: number;
  likesGiven: number;
}

export interface RecordsBoardView {
  board: RecordBoard;
  window: RecordLikesWindow;
  podium: RecordEntry[];
  entries: RecordEntry[];
  pins: RecordBoardPin[];
  events: RecordCrownEvent[];
}

export interface RecordsProjectionState {
  updatedAt: string;
  totalBoards: number;
  totalEntries: number;
  totalLikes: number;
  boardLeaders: Array<{
    boardId: string;
    boardSlug: string;
    boardTitle: string;
    topEntryId?: string | null;
    topTitle?: string | null;
    actorId?: string | null;
    actorName?: string | null;
    numericValue?: number | null;
    unitLabel?: string | null;
    likesCount: number;
  }>;
  actorStandings: ActorStanding[];
}

export interface RecordsStreamEvent {
  eventId: string;
  domain: 'board' | 'entry' | 'like' | 'pin' | 'crown' | 'projection';
  event: string;
  boardId?: string | null;
  entryId?: string | null;
  actorId?: string | null;
  payload: Record<string, unknown>;
  timestamp: string;
}
