import {
  Body,
  Controller,
  Delete,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SessionGuard, type AuthedRequest } from '../auth/session.guard';
import { PushDeviceDto } from './push.dto';
import { PushService } from './push.service';

/** The phone the caller is signed in on, for notifications. */
@Controller('push/device')
@UseGuards(SessionGuard)
export class PushController {
  constructor(private readonly push: PushService) {}

  /** At each start of the app: Apple may give a new number. */
  @Put()
  async save(
    @Req() req: AuthedRequest,
    @Body() { token, locale }: PushDeviceDto,
  ): Promise<{ ok: true }> {
    const sessionId = sessionOf(req);
    await this.push.register({
      sessionId,
      userId: req.user.id,
      token: token.toLowerCase(),
      locale,
    });
    return { ok: true };
  }

  @Delete()
  async remove(@Req() req: AuthedRequest): Promise<{ ok: true }> {
    await this.push.unregister(sessionOf(req));
    return { ok: true };
  }
}

function sessionOf(req: AuthedRequest): string {
  if (!req.user.sessionId) throw new UnauthorizedException();
  return req.user.sessionId;
}
