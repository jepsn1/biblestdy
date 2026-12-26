import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Annotation } from '@biblestdy/shared';
import { SessionGuard, type AuthedRequest } from '../auth/session.guard';
import { CreateAnnotationDto, UpdateAnnotationDto } from './annotation.dto';
import { AnnotationsService } from './annotations.service';

@Controller('annotations')
@UseGuards(SessionGuard)
export class AnnotationsController {
  constructor(private readonly annotations: AnnotationsService) {}

  /** No query params: ALL the user's annotations (palette search). With
   * translation+book+chapter: that chapter's annotations; `everywhere=1`
   * adds the margin notes written in other translations (asked for only by an
   * app that keeps them off the words: theirs are other words). */
  @Get()
  async list(
    @Req() req: AuthedRequest,
    @Query('translation') translationId?: string,
    @Query('book') book?: string,
    @Query('chapter') chapter?: string,
    @Query('everywhere') everywhere?: string,
  ): Promise<Annotation[]> {
    if (!translationId && !book && !chapter) {
      return this.annotations.listAll(req.user.id);
    }
    const chapterNum = Number(chapter);
    if (!translationId || !book || !Number.isInteger(chapterNum)) {
      throw new BadRequestException(
        'translation, book and chapter are required',
      );
    }
    const at = [req.user.id, translationId, book, chapterNum] as const;
    const own = this.annotations.listForChapter(...at);
    if (everywhere !== '1') return own;
    return [...(await own), ...(await this.annotations.listElsewhere(...at))];
  }

  @Post()
  create(
    @Req() req: AuthedRequest,
    @Body() dto: CreateAnnotationDto,
  ): Promise<Annotation> {
    return this.annotations.create(req.user.id, dto);
  }

  @Patch(':id')
  async update(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateAnnotationDto,
  ): Promise<Annotation> {
    if (
      dto.text === undefined &&
      dto.quote === undefined &&
      dto.offsetX === undefined &&
      dto.offsetY === undefined &&
      dto.width === undefined &&
      dto.mark === undefined
    ) {
      throw new BadRequestException('nothing to update');
    }
    const updated = await this.annotations.update(req.user.id, id, dto);
    if (!updated) throw new NotFoundException();
    return updated;
  }

  /** Undo a delete (#64): the row comes back as it was. */
  @Post(':id/restore')
  async restore(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
  ): Promise<Annotation> {
    const restored = await this.annotations.restore(req.user.id, id);
    if (!restored) throw new NotFoundException();
    return restored;
  }

  @Delete(':id')
  async remove(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
  ): Promise<{ ok: true }> {
    const removed = await this.annotations.remove(req.user.id, id);
    if (!removed) throw new NotFoundException();
    return { ok: true };
  }
}
