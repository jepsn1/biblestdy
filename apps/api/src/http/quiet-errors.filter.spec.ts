import type { AddressInfo, Server } from 'node:net';
import {
  Body,
  Controller,
  Get,
  Logger,
  NotFoundException,
  Post,
  type INestApplication,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { DrizzleQueryError } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuietErrorsFilter } from './quiet-errors.filter';

const SECRET = 'Hemmelig bøn';

@Controller('things')
class Things {
  @Post()
  save(@Body() body: { text: string }) {
    throw new DrizzleQueryError(
      'insert into note values ($1)',
      [body.text],
      Object.assign(new Error(`bad value ${body.text}`), { code: '53100' }),
    );
  }

  @Get()
  none() {
    throw new NotFoundException();
  }
}

let app: INestApplication | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  await app?.close();
  app = undefined;
});

describe('QuietErrorsFilter', () => {
  it("logs a failed query's kind and code, never its values", async () => {
    const module = await Test.createTestingModule({
      controllers: [Things],
      providers: [{ provide: APP_FILTER, useClass: QuietErrorsFilter }],
    }).compile();
    app = module.createNestApplication();
    const logged: unknown[] = [];
    app.useLogger({
      log: () => {},
      warn: (...a: unknown[]) => logged.push(...a),
      error: (...a: unknown[]) => logged.push(...a),
    });
    await app.listen(0, '127.0.0.1');
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    const url = `http://127.0.0.1:${port}/things`;
    const post = (body: string) =>
      fetch(url, {
        method: 'POST',
        body,
        headers: { 'content-type': 'application/json' },
      });

    const res = await post(JSON.stringify({ text: SECRET }));
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain(SECRET);
    const text = logged.map((l) => String(l)).join('\n');
    expect(text).toContain('POST /things: Error 53100');
    expect(text).not.toContain(SECRET);

    // What has its own answer keeps it
    logged.length = 0;
    expect((await fetch(url)).status).toBe(404);
    expect((await post('{no json')).status).toBe(400);
    expect(logged).toEqual([]);
    Logger.overrideLogger(false);
  });
});
