import { HttpException } from '@nestjs/common';
import type { PaperRefusal, PaperRefusalReason } from '@biblestdy/shared';

const STATUS: Record<PaperRefusalReason, number> = {
  consent_required: 403,
  busy: 409,
  photos_full: 409,
  too_big: 413,
  not_jpeg: 415,
  user: 429,
  unavailable: 503,
  budget: 503,
  storage: 503,
};

/** A paper request that can't be done now, with the reason as its body. */
export class PaperRefused extends HttpException {
  constructor(
    readonly reason: PaperRefusalReason,
    readonly retryAfterSeconds?: number,
  ) {
    const body: PaperRefusal = {
      reason,
      ...(retryAfterSeconds !== undefined && { retryAfterSeconds }),
    };
    super(body, STATUS[reason]);
  }
}
