import { Global, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { ConnectionsModule } from '../connections/connections.module';
import { ConnectionsService } from '../connections/connections.service';
import { NotesModule } from './notes.module';
import { NotesService } from './notes.service';
import {
  NO_PAPER,
  PAPER_SUMMARIES,
  type PaperSummaries,
} from './paper-summaries';

const summaries: PaperSummaries = {
  forNotes: () => Promise.resolve(new Map()),
};

/** As the paper module offers them. */
@Global()
@Module({
  providers: [{ provide: PAPER_SUMMARIES, useValue: summaries }],
  exports: [PAPER_SUMMARIES],
})
class WithPaper {}

/** What both services were given. */
async function given(...extra: (typeof WithPaper)[]) {
  const app = await Test.createTestingModule({
    imports: [NotesModule, ConnectionsModule, ...extra],
  }).compile();
  return [app.get(NotesService)['paper'], app.get(ConnectionsService)['paper']];
}

describe('PAPER_SUMMARIES wiring', () => {
  it('notes and connections find a global module that provides them', async () => {
    const found = await given(WithPaper);
    expect(found[0]).toBe(summaries);
    expect(found[1]).toBe(summaries);
  });

  it('without one, notes have no photos', async () => {
    const found = await given();
    expect(found[0]).toBe(NO_PAPER);
    expect(found[1]).toBe(NO_PAPER);
  });
});
