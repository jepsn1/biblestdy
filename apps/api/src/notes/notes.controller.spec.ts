import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { Note } from '@biblestdy/shared';
import type { AuthedRequest } from '../auth/session.guard';
import { NotesController } from './notes.controller';
import type { NotesService } from './notes.service';

const req = {
  user: { id: 'user-1', email: 'a@b.c', name: '' },
} as AuthedRequest;

function make(overrides: Partial<NotesService> = {}) {
  const service = {
    listForChapter: vi.fn(),
    listAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    restore: vi.fn(),
    addAnchor: vi.fn(),
    removeAnchor: vi.fn(),
    ...overrides,
  };
  return {
    service,
    controller: new NotesController(service as unknown as NotesService),
  };
}

describe('NotesController', () => {
  it('lists scoped to the session user', async () => {
    const { service, controller } = make({
      listForChapter: vi.fn().mockResolvedValue([]),
    });
    await controller.list(req, 'WEB', 'JHN', '3');
    // The reading translation numbers the chapter (#163)
    expect(service.listForChapter).toHaveBeenCalledWith(
      'user-1',
      'WEB',
      'JHN',
      3,
    );
  });

  it('lists ALL notes when no chapter is given', async () => {
    const { service, controller } = make({
      listAll: vi.fn().mockResolvedValue([]),
    });
    await controller.list(req);
    expect(service.listAll).toHaveBeenCalledWith('user-1');
  });

  it('rejects a partial chapter query', async () => {
    const { controller } = make();
    await expect(controller.list(req, 'WEB')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('creates an empty document on the anchor', async () => {
    const created = { id: 'f1', title: '', body: '' } as Note;
    const { service, controller } = make({
      create: vi.fn().mockResolvedValue(created),
    });
    const dto = {
      translationId: 'WEB',
      book: 'JHN',
      chapter: 3,
      startVerse: 16,
      startWord: 0,
      endVerse: 17,
      endWord: 4,
    };
    expect(await controller.create(req, dto)).toBe(created);
    expect(service.create).toHaveBeenCalledWith('user-1', dto);
  });

  it('creates a note with no passage (Notes page draft)', async () => {
    const created = {
      id: 'f2',
      title: 'Draft',
      body: '',
      anchors: [],
    } as unknown as Note;
    const { service, controller } = make({
      create: vi.fn().mockResolvedValue(created),
    });
    expect(await controller.create(req, { title: 'Draft' })).toBe(created);
    expect(service.create).toHaveBeenCalledWith('user-1', { title: 'Draft' });
  });

  it('400s half an anchor', () => {
    const { service, controller } = make({ create: vi.fn() });
    expect(() =>
      controller.create(req, { book: 'JHN', chapter: 3, title: 'x' }),
    ).toThrow(BadRequestException);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('updates title and body', async () => {
    const updated = { id: 'f1', title: 'Grace', body: '# Grace' } as Note;
    const { service, controller } = make({
      update: vi.fn().mockResolvedValue(updated),
    });
    const dto = { title: 'Grace', body: '# Grace' };
    expect(await controller.update(req, 'f1', dto)).toBe(updated);
    expect(service.update).toHaveBeenCalledWith('user-1', 'f1', dto, undefined);
  });

  it('passes on which version the text was written on, for text only', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'f1' });
    const { controller } = make({ update });
    const baseUpdatedAt = '2026-12-25T10:00:00.123Z';
    await controller.update(req, 'f1', { body: 'b', baseUpdatedAt });
    await controller.update(req, 'f1', { about: null, baseUpdatedAt });
    expect(update.mock.calls).toEqual([
      ['user-1', 'f1', { body: 'b' }, new Date(baseUpdatedAt)],
      ['user-1', 'f1', { about: null }, undefined],
    ]);
    await expect(
      controller.update(req, 'f1', { baseUpdatedAt }),
    ).rejects.toThrow(BadRequestException);
  });

  it('updates only what the note is about, clearing it included', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'f1' });
    const { controller } = make({ update });
    await controller.update(req, 'f1', { about: { book: 'LEV' } });
    await controller.update(req, 'f1', { about: null });
    expect(update.mock.calls).toEqual([
      ['user-1', 'f1', { about: { book: 'LEV' } }, undefined],
      ['user-1', 'f1', { about: null }, undefined],
    ]);
  });

  it('rejects an empty update', async () => {
    const { controller } = make();
    await expect(controller.update(req, 'f1', {})).rejects.toThrow(
      BadRequestException,
    );
  });

  it('404s updating a document the user does not own', async () => {
    const { controller } = make({ update: vi.fn().mockResolvedValue(null) });
    await expect(controller.update(req, 'nope', { body: 'x' })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('404s deleting a document the user does not own', async () => {
    const { controller } = make({ remove: vi.fn().mockResolvedValue(false) });
    await expect(controller.remove(req, 'nope')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('adds an anchor to a note', async () => {
    const updated = { id: 'f1' } as Note;
    const { service, controller } = make({
      addAnchor: vi.fn().mockResolvedValue(updated),
    });
    const anchor = {
      translationId: 'WEB',
      book: 'GEN',
      chapter: 1,
      startVerse: 1,
      startWord: 0,
      endVerse: 1,
      endWord: 2,
    };
    expect(await controller.addAnchor(req, 'f1', anchor)).toBe(updated);
    expect(service.addAnchor).toHaveBeenCalledWith('user-1', 'f1', anchor);
  });

  it('404s anchoring a note the user does not own', async () => {
    const { controller } = make({
      addAnchor: vi.fn().mockResolvedValue(null),
    });
    await expect(
      controller.addAnchor(req, 'nope', {} as never),
    ).rejects.toThrow(NotFoundException);
  });

  it('removes an anchor', async () => {
    const updated = { id: 'f1' } as Note;
    const { service, controller } = make({
      removeAnchor: vi.fn().mockResolvedValue(updated),
    });
    expect(await controller.removeAnchor(req, 'f1', 'a1')).toBe(updated);
    expect(service.removeAnchor).toHaveBeenCalledWith('user-1', 'f1', 'a1');
  });

  it('404s removing an unknown anchor', async () => {
    const { controller } = make({
      removeAnchor: vi.fn().mockResolvedValue(null),
    });
    await expect(controller.removeAnchor(req, 'f1', 'nope')).rejects.toThrow(
      NotFoundException,
    );
  });
});
