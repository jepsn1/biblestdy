import type { BookLocale } from '@biblestdy/shared';
import { IsIn, Matches } from 'class-validator';

export class PushDeviceDto {
  /** It goes into Apple's address: hex and nothing else. */
  @Matches(/^[0-9a-fA-F]{1,200}$/)
  token!: string;

  @IsIn(['da', 'en'])
  locale!: BookLocale;
}
