import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { Annotation } from '@biblestdy/shared';
import type { AuthedRequest } from '../auth/session.guard';
import { AnnotationsController } from './annotations.controller';
import type { AnnotationsService } from './annotations.service';

const req = {
  user: { id: 'user-1', email: 'a@b.c', name: '' },
} as AuthedRequest;

function make(overrides: Partial<AnnotationsService> = {}) {
  const service = {
    listForChapter: vi.fn(),
    listElsewhere: vi.fn(),
    listAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    restore: vi.fn(),
    listDeleted: vi.fn(),
    ...overrides,
  };
  return {
    service,
    controller: new AnnotationsController(
      service as unknown as AnnotationsService,
    ),
  };
}

describe('AnnotationsController', () => {
  it('lists scoped to the session user', async () => {
    const { service, controller } = make({
      listForChapter: vi.fn().mockResolvedValue([]),
    });
    await controller.list(req, 'WEB', 'JHN', '3');
    expect(service.listForChapter).toHaveBeenCalledWith(
      'user-1',
      'WEB',
      'JHN',
      3,
    );
  });

  it('adds other translations only when asked to', async () => {
    const { service, controller } = make({
      listForChapter: vi.fn().mockResolvedValue([{ id: 'own' }]),
      listElsewhere: vi.fn().mockResolvedValue([{ id: 'web' }]),
    });
    // An installed app doesn't ask, and gets what it always got
    expect(await controller.list(req, 'KJV', 'JHN', '3')).toEqual([
      { id: 'own' },
    ]);
    expect(service.listElsewhere).not.toHaveBeenCalled();
    expect(await controller.list(req, 'KJV', 'JHN', '3', '1')).toEqual([
      { id: 'own' },
      { id: 'web' },
    ]);
    expect(service.listElsewhere).toHaveBeenCalledWith(
      'user-1',
      'KJV',
      'JHN',
      3,
    );
  });

  it('lists all with no params', async () => {
    const all = [{ id: 'a1' }] as Annotation[];
    const { service, controller } = make({
      listAll: vi.fn().mockResolvedValue(all),
    });
    expect(await controller.list(req)).toBe(all);
    expect(service.listAll).toHaveBeenCalledWith('user-1');
    expect(service.listForChapter).not.toHaveBeenCalled();
  });

  it('rejects a list request missing params', async () => {
    const { controller } = make();
    await expect(controller.list(req, '', 'JHN', '3')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('creates a annotation for the session user', async () => {
    const created = { id: 'n1' } as Annotation;
    const { service, controller } = make({
      create: vi.fn().mockResolvedValue(created),
    });
    const dto = {
      translationId: 'WEB',
      text: 'a thought',
      book: 'JHN',
      chapter: 3,
      startVerse: 16,
      startWord: 0,
      endVerse: 16,
      endWord: 2,
    };
    expect(await controller.create(req, dto)).toBe(created);
    expect(service.create).toHaveBeenCalledWith('user-1', dto);
  });

  it('updates an owned annotation', async () => {
    const updated = { id: 'n1', text: 'edited' } as Annotation;
    const { service, controller } = make({
      update: vi.fn().mockResolvedValue(updated),
    });
    expect(await controller.update(req, 'n1', { text: 'edited' })).toBe(
      updated,
    );
    expect(service.update).toHaveBeenCalledWith('user-1', 'n1', {
      text: 'edited',
    });
  });

  it('saves a dragged position', async () => {
    const updated = { id: 'n1', offsetX: -120, offsetY: 40 } as Annotation;
    const { service, controller } = make({
      update: vi.fn().mockResolvedValue(updated),
    });
    const dto = { offsetX: -120, offsetY: 40 };
    expect(await controller.update(req, 'n1', dto)).toBe(updated);
    expect(service.update).toHaveBeenCalledWith('user-1', 'n1', dto);
  });

  it('stores the marked words (quote backfill)', async () => {
    const updated = { id: 'n1', quote: 'God so loved' } as Annotation;
    const { service, controller } = make({
      update: vi.fn().mockResolvedValue(updated),
    });
    const dto = { quote: 'God so loved' };
    expect(await controller.update(req, 'n1', dto)).toBe(updated);
    expect(service.update).toHaveBeenCalledWith('user-1', 'n1', dto);
  });

  it('rejects an empty update', async () => {
    const { controller } = make();
    await expect(controller.update(req, 'n1', {})).rejects.toThrow(
      BadRequestException,
    );
  });

  it('404s updating a annotation the user does not own', async () => {
    const { controller } = make({
      update: vi.fn().mockResolvedValue(null),
    });
    await expect(controller.update(req, 'nope', { text: 'x' })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('404s deleting a annotation the user does not own', async () => {
    const { controller } = make({ remove: vi.fn().mockResolvedValue(false) });
    await expect(controller.remove(req, 'nope')).rejects.toThrow(
      NotFoundException,
    );
  });
});
