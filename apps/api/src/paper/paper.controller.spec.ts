import type { AddressInfo, Server } from 'node:net';
import { randomUUID } from 'node:crypto';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  PaperDetails,
  PaperReading,
  PaperStatus,
  ScanRequest,
} from '@biblestdy/shared';
import { SessionGuard, type AuthedRequest } from '../auth/session.guard';
import { NotesModule } from '../notes/notes.module';
import { NotesService } from '../notes/notes.service';
import { PAPER_SUMMARIES } from '../notes/paper-summaries';
import { FakeReader } from './fake-reader';
import { PaperFinisher } from './finisher';
import { InMemoryPaperStore } from './in-memory-store';
import { paperLimits, type PaperLimits } from './limits';
import { PaperController, PaperUploadGuard } from './paper.controller';
import { PaperModule } from './paper.module';
import { PaperService } from './paper.service';
import { PAPER_READER } from './reader';
import { jpegOf } from './testing';
import { PaperWorker } from './worker';

const quiet = { log: () => {}, warn: () => {}, error: () => {} };

let app: INestApplication | undefined;
afterEach(async () => {
  vi.unstubAllEnvs();
  await app?.close();
  app = undefined;
});

/** The whole path over HTTP, with the fake reader and an in-memory store. */
async function make(limits: Partial<PaperLimits> = {}) {
  const store = new InMemoryPaperStore();
  const reader = new FakeReader('leviticus', 0);
  const finisher = new PaperFinisher(
    store,
    () => Promise.resolve(null),
    Date.now,
    quiet,
  );
  const deps = {
    store,
    reader,
    finisher,
    limits: { ...paperLimits({}), ...limits },
    log: quiet,
  };
  const worker = new PaperWorker(deps);
  const service = new PaperService({ ...deps, worker });
  const module = await Test.createTestingModule({
    controllers: [PaperController],
    providers: [PaperUploadGuard, { provide: PaperService, useValue: service }],
  })
    .overrideGuard(SessionGuard)
    .useValue({
      canActivate: (context: {
        switchToHttp(): { getRequest(): AuthedRequest };
      }) => {
        const req = context.switchToHttp().getRequest();
        req.user = {
          id: 'u1',
          email: 'a@b.test',
          name: '',
          sessionId: 's1',
        };
        return true;
      },
    })
    .compile();
  app = module.createNestApplication({ logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
  const call = (method: string, path: string, body?: object) =>
    fetch(`http://127.0.0.1:${port}/paper/${path}`, {
      method,
      ...(body instanceof FormData
        ? { body }
        : body && {
            body: JSON.stringify(body),
            headers: { 'content-type': 'application/json' },
          }),
    });
  const json = async <T>(res: Promise<Response>) =>
    (await (await res).json()) as T;
  const open = () =>
    json<PaperReading>(
      call('POST', 'readings', {
        id: randomUUID(),
        target: 'new',
        translationId: 'WEB',
        locale: 'da',
      }),
    );
  return { call, json, open, worker, store };
}

const form = (bytes: Buffer = jpegOf(), more: Record<string, string> = {}) => {
  const data = new FormData();
  data.set(
    'photo',
    new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }),
    'page.jpg',
  );
  Object.entries({ position: '0', ...more }).forEach(([k, v]) =>
    data.set(k, v),
  );
  return data;
};

describe('PaperController', () => {
  it('goes from consent to a note, its photo and its checks', async () => {
    const t = await make();
    expect(await t.json<PaperStatus>(t.call('GET', 'status'))).toEqual({
      available: true,
      sample: true,
      consentVersion: 1,
      consented: false,
      pagesLeft: 30,
      notifies: false,
    });
    expect(
      await t.json<PaperStatus>(t.call('PUT', 'consent', { version: 1 })),
    ).toMatchObject({ consented: true });
    const { id } = await t.open();
    const page = randomUUID();
    const put = await t.call(
      'PUT',
      `readings/${id}/pages/${page}`,
      form(jpegOf(), { fixture: 'english' }),
    );
    expect(put.status).toBe(200);
    const started = await t.call('POST', `readings/${id}/start`);
    expect(started.status).toBe(202);
    await t.worker.idle();
    expect(
      await t.json<PaperReading>(t.call('GET', `readings/${id}`)),
    ).toMatchObject({ status: 'done', noteId: id, sample: true });
    expect(await t.json(t.call('GET', 'readings'))).toEqual([]);

    const photo = await t.call('GET', `photos/${page}`);
    expect(Object.fromEntries(photo.headers)).toMatchObject({
      'content-type': 'image/jpeg',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    });
    expect(Buffer.from(await photo.arrayBuffer()).equals(jpegOf())).toBe(true);

    const check = `notes/${id}/checks/${page}-1`;
    expect((await t.call('PATCH', check, { done: false })).status).toBe(400);
    const { checks } = await t.json<PaperDetails>(
      t.call('PATCH', check, { done: true }),
    );
    expect(checks.find((c) => c.id === `${page}-1`)?.done).toBe(true);
    expect(await t.json(t.call('DELETE', `photos/${page}`))).toEqual({
      ok: true,
    });
    expect((await t.call('GET', `photos/${page}`)).status).toBe(404);
  });

  it('keeps a small copy beside the photo, if it is one', async () => {
    const t = await make();
    await t.call('PUT', 'consent', { version: 1 });
    const { id } = await t.open();
    const small = async (thumb?: Buffer) => {
      const page = randomUUID();
      const body = form();
      if (thumb) body.set('thumb', new Blob([new Uint8Array(thumb)]), 't.jpg');
      const put = await t.call('PUT', `readings/${id}/pages/${page}`, body);
      expect(put.status).toBe(200);
      const res = await t.call('GET', `photos/${page}/thumb`);
      expect(res.headers.get('cache-control')).toBe('private, no-store');
      return Buffer.from(await res.arrayBuffer());
    };
    expect((await small(jpegOf(108, 144))).equals(jpegOf(108, 144))).toBe(true);
    // None sent, not a picture, or not small: the photo stands in
    for (const none of [undefined, Buffer.from('GIF89a'), jpegOf(300, 400)])
      expect((await small(none)).equals(jpegOf())).toBe(true);
    const missing = await t.call('GET', `photos/${randomUUID()}/thumb`);
    expect(missing.status).toBe(404);
  });

  it('needs to know which wording was agreed to', async () => {
    const t = await make();
    expect((await t.call('PUT', 'consent', {})).status).toBe(400);
    const old = await t.call('PUT', 'consent', { version: 0 });
    expect(old.status).toBe(403);
    expect(await t.json<PaperStatus>(t.call('GET', 'status'))).toMatchObject({
      consented: false,
    });
  });

  it('refuses a photo without consent', async () => {
    const t = await make();
    const res = await t.call(
      'PUT',
      `readings/${randomUUID()}/pages/${randomUUID()}`,
      form(),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ reason: 'consent_required' });
  });

  it('says what is wrong with an upload', async () => {
    const t = await make();
    await t.call('PUT', 'consent', { version: 1 });
    const { id } = await t.open();
    const path = `readings/${id}/pages/${randomUUID()}`;
    const answer = async (body: FormData) => {
      const res = await t.call('PUT', path, body);
      return [res.status, ((await res.json()) as { reason?: string }).reason];
    };
    expect(await answer(form(Buffer.alloc(4 * 1024 * 1024 + 1)))).toEqual([
      413,
      'too_big',
    ]);
    expect(await answer(form(Buffer.from('GIF89a')))).toEqual([
      415,
      'not_jpeg',
    ]);
    const none = new FormData();
    none.set('position', '0');
    expect(await answer(none)).toEqual([415, 'not_jpeg']);
    expect((await answer(form(jpegOf(), { position: 'first' })))[0]).toBe(400);
    expect((await t.call('PUT', 'readings/x/pages/y', form())).status).toBe(
      400,
    );
  });

  it('says when a limit ends', async () => {
    const t = await make({ pagesPerDay: 0 });
    await t.call('PUT', 'consent', { version: 1 });
    const { id } = await t.open();
    await t.call('PUT', `readings/${id}/pages/${randomUUID()}`, form());
    const res = await t.call('POST', `readings/${id}/start`);
    const body = (await res.json()) as {
      reason: string;
      retryAfterSeconds: number;
    };
    expect(res.status).toBe(429);
    expect(body.reason).toBe('user');
    expect(res.headers.get('retry-after')).toBe(String(body.retryAfterSeconds));
  });

  it('checks what a reading is opened with', async () => {
    const t = await make();
    await t.call('PUT', 'consent', { version: 1 });
    const good = {
      id: randomUUID(),
      target: 'new',
      translationId: 'WEB',
      locale: 'da',
    };
    const status = async (more: object) =>
      (await t.call('POST', 'readings', { ...good, ...more })).status;
    expect(await status({ id: 'x' })).toBe(400);
    expect(await status({ target: 'other' })).toBe(400);
    expect(await status({ target: 'insert' })).toBe(400);
    expect(await status({ locale: 'fr' })).toBe(400);
    expect(await status({ place: { book: 'XXX' } })).toBe(400);
    expect(
      await status({ place: { book: 'LEV', chapter: 14, scheme: 'org' } }),
    ).toBe(201);
  });

  it('asks the phone, follows it and is called off', async () => {
    const t = await make();
    await t.call('PUT', 'consent', { version: 1 });
    const [id, noteId] = [randomUUID(), randomUUID()];
    t.store.addNote(noteId, 'u1');
    const good = { id, noteId, translationId: 'WEB', locale: 'da' };
    const asked = await t.call('POST', 'requests', good);
    expect(asked.status).toBe(201);
    const request = (await asked.json()) as ScanRequest;
    expect(request).toMatchObject({ ...good, notified: 0, reading: null });
    expect(await t.json(t.call('GET', 'requests'))).toEqual([request]);
    expect(await t.json(t.call('GET', `requests/${id}`))).toEqual(request);
    const phone = `requests/${id}/phone`;
    expect(await t.json(t.call('PUT', phone, { state: 'open' }))).toMatchObject(
      { phoneOpen: true },
    );
    const reading = { ...good, target: 'insert' };
    const post = async (path: string, body: object) =>
      (await t.call('POST', path, body)).status;
    expect(await post('readings', { ...reading, asked: false })).toBe(400);
    expect(await post('readings', { ...reading, asked: true })).toBe(201);
    expect(await t.json(t.call('DELETE', `requests/${id}`))).toEqual({
      ok: true,
    });
    expect((await t.call('GET', `requests/${id}`)).status).toBe(404);
    expect((await t.call('GET', `readings/${id}`)).status).toBe(404);

    expect((await t.call('PUT', phone, { state: 'asleep' })).status).toBe(400);
    for (const bad of [{ id: 'x' }, { noteId: 'x' }, { locale: 'fr' }]) {
      expect(await post('requests', { ...good, ...bad })).toBe(400);
    }
  });
});

describe('PaperModule', () => {
  it('puts itself together, and gives notes their paper', async () => {
    vi.stubEnv('PAPER_READER', 'fake');
    // Compiled, not started: no database is asked for anything
    const module = await Test.createTestingModule({
      imports: [NotesModule, PaperModule],
    }).compile();
    expect(module.get(PaperController)).toBeInstanceOf(PaperController);
    expect(module.get(PAPER_READER)).toBeInstanceOf(FakeReader);
    expect(module.get(PAPER_SUMMARIES)).toHaveProperty('forNotes');
    expect(module.get(NotesService, { strict: false })).toBeInstanceOf(
      NotesService,
    );
  });
});
