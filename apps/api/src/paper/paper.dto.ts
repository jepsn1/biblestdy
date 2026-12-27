import type {
  BookLocale,
  NewScanRequest,
  NoteAbout,
  PaperTarget,
  PhoneScanState,
} from '@biblestdy/shared';
import { Type } from 'class-transformer';
import {
  Equals,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsNoteAbout } from '../notes/about';

export class ConsentDto {
  /** The wording the person saw, as the app that showed it knows it. */
  @IsInt()
  version!: number;
}

export class NewReadingDto {
  @IsUUID()
  id!: string;

  @IsIn(['new', 'insert'])
  target!: PaperTarget;

  @ValidateIf((o: NewReadingDto) => o.target === 'insert')
  @IsUUID()
  noteId?: string;

  @IsOptional()
  @IsNoteAbout()
  place?: NoteAbout;

  @IsString()
  @MaxLength(100)
  translationId!: string;

  @IsIn(['da', 'en'])
  locale!: BookLocale;

  /** For the request with this id, whose note, translation and locale win. */
  @IsOptional()
  @Equals(true)
  asked?: true;
}

export class NewRequestDto implements NewScanRequest {
  @IsUUID()
  id!: string;

  @IsUUID()
  noteId!: string;

  @IsString()
  @MaxLength(100)
  translationId!: string;

  @IsIn(['da', 'en'])
  locale!: BookLocale;
}

export class PhoneStateDto {
  @IsIn(['open', 'camera', 'closed'])
  state!: PhoneScanState;
}

/** The text fields beside the `photo` file. */
export class PageDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  position!: number;

  /** Which sample to answer with; only the fake reader takes it. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  fixture?: string;
}

export class CheckDto {
  @Equals(true)
  done!: true;
}
