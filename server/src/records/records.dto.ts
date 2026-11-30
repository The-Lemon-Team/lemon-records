import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import type {
  RecordBoardMode,
  RecordEntryKind,
  RecordOverwriteRule,
  RecordPinStyle,
  RecordRankingMode,
  RecordSortDirection,
  RecordValueFormat,
} from '@lemon/records-sdk';

export class CreateBoardDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  slug?: string;

  @ApiProperty({ example: 'Overwatch Records' })
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ default: '🏆' })
  @IsString()
  @IsOptional()
  icon?: string;

  @ApiPropertyOptional({ default: 'amber' })
  @IsString()
  @IsOptional()
  colorTheme?: string;

  @ApiPropertyOptional({ default: 'CHRONO_DAYFLOW' })
  @IsString()
  @IsOptional()
  vibeId?: string;

  @ApiPropertyOptional({ default: 'URBAN_MINIMAL' })
  @IsString()
  @IsOptional()
  landscapeId?: string;

  @ApiPropertyOptional({ enum: ['FREE_CANVAS', 'PODIUM_WALL', 'STREAK_BOARD'], default: 'FREE_CANVAS' })
  @IsIn(['FREE_CANVAS', 'PODIUM_WALL', 'STREAK_BOARD'])
  @IsOptional()
  boardMode?: RecordBoardMode;

  @ApiPropertyOptional({ enum: ['METRIC_SNAPSHOT', 'METRIC_STREAK', 'CHARACTER_LIKES', 'HYBRID'], default: 'HYBRID' })
  @IsIn(['METRIC_SNAPSHOT', 'METRIC_STREAK', 'CHARACTER_LIKES', 'HYBRID'])
  @IsOptional()
  rankingMode?: RecordRankingMode;

  @ApiPropertyOptional({ enum: ['INTEGER', 'DECIMAL', 'DURATION_MINUTES', 'STREAK_DAYS', 'NONE'], default: 'INTEGER' })
  @IsIn(['INTEGER', 'DECIMAL', 'DURATION_MINUTES', 'STREAK_DAYS', 'NONE'])
  @IsOptional()
  valueFormat?: RecordValueFormat;

  @ApiPropertyOptional({ default: '' })
  @IsString()
  @IsOptional()
  unitLabel?: string;

  @ApiPropertyOptional({ enum: ['DESC', 'ASC'], default: 'DESC' })
  @IsIn(['DESC', 'ASC'])
  @IsOptional()
  sortDirection?: RecordSortDirection;

  @ApiPropertyOptional({ enum: ['STRICT_IMPROVE', 'ALWAYS_REPLACE', 'MANUAL_PIN'], default: 'STRICT_IMPROVE' })
  @IsIn(['STRICT_IMPROVE', 'ALWAYS_REPLACE', 'MANUAL_PIN'])
  @IsOptional()
  overwriteRule?: RecordOverwriteRule;

  @ApiPropertyOptional({ enum: ['PUBLIC', 'PRIVATE'], default: 'PRIVATE' })
  @IsIn(['PUBLIC', 'PRIVATE'])
  @IsOptional()
  privacy?: 'PUBLIC' | 'PRIVATE';
}

export class UpdateBoardDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  icon?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  vibeId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  landscapeId?: string;

  @ApiPropertyOptional({ enum: ['FREE_CANVAS', 'PODIUM_WALL', 'STREAK_BOARD'] })
  @IsIn(['FREE_CANVAS', 'PODIUM_WALL', 'STREAK_BOARD'])
  @IsOptional()
  boardMode?: RecordBoardMode;

  @ApiPropertyOptional({ enum: ['METRIC_SNAPSHOT', 'METRIC_STREAK', 'CHARACTER_LIKES', 'HYBRID'] })
  @IsIn(['METRIC_SNAPSHOT', 'METRIC_STREAK', 'CHARACTER_LIKES', 'HYBRID'])
  @IsOptional()
  rankingMode?: RecordRankingMode;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  unitLabel?: string;

  @ApiPropertyOptional({ enum: ['DESC', 'ASC'] })
  @IsIn(['DESC', 'ASC'])
  @IsOptional()
  sortDirection?: RecordSortDirection;

  @ApiPropertyOptional({ enum: ['STRICT_IMPROVE', 'ALWAYS_REPLACE', 'MANUAL_PIN'] })
  @IsIn(['STRICT_IMPROVE', 'ALWAYS_REPLACE', 'MANUAL_PIN'])
  @IsOptional()
  overwriteRule?: RecordOverwriteRule;
}

export class CreateEntryDto {
  @ApiProperty({ example: 'board-overwatch' })
  @IsString()
  boardId!: string;

  @ApiPropertyOptional({ enum: ['LIVING_RECORD', 'LIKED_POST', 'STREAK', 'ATTACHED_NOTE', 'ZONE_LABEL'], default: 'LIKED_POST' })
  @IsIn(['LIVING_RECORD', 'LIKED_POST', 'STREAK', 'ATTACHED_NOTE', 'ZONE_LABEL'])
  @IsOptional()
  entryKind?: RecordEntryKind;

  @ApiPropertyOptional({ example: 'overwatch-max-frags' })
  @IsString()
  @IsOptional()
  slotKey?: string;

  @ApiPropertyOptional({ enum: ['STRICT_IMPROVE', 'ALWAYS_REPLACE', 'MANUAL_PIN'] })
  @IsIn(['STRICT_IMPROVE', 'ALWAYS_REPLACE', 'MANUAL_PIN'])
  @IsOptional()
  overwriteRule?: RecordOverwriteRule;

  @ApiProperty({ example: 'actor-hades' })
  @IsString()
  actorId!: string;

  @ApiProperty({ example: 'Overwatch — Max Frags' })
  @IsString()
  title!: string;

  @ApiPropertyOptional({ default: '' })
  @IsString()
  @IsOptional()
  text?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  numericValue?: number | null;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  unitLabel?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  screenshotUrl?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  metadata?: Record<string, any>;

  @ApiPropertyOptional({ default: 240 })
  @IsNumber()
  @Min(0)
  @Max(5000)
  @IsOptional()
  posX?: number;

  @ApiPropertyOptional({ default: 160 })
  @IsNumber()
  @Min(0)
  @Max(5000)
  @IsOptional()
  posY?: number;

  @ApiPropertyOptional({ enum: ['PUSHPIN', 'FLOATING_CLOUD', 'TROPHY_HALO'], default: 'PUSHPIN' })
  @IsIn(['PUSHPIN', 'FLOATING_CLOUD', 'TROPHY_HALO'])
  @IsOptional()
  pinStyle?: RecordPinStyle;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  speechText?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  syncToSeasons?: boolean;
}

export class RewriteLivingRecordDto {
  @ApiProperty({ example: 'actor-vector' })
  @IsString()
  actorId!: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  text?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  numericValue?: number | null;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  screenshotUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  metadata?: Record<string, any>;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @ApiPropertyOptional({ description: 'Force replace even under STRICT_IMPROVE' })
  @IsBoolean()
  @IsOptional()
  forceReplace?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  speechText?: string;
}

export class MoveEntryPositionDto {
  @ApiProperty({ example: 480 })
  @IsNumber()
  @Min(0)
  @Max(5000)
  posX!: number;

  @ApiProperty({ example: 220 })
  @IsNumber()
  @Min(0)
  @Max(5000)
  posY!: number;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  zIndex?: number;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0.6)
  @Max(1.6)
  @IsOptional()
  cardScale?: number;

  @ApiPropertyOptional({ description: 'Optional target board ID or slug when moving across boards' })
  @IsString()
  @IsOptional()
  boardId?: string;
}

export class AddRecordLikeDto {
  @ApiProperty({ example: 'actor-hades' })
  @IsString()
  actorId!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsNumber()
  @Min(1)
  @Max(50)
  @IsOptional()
  weight?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  note?: string;
}

export class ExtendStreakDto {
  @ApiProperty({ example: 'actor-hades' })
  @IsString()
  actorId!: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  screenshotUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  note?: string;
}

export class AttachSeasonsNoteDto {
  @ApiProperty()
  @IsString()
  seasonsNoteId!: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  text?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  actorId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  screenshotUrl?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @ApiPropertyOptional({ default: 320 })
  @IsNumber()
  @Min(0)
  @Max(5000)
  @IsOptional()
  posX?: number;

  @ApiPropertyOptional({ default: 220 })
  @IsNumber()
  @Min(0)
  @Max(5000)
  @IsOptional()
  posY?: number;
}

export class PinEntryToBoardDto {
  @ApiProperty()
  @IsString()
  entryId!: string;

  @ApiPropertyOptional({ default: 280 })
  @IsNumber()
  @Min(0)
  @Max(5000)
  @IsOptional()
  posX?: number;

  @ApiPropertyOptional({ default: 220 })
  @IsNumber()
  @Min(0)
  @Max(5000)
  @IsOptional()
  posY?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  pinLabel?: string;
}

export class SpeakEventDto {
  @ApiProperty()
  @IsString()
  boardId!: string;

  @ApiProperty()
  @IsString()
  actorId!: string;

  @ApiProperty()
  @IsString()
  speechText!: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  entryId?: string;
}

export class Base64UploadDto {
  @ApiProperty({ example: 'screenshot.png' })
  @IsString()
  filename!: string;

  @ApiPropertyOptional({ example: 'image/png' })
  @IsString()
  @IsOptional()
  mimeType?: string;

  @ApiProperty({ description: 'Base64 string or data:image/... URL' })
  @IsString()
  dataBase64!: string;
}
