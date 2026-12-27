import {
  Body,
  Catch,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Param,
  ParseUUIDPipe,
  Patch,
  PayloadTooLargeException,
  Post,
  Put,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
  UploadedFiles,
  UseFilters,
  UseGuards,
  UseInterceptors,
  type ArgumentsHost,
  type CanActivate,
  type ExceptionFilter,
  type ExecutionContext,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  PAPER_MAX_BYTES,
  type PaperDetails,
  type PaperReading,
  type PaperStatus,
  type ScanRequest,
} from '@biblestdy/shared';
import type { Response } from 'express';
import { SessionGuard, type AuthedRequest } from '../auth/session.guard';
import {
  CheckDto,
  ConsentDto,
  NewReadingDto,
  NewRequestDto,
  PageDto,
  PhoneStateDto,
} from './paper.dto';
import { PaperService } from './paper.service';
import { PaperRefused } from './refusal';

/** Refusals in one shape, the upload parser's own included. */
@Catch(PaperRefused, PayloadTooLargeException)
export class PaperRefusalFilter implements ExceptionFilter {
  catch(err: PaperRefused | PayloadTooLargeException, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const refused =
      err instanceof PaperRefused ? err : new PaperRefused('too_big');
    if (refused.retryAfterSeconds !== undefined) {
      res.setHeader('Retry-After', String(refused.retryAfterSeconds));
    }
    res.status(refused.getStatus()).json(refused.getResponse());
  }
}

/** Runs before the upload is read: no photo is accepted without consent. */
@Injectable()
export class PaperUploadGuard implements CanActivate {
  constructor(private readonly paper: PaperService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    await this.paper.mayUpload(req.user.id);
    return true;
  }
}

const Id = (name = 'id') => Param(name, ParseUUIDPipe);

function jpegOf(data: Buffer, res: Response): StreamableFile {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return new StreamableFile(data, { type: 'image/jpeg', length: data.length });
}

/** Photos of paper notes: see PaperService. Every answer about a reading is
 * the whole reading. */
@Controller('paper')
@UseGuards(SessionGuard)
@UseFilters(PaperRefusalFilter)
export class PaperController {
  constructor(private readonly paper: PaperService) {}

  @Get('status')
  status(@Req() req: AuthedRequest): Promise<PaperStatus> {
    return this.paper.status(req.user.id);
  }

  @Put('consent')
  consent(
    @Req() req: AuthedRequest,
    @Body() dto: ConsentDto,
  ): Promise<PaperStatus> {
    return this.paper.consent(req.user.id, dto.version);
  }

  @Delete('consent')
  withdraw(@Req() req: AuthedRequest): Promise<PaperStatus> {
    return this.paper.withdrawConsent(req.user.id);
  }

  @Post('readings')
  create(
    @Req() req: AuthedRequest,
    @Body() dto: NewReadingDto,
  ): Promise<PaperReading> {
    return this.paper.create(req.user.id, dto);
  }

  /** The unfinished ones. */
  @Get('readings')
  list(@Req() req: AuthedRequest): Promise<PaperReading[]> {
    return this.paper.list(req.user.id);
  }

  @Get('readings/:id')
  get(@Req() req: AuthedRequest, @Id() id: string): Promise<PaperReading> {
    return this.paper.get(req.user.id, id);
  }

  @Delete('readings/:id')
  async discard(
    @Req() req: AuthedRequest,
    @Id() id: string,
  ): Promise<{ ok: true }> {
    await this.paper.discard(req.user.id, id);
    return { ok: true };
  }

  @Put('readings/:id/pages/:pageId')
  @UseGuards(PaperUploadGuard)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'photo', maxCount: 1 },
        { name: 'thumb', maxCount: 1 },
      ],
      { limits: { fileSize: PAPER_MAX_BYTES, files: 2, fields: 5 } },
    ),
  )
  putPage(
    @Req() req: AuthedRequest,
    @Id() id: string,
    @Id('pageId') pageId: string,
    @Body() dto: PageDto,
    @UploadedFiles()
    files?: Partial<Record<'photo' | 'thumb', Express.Multer.File[]>>,
  ): Promise<PaperReading> {
    const photo = files?.photo?.[0];
    if (!photo) throw new PaperRefused('not_jpeg');
    return this.paper.putPage(req.user.id, id, {
      id: pageId,
      position: dto.position,
      bytes: photo.buffer,
      thumb: files?.thumb?.[0]?.buffer,
      fixture: dto.fixture,
    });
  }

  @Delete('readings/:id/pages/:pageId')
  removePage(
    @Req() req: AuthedRequest,
    @Id() id: string,
    @Id('pageId') pageId: string,
  ): Promise<PaperReading> {
    return this.paper.removePage(req.user.id, id, pageId);
  }

  @Post('readings/:id/start')
  @HttpCode(202)
  start(@Req() req: AuthedRequest, @Id() id: string): Promise<PaperReading> {
    return this.paper.start(req.user.id, id);
  }

  @Post('readings/:id/pages/:pageId/retry')
  @HttpCode(202)
  retry(
    @Req() req: AuthedRequest,
    @Id() id: string,
    @Id('pageId') pageId: string,
  ): Promise<PaperReading> {
    return this.paper.retry(req.user.id, id, pageId);
  }

  @Post('readings/:id/pages/:pageId/skip')
  @HttpCode(200)
  skip(
    @Req() req: AuthedRequest,
    @Id() id: string,
    @Id('pageId') pageId: string,
  ): Promise<PaperReading> {
    return this.paper.skip(req.user.id, id, pageId);
  }

  /** The client saved the note with the text in it. */
  @Post('readings/:id/applied')
  @HttpCode(200)
  applied(@Req() req: AuthedRequest, @Id() id: string): Promise<PaperReading> {
    return this.paper.applied(req.user.id, id);
  }

  /** A computer asks the user's phone for pages. The same id asks again. */
  @Post('requests')
  ask(
    @Req() req: AuthedRequest,
    @Body() dto: NewRequestDto,
  ): Promise<ScanRequest> {
    const { id, sessionId } = req.user;
    if (!sessionId) throw new UnauthorizedException();
    return this.paper.ask(id, sessionId, dto);
  }

  /** Those a phone can answer now, newest first. */
  @Get('requests')
  waiting(@Req() req: AuthedRequest): Promise<ScanRequest[]> {
    return this.paper.waiting(req.user.id);
  }

  /** Answers for one that ran out, too. */
  @Get('requests/:id')
  request(@Req() req: AuthedRequest, @Id() id: string): Promise<ScanRequest> {
    return this.paper.request(req.user.id, id);
  }

  @Put('requests/:id/phone')
  phone(
    @Req() req: AuthedRequest,
    @Id() id: string,
    @Body() dto: PhoneStateDto,
  ): Promise<ScanRequest> {
    return this.paper.phone(req.user.id, id, dto.state);
  }

  @Delete('requests/:id')
  async cancel(
    @Req() req: AuthedRequest,
    @Id() id: string,
  ): Promise<{ ok: true }> {
    await this.paper.cancel(req.user.id, id);
    return { ok: true };
  }

  @Get('notes/:noteId')
  details(
    @Req() req: AuthedRequest,
    @Id('noteId') noteId: string,
  ): Promise<PaperDetails> {
    return this.paper.details(req.user.id, noteId);
  }

  @Patch('notes/:noteId/checks/:checkId')
  setCheck(
    @Req() req: AuthedRequest,
    @Id('noteId') noteId: string,
    @Param('checkId') checkId: string,
    @Body() dto: CheckDto,
  ): Promise<PaperDetails> {
    return this.paper.setCheck(req.user.id, noteId, checkId, dto.done);
  }

  @Get('photos/:pageId')
  async photo(
    @Req() req: AuthedRequest,
    @Id('pageId') pageId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    return jpegOf(await this.paper.photo(req.user.id, pageId), res);
  }

  /** The small copy, for the note's row. */
  @Get('photos/:pageId/thumb')
  async thumb(
    @Req() req: AuthedRequest,
    @Id('pageId') pageId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    return jpegOf(await this.paper.photo(req.user.id, pageId, 'thumb'), res);
  }

  @Delete('photos/:pageId')
  async removePhoto(
    @Req() req: AuthedRequest,
    @Id('pageId') pageId: string,
  ): Promise<{ ok: true }> {
    await this.paper.removePhoto(req.user.id, pageId);
    return { ok: true };
  }
}
