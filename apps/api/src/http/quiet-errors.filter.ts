import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request, Response } from 'express';
import { describeError } from './describe-error';

/**
 * Answers an unexpected error with a plain 500 and logs its kind and code,
 * never its message: a failed query's holds every value in it, so a note's
 * text or a photo would end up in the log. Everything else is Nest's own.
 */
@Catch()
export class QuietErrorsFilter extends BaseExceptionFilter {
  private readonly log = new Logger('Errors');

  catch(err: unknown, host: ArgumentsHost) {
    // The body parsers' errors carry their own status and aren't logged
    if (err instanceof HttpException || this.isHttpError(err)) {
      return super.catch(err, host);
    }
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const route = (req.route as { path?: string } | undefined)?.path;
    this.log.error(`${req.method} ${route ?? '?'}: ${describeError(err)}`);
    if (res.headersSent) {
      res.end();
      return;
    }
    res.status(500).json({ statusCode: 500, message: 'Internal server error' });
  }
}
