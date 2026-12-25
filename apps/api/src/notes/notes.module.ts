import { abbrFromProvider } from './chapter-scope';
import { ScriptureModule } from '../scripture/scripture.module';
import {
  SCRIPTURE_PROVIDER,
  type ScriptureProvider,
} from '../scripture/provider';
import { Module } from '@nestjs/common';
import { NotesController } from './notes.controller';
import { NotesService } from './notes.service';
import { DrizzleTagStore } from '../tags/tags.store';
import { DrizzleNoteStore } from './notes.store';
import {
  NO_PAPER,
  PAPER_SUMMARIES,
  type PaperSummaries,
} from './paper-summaries';

@Module({
  imports: [ScriptureModule],
  controllers: [NotesController],
  providers: [
    {
      provide: NotesService,
      inject: [SCRIPTURE_PROVIDER, { token: PAPER_SUMMARIES, optional: true }],
      useFactory: (provider: ScriptureProvider, paper?: PaperSummaries) =>
        new NotesService(
          new DrizzleNoteStore(),
          new DrizzleTagStore(),
          abbrFromProvider(provider),
          paper ?? NO_PAPER,
        ),
    },
  ],
  exports: [NotesService],
})
export class NotesModule {}
